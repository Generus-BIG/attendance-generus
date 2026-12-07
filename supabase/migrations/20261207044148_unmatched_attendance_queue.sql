CREATE INDEX idx_pending_participants_attendance_ref_ids
  ON public.pending_participants USING gin (attendance_ref_ids);

CREATE VIEW public.unmatched_attendance
WITH (security_invoker = true, security_barrier = true) AS
SELECT
  a.id,
  a.timestamp,
  a.temp_name,
  a.temp_group,
  a.status,
  f.title AS form_title,
  f.kelompok_id AS form_kelompok_id
FROM public.attendance AS a
LEFT JOIN public.attendance_forms AS f ON f.id = a.form_id
WHERE (SELECT public.user_role()) IN ('admin', 'super_admin')
  AND a.participant_id IS NULL
  AND a.merged_with_participant_id IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.pending_participants AS submission
    WHERE submission.attendance_ref_ids @> ARRAY[a.id]
  );

REVOKE ALL ON public.unmatched_attendance FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.unmatched_attendance TO authenticated;

CREATE FUNCTION public.link_unmatched_attendance(
  p_attendance_id uuid,
  p_participant_id uuid
)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  target_group_id uuid;
BEGIN
  IF COALESCE(public.user_role(), '') NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only administrators can link unmatched attendance' USING ERRCODE = '42501';
  END IF;

  SELECT p.group_id INTO target_group_id
  FROM public.participants AS p
  WHERE p.id = p_participant_id AND p.status_active IS TRUE
  FOR SHARE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.attendance AS a
  SET participant_id = p_participant_id,
      temp_name = NULL,
      temp_group = NULL,
      temp_category = NULL,
      temp_gender = NULL,
      is_pending = false
  WHERE a.id = p_attendance_id
    AND a.participant_id IS NULL
    AND a.merged_with_participant_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.unmatched_attendance AS queued
      WHERE queued.id = a.id
        AND (queued.form_kelompok_id IS NULL OR queued.form_kelompok_id = target_group_id)
    );

  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.delete_unmatched_attendance(p_attendance_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(public.user_role(), '') NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Only administrators can delete unmatched attendance' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.attendance AS a
  WHERE a.id = p_attendance_id
    AND a.participant_id IS NULL
    AND a.merged_with_participant_id IS NULL
    AND EXISTS (SELECT 1 FROM public.unmatched_attendance AS queued WHERE queued.id = a.id);

  RETURN FOUND;
END;
$$;

CREATE FUNCTION public.record_temporary_attendance(
  p_status text,
  p_timestamp timestamptz,
  p_form_id uuid DEFAULT NULL,
  p_permission_reason text DEFAULT NULL,
  p_permission_description text DEFAULT NULL,
  p_temp_name text DEFAULT NULL,
  p_temp_group text DEFAULT NULL,
  p_temp_category text DEFAULT NULL,
  p_temp_gender text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  attendance_id uuid;
BEGIN
  IF COALESCE(public.user_role(), '') NOT IN ('admin', 'super_admin', 'team_manager') THEN
    RAISE EXCEPTION 'Attendance creation is restricted' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.attendance (
    form_id, status, timestamp, permission_reason, permission_description,
    temp_name, temp_group, temp_category, temp_gender
  ) VALUES (
    p_form_id, p_status, p_timestamp, p_permission_reason, p_permission_description,
    p_temp_name, p_temp_group, p_temp_category, p_temp_gender
  ) RETURNING id INTO attendance_id;

  IF NULLIF(btrim(p_temp_name), '') IS NOT NULL
     AND NULLIF(p_temp_group, '') IS NOT NULL
     AND NULLIF(p_temp_category, '') IS NOT NULL
     AND NULLIF(p_temp_gender, '') IS NOT NULL THEN
    INSERT INTO public.pending_participants (
      name, suggested_group, suggested_category, suggested_gender, attendance_ref_ids, status
    ) VALUES (
      p_temp_name, p_temp_group, p_temp_category, p_temp_gender, ARRAY[attendance_id], 'pending'
    );
  END IF;

  RETURN attendance_id;
END;
$$;

REVOKE ALL ON FUNCTION public.link_unmatched_attendance(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.delete_unmatched_attendance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_temporary_attendance(text, timestamptz, uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.link_unmatched_attendance(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_unmatched_attendance(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_temporary_attendance(text, timestamptz, uuid, text, text, text, text, text, text) TO authenticated;
