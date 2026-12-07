BEGIN;

ALTER TABLE public.pending_participants
  ADD CONSTRAINT test_unmatched_attendance_submission_failure
  CHECK (name <> 'Unmatched test rollback') NOT VALID;

DO $test$
DECLARE
  group_label text := 'Unmatched test ' || gen_random_uuid()::text;
  group_id uuid := gen_random_uuid();
  other_group_id uuid := gen_random_uuid();
  scoped_form_id uuid := gen_random_uuid();
  active_id uuid := gen_random_uuid();
  inactive_id uuid := gen_random_uuid();
  other_group_participant_id uuid := gen_random_uuid();
  standalone_id uuid := gen_random_uuid();
  unnamed_id uuid := gen_random_uuid();
  merged_id uuid := gen_random_uuid();
  linked_id uuid := gen_random_uuid();
  pending_id uuid := gen_random_uuid();
  approved_id uuid := gen_random_uuid();
  rejected_id uuid := gen_random_uuid();
  protected_id uuid;
  manual_submission_id uuid;
  manual_standalone_id uuid;
  recorded_at timestamptz := '2026-01-02 08:00:00+07';
BEGIN
  INSERT INTO public.lookup_values (id, type, value)
  VALUES (group_id, 'GROUP', group_label), (other_group_id, 'GROUP', group_label || ' elsewhere');

  INSERT INTO public.attendance_forms (id, title, slug, form_type, kelompok_id, is_active)
  VALUES (scoped_form_id, 'Historical group form', scoped_form_id::text, 'kelompok', group_id, false);

  INSERT INTO public.participants (id, name, group_id, gender, status_active, is_khusus)
  VALUES
    (active_id, 'Active fixture', group_id, 'L', true, true),
    (inactive_id, 'Inactive fixture', group_id, 'L', false, false),
    (other_group_participant_id, 'Other group fixture', other_group_id, 'L', true, false);

  INSERT INTO public.attendance (
    id, form_id, status, timestamp, permission_reason, permission_description,
    is_pending, temp_name, temp_group, temp_category, temp_gender
  ) VALUES (
    standalone_id, scoped_form_id, 'IZIN', recorded_at, 'Sakit', 'Keep attendance details',
    true, 'Temporary fixture', group_label, 'AR', 'L'
  );

  INSERT INTO public.attendance (id, status, temp_group)
  SELECT id, 'HADIR', group_label
  FROM unnest(ARRAY[unnamed_id, pending_id, approved_id, rejected_id]) AS fixtures(id);

  INSERT INTO public.attendance (id, status, participant_id, merged_with_participant_id)
  VALUES (linked_id, 'HADIR', active_id, NULL), (merged_id, 'HADIR', NULL, active_id);

  INSERT INTO public.pending_participants (name, status, attendance_ref_ids, suggested_group)
  VALUES
    ('Pending fixture', 'pending', ARRAY[pending_id], group_label),
    ('Approved fixture', 'approved', ARRAY[approved_id], group_label),
    ('Rejected fixture', 'rejected', ARRAY[rejected_id], group_label);

  IF has_table_privilege('anon', 'public.unmatched_attendance', 'SELECT')
     OR has_function_privilege('anon', 'public.link_unmatched_attendance(uuid,uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.delete_unmatched_attendance(uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.record_temporary_attendance(text,timestamptz,uuid,text,text,text,text,text,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Unmatched attendance endpoints must deny anonymous access';
  END IF;

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'team_manager', 'kelompok', group_label),
    'user_metadata', jsonb_build_object('role', 'admin')
  )::text, true);

  IF NOT EXISTS (SELECT 1 FROM public.attendance WHERE id = standalone_id)
     OR EXISTS (SELECT 1 FROM public.unmatched_attendance) THEN
    RAISE EXCEPTION 'Scoped attendance reads must stay separate from the admin queue';
  END IF;

  BEGIN
    PERFORM public.link_unmatched_attendance(standalone_id, active_id);
    RAISE EXCEPTION 'Expected link to deny Team Manager';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.delete_unmatched_attendance(standalone_id);
    RAISE EXCEPTION 'Expected delete to deny Team Manager';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  manual_submission_id := public.record_temporary_attendance(
    'HADIR', recorded_at, p_temp_name => 'Manual fixture', p_temp_group => group_label,
    p_temp_category => 'AR', p_temp_gender => 'L'
  );
  IF NOT EXISTS (
    SELECT 1 FROM public.pending_participants
    WHERE attendance_ref_ids @> ARRAY[manual_submission_id] AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Expected temporary attendance and its submission in the same transaction';
  END IF;

  BEGIN
    PERFORM public.record_temporary_attendance(
      'HADIR', recorded_at, p_temp_name => 'Unmatched test rollback', p_temp_group => group_label,
      p_temp_category => 'AR', p_temp_gender => 'L'
    );
    RAISE EXCEPTION 'Expected a failed submission to abort the RPC';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  IF EXISTS (SELECT 1 FROM public.attendance WHERE temp_name = 'Unmatched test rollback') THEN
    RAISE EXCEPTION 'A failed submission must not leave attendance in the queue';
  END IF;

  manual_standalone_id := public.record_temporary_attendance(
    'HADIR', recorded_at, p_temp_name => 'Incomplete manual fixture', p_temp_group => group_label
  );

  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{"role":"admin"}}', true);

  IF (SELECT count(*) FROM public.unmatched_attendance
      WHERE id IN (standalone_id, unnamed_id, manual_standalone_id)) <> 3 THEN
    RAISE EXCEPTION 'Expected standalone attendance even when the name is missing or is_pending is set';
  END IF;

  FOREACH protected_id IN ARRAY ARRAY[pending_id, approved_id, rejected_id, manual_submission_id, merged_id, linked_id] LOOP
    IF EXISTS (SELECT 1 FROM public.unmatched_attendance WHERE id = protected_id)
       OR public.link_unmatched_attendance(protected_id, active_id)
       OR public.delete_unmatched_attendance(protected_id) THEN
      RAISE EXCEPTION 'Rows managed by submissions or already linked must stay outside queue actions';
    END IF;
  END LOOP;

  IF public.link_unmatched_attendance(standalone_id, inactive_id)
     OR public.link_unmatched_attendance(standalone_id, other_group_participant_id) THEN
    RAISE EXCEPTION 'Expected active participants within the original kelompok form scope';
  END IF;

  IF NOT public.link_unmatched_attendance(standalone_id, active_id) THEN
    RAISE EXCEPTION 'Expected eligible Khusus participant to link to historical attendance';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.attendance AS a
    WHERE a.id = standalone_id AND a.participant_id = active_id
      AND a.status = 'IZIN' AND a.form_id = scoped_form_id AND a.timestamp = recorded_at
      AND a.permission_reason = 'Sakit' AND a.permission_description = 'Keep attendance details'
      AND a.temp_name IS NULL AND a.temp_group IS NULL AND a.temp_category IS NULL
      AND a.temp_gender IS NULL AND a.is_pending IS FALSE
  ) THEN
    RAISE EXCEPTION 'Linking should only replace temporary identity fields';
  END IF;

  IF public.link_unmatched_attendance(standalone_id, active_id)
     OR public.delete_unmatched_attendance(standalone_id) THEN
    RAISE EXCEPTION 'Expected stale actions to leave the linked row alone';
  END IF;

  PERFORM set_config('request.jwt.claims', '{"role":"authenticated","app_metadata":{"role":"super_admin"}}', true);
  IF NOT public.delete_unmatched_attendance(unnamed_id) THEN
    RAISE EXCEPTION 'Expected deletion of the selected standalone row';
  END IF;
  IF EXISTS (SELECT 1 FROM public.attendance WHERE id = unnamed_id)
     OR public.delete_unmatched_attendance(unnamed_id) THEN
    RAISE EXCEPTION 'Expected deletion to affect only a row still in the queue';
  END IF;
END;
$test$;

ROLLBACK;
