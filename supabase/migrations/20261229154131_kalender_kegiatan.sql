CREATE OR REPLACE FUNCTION public.can_manage_absensi_planning()
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND coalesce((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin'), false);
$$;

CREATE TABLE public.generus_activities (
  id uuid PRIMARY KEY,
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  starts_on date NOT NULL,
  ends_on date CHECK (ends_on >= starts_on),
  start_time time CHECK (start_time < TIME '24:00'),
  end_time time CHECK (
    end_time IS NULL OR (
      end_time < TIME '24:00'
      AND start_time IS NOT NULL
      AND (coalesce(ends_on, starts_on), end_time) > (starts_on, start_time)
    )
  ),
  active_days daterange GENERATED ALWAYS AS (
    daterange(starts_on, coalesce(ends_on, starts_on) + 1, '[)')
  ) STORED,
  activity_type text,
  location text,
  person_in_charge text,
  notes text,
  kelompok_id uuid REFERENCES public.lookup_values(id) ON DELETE SET NULL,
  category_id uuid REFERENCES public.lookup_values(id) ON DELETE SET NULL,
  series_id uuid,
  occurrence_index integer NOT NULL DEFAULT 0 CHECK (
    (series_id IS NULL AND occurrence_index = 0)
    OR (series_id IS NOT NULL AND occurrence_index > 0)
  ),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_id, occurrence_index)
);

CREATE INDEX generus_activities_active_days_idx ON public.generus_activities USING gist (active_days);
CREATE INDEX generus_activities_kelompok_idx ON public.generus_activities (kelompok_id) WHERE kelompok_id IS NOT NULL;
CREATE INDEX generus_activities_category_idx ON public.generus_activities (category_id) WHERE category_id IS NOT NULL;

ALTER TABLE public.generus_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY generus_activities_admins ON public.generus_activities
FOR ALL TO authenticated
USING ((SELECT public.can_manage_absensi_planning()))
WITH CHECK ((SELECT public.can_manage_absensi_planning()));

REVOKE ALL ON public.generus_activities FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.generus_activities TO authenticated;

CREATE FUNCTION public.check_generus_activity_audience()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.kelompok_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.lookup_values WHERE id = NEW.kelompok_id AND type = 'GROUP'
  ) THEN
    RAISE check_violation USING MESSAGE = 'Invalid activity kelompok';
  END IF;
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.lookup_values WHERE id = NEW.category_id AND type = 'CATEGORY'
  ) THEN
    RAISE check_violation USING MESSAGE = 'Invalid activity Generus category';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER check_generus_activity_audience
BEFORE INSERT OR UPDATE OF kelompok_id, category_id ON public.generus_activities
FOR EACH ROW EXECUTE FUNCTION public.check_generus_activity_audience();

CREATE FUNCTION public.create_generus_activities(
  p_id uuid,
  p_activity jsonb,
  p_repeat text DEFAULT 'none',
  p_repeat_until date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  input public.generus_activities;
  repeat_start date;
  repeat_end date;
  step interval;
  day_offset integer := 0;
BEGIN
  IF NOT public.can_manage_absensi_planning() THEN
    RAISE insufficient_privilege;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('public.generus_activities:' || p_id::text, 0));

  IF EXISTS (SELECT 1 FROM public.generus_activities AS a WHERE a.id = p_id OR a.series_id = p_id) THEN
    RETURN p_id;
  END IF;

  SELECT * INTO input FROM jsonb_populate_record(NULL::public.generus_activities, p_activity);
  IF input.starts_on IS NULL THEN
    RAISE not_null_violation USING MESSAGE = 'Activity start date is required';
  END IF;

  repeat_start := input.starts_on;
  repeat_end := input.starts_on;
  step := INTERVAL '1 day';
  IF p_repeat IN ('weekly', 'monthly') THEN
    IF p_repeat_until IS NULL OR p_repeat_until < input.starts_on THEN
      RAISE invalid_parameter_value USING MESSAGE = 'The repeat end date must be on or after the start date';
    END IF;
    repeat_end := p_repeat_until;
    step := INTERVAL '7 days';
    IF p_repeat = 'monthly' THEN
      repeat_start := date_trunc('month', input.starts_on::timestamp)::date;
      day_offset := input.starts_on - repeat_start;
      step := INTERVAL '1 month';
    END IF;
  ELSIF p_repeat IS DISTINCT FROM 'none' THEN
    RAISE invalid_parameter_value USING MESSAGE = 'Invalid activity repeat frequency';
  END IF;

  WITH scheduled AS (
    SELECT day::date + day_offset AS starts_on
    FROM generate_series(repeat_start::timestamp, repeat_end::timestamp, step) AS days(day)
    WHERE day::date + day_offset <= repeat_end
      AND (day_offset = 0 OR extract(month FROM day) = extract(month FROM day::date + day_offset))
  ), numbered AS (
    SELECT scheduled.starts_on, row_number() OVER (ORDER BY scheduled.starts_on)::integer AS position
    FROM scheduled
  )
  INSERT INTO public.generus_activities (
    id, title, starts_on, ends_on, start_time, end_time,
    activity_type, location, person_in_charge, notes, kelompok_id, category_id,
    series_id, occurrence_index
  )
  SELECT
    CASE WHEN n.position = 1 THEN p_id ELSE gen_random_uuid() END,
    btrim(input.title), n.starts_on, n.starts_on + (input.ends_on - input.starts_on),
    input.start_time, input.end_time, input.activity_type, input.location, input.person_in_charge,
    input.notes, input.kelompok_id, input.category_id,
    CASE WHEN p_repeat <> 'none' THEN p_id END, CASE WHEN p_repeat = 'none' THEN 0 ELSE n.position END
  FROM numbered AS n;

  RETURN p_id;
