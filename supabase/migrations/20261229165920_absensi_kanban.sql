CREATE OR REPLACE FUNCTION public.can_manage_absensi_planning()
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND coalesce((auth.jwt() -> 'app_metadata' ->> 'role') IN ('admin', 'super_admin'), false);
$$;

CREATE TABLE public.absensi_kanban_cards (
  id uuid PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('inbox', 'todo', 'in_progress', 'done')),
  position integer NOT NULL CHECK (position > 0),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  notes text,
  labels text[] NOT NULL DEFAULT '{}'
    CHECK (labels <@ ARRAY['idea', 'development', 'bug', 'internal_note']::text[]),
  priority text CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_on date,
  reference_url text CHECK (reference_url ~* '^https?://[^[:space:]]+$'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT absensi_kanban_cards_position_key UNIQUE (status, position) DEFERRABLE INITIALLY DEFERRED
);

ALTER TABLE public.absensi_kanban_cards ENABLE ROW LEVEL SECURITY;

CREATE POLICY absensi_kanban_admins ON public.absensi_kanban_cards
FOR ALL TO authenticated
USING ((SELECT public.can_manage_absensi_planning()))
WITH CHECK ((SELECT public.can_manage_absensi_planning()));

REVOKE ALL ON public.absensi_kanban_cards FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.absensi_kanban_cards TO authenticated;

CREATE FUNCTION public.save_absensi_kanban_card(
  p_id uuid,
  p_card jsonb,
  p_status text DEFAULT NULL,
  p_expected_revision integer DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  input public.absensi_kanban_cards;
BEGIN
  IF NOT public.can_manage_absensi_planning() THEN
    RAISE insufficient_privilege;
  END IF;
  SELECT * INTO input FROM jsonb_populate_record(NULL::public.absensi_kanban_cards, p_card);
  PERFORM pg_advisory_xact_lock(hashtextextended('public.absensi_kanban_cards', 0));

  IF p_expected_revision IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.absensi_kanban_cards AS c WHERE c.id = p_id) THEN
      RETURN p_id;
    END IF;

    INSERT INTO public.absensi_kanban_cards
      (id, status, position, title, notes, labels, priority, due_on, reference_url)
    SELECT p_id, p_status, coalesce(max(c.position), 0) + 1,
      btrim(input.title), input.notes, coalesce(input.labels, '{}'),
      input.priority, input.due_on, input.reference_url
    FROM public.absensi_kanban_cards AS c
    WHERE c.status = p_status;
  ELSE
    UPDATE public.absensi_kanban_cards AS c
    SET title = btrim(input.title),
        notes = input.notes,
        labels = coalesce(input.labels, '{}'),
        priority = input.priority,
        due_on = input.due_on,
        reference_url = input.reference_url,
        revision = c.revision + 1
    WHERE c.id = p_id AND c.revision = p_expected_revision;

    IF NOT FOUND THEN
      RAISE serialization_failure USING MESSAGE = 'Card changed or was removed';
    END IF;
  END IF;

  RETURN p_id;
END;
$$;

CREATE FUNCTION public.move_absensi_kanban_card(
  p_id uuid,
  p_status text,
  p_expected_revision integer,
  p_before_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  current_revision integer;
  destination_ids uuid[];
  destination_position integer;
BEGIN
  IF NOT public.can_manage_absensi_planning() THEN
    RAISE insufficient_privilege;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('public.absensi_kanban_cards', 0));

  SELECT c.revision INTO current_revision FROM public.absensi_kanban_cards AS c WHERE c.id = p_id;
  IF NOT FOUND OR current_revision IS DISTINCT FROM p_expected_revision THEN
    RAISE serialization_failure USING MESSAGE = 'Card changed or was removed';
  END IF;

  SELECT coalesce(array_agg(c.id ORDER BY c.position), '{}') INTO destination_ids
  FROM public.absensi_kanban_cards AS c
  WHERE c.status = p_status AND c.id <> p_id;

  IF p_before_id IS NULL THEN
    destination_position := cardinality(destination_ids) + 1;
  ELSE
    destination_position := array_position(destination_ids, p_before_id);
    IF destination_position IS NULL THEN
      RAISE serialization_failure USING MESSAGE = 'The destination card is no longer in this column';
    END IF;
  END IF;

  UPDATE public.absensi_kanban_cards AS c
  SET position = destination.ordinality::integer
    + CASE WHEN destination.ordinality >= destination_position THEN 1 ELSE 0 END
  FROM unnest(destination_ids) WITH ORDINALITY AS destination (id, ordinality)
  WHERE c.id = destination.id
    AND c.position <> destination.ordinality
      + CASE WHEN destination.ordinality >= destination_position THEN 1 ELSE 0 END;

  UPDATE public.absensi_kanban_cards AS c
  SET status = p_status, position = destination_position, revision = c.revision + 1
  WHERE c.id = p_id;
END;
$$;

CREATE FUNCTION public.delete_absensi_kanban_card(p_id uuid, p_expected_revision integer)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.can_manage_absensi_planning() THEN
    RAISE insufficient_privilege;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('public.absensi_kanban_cards', 0));

  DELETE FROM public.absensi_kanban_cards AS c
  WHERE c.id = p_id AND c.revision = p_expected_revision;

  IF NOT FOUND AND EXISTS (SELECT 1 FROM public.absensi_kanban_cards AS c WHERE c.id = p_id) THEN
    RAISE serialization_failure USING MESSAGE = 'Card changed';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION
  public.can_manage_absensi_planning(),
  public.save_absensi_kanban_card(uuid, jsonb, text, integer),
  public.move_absensi_kanban_card(uuid, text, integer, uuid),
  public.delete_absensi_kanban_card(uuid, integer)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.can_manage_absensi_planning(),
  public.save_absensi_kanban_card(uuid, jsonb, text, integer),
  public.move_absensi_kanban_card(uuid, text, integer, uuid),
  public.delete_absensi_kanban_card(uuid, integer)
  TO authenticated;