END;
$$;

CREATE FUNCTION public.change_generus_activities(
  p_id uuid,
  p_expected_revision integer,
  p_scope text,
  p_changes jsonb DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  selected public.generus_activities;
  changed public.generus_activities;
  series_target uuid;
  start_shift integer;
  affected_count integer;
BEGIN
  IF NOT public.can_manage_absensi_planning() THEN
    RAISE insufficient_privilege;
  END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('one', 'following') THEN
    RAISE invalid_parameter_value USING MESSAGE = 'Invalid activity scope';
  END IF;

  SELECT a.series_id INTO series_target FROM public.generus_activities AS a WHERE a.id = p_id;
  PERFORM pg_advisory_xact_lock(hashtextextended('public.generus_activities:' || coalesce(series_target, p_id)::text, 0));

  SELECT * INTO selected FROM public.generus_activities AS a WHERE a.id = p_id;
  IF NOT FOUND OR selected.revision IS DISTINCT FROM p_expected_revision THEN
    RAISE serialization_failure USING MESSAGE = 'Activity changed or was removed';
  END IF;

  IF p_changes IS NULL THEN
    DELETE FROM public.generus_activities AS a
    WHERE a.id = p_id OR (
      p_scope = 'following' AND a.series_id = selected.series_id
        AND a.occurrence_index >= selected.occurrence_index
    );
  ELSE
    IF jsonb_typeof(p_changes) <> 'object' THEN
      RAISE invalid_parameter_value USING MESSAGE = 'Activity changes must be an object';
    END IF;

    SELECT * INTO changed FROM jsonb_populate_record(selected, p_changes);
    start_shift := changed.starts_on - selected.starts_on;

    UPDATE public.generus_activities AS a
    SET starts_on = a.starts_on + start_shift,
        ends_on = CASE WHEN p_changes ? 'ends_on'
          THEN a.starts_on + start_shift + (changed.ends_on - changed.starts_on)
          ELSE a.ends_on + start_shift
        END,
        start_time = CASE WHEN p_changes ? 'start_time' THEN changed.start_time ELSE a.start_time END,
        end_time = CASE
          WHEN p_changes ? 'start_time' AND changed.start_time IS NULL THEN NULL
          WHEN p_changes ? 'end_time' THEN changed.end_time
          ELSE a.end_time
        END,
        title = CASE WHEN p_changes ? 'title' THEN btrim(changed.title) ELSE a.title END,
        activity_type = CASE WHEN p_changes ? 'activity_type' THEN changed.activity_type ELSE a.activity_type END,
        location = CASE WHEN p_changes ? 'location' THEN changed.location ELSE a.location END,
        person_in_charge = CASE WHEN p_changes ? 'person_in_charge' THEN changed.person_in_charge ELSE a.person_in_charge END,
        notes = CASE WHEN p_changes ? 'notes' THEN changed.notes ELSE a.notes END,
        kelompok_id = CASE WHEN p_changes ? 'kelompok_id' THEN changed.kelompok_id ELSE a.kelompok_id END,
        category_id = CASE WHEN p_changes ? 'category_id' THEN changed.category_id ELSE a.category_id END,
        revision = a.revision + 1
    WHERE a.id = p_id OR (
      p_scope = 'following' AND a.series_id = selected.series_id
        AND a.occurrence_index >= selected.occurrence_index
    );
  END IF;

  GET DIAGNOSTICS affected_count = ROW_COUNT;
  RETURN affected_count;
END;
$$;

REVOKE ALL ON FUNCTION
  public.can_manage_absensi_planning(),
  public.check_generus_activity_audience(),
  public.create_generus_activities(uuid, jsonb, text, date),
  public.change_generus_activities(uuid, integer, text, jsonb)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.can_manage_absensi_planning(),
  public.create_generus_activities(uuid, jsonb, text, date),
  public.change_generus_activities(uuid, integer, text, jsonb)
  TO authenticated;
