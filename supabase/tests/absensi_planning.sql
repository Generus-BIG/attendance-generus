BEGIN;

INSERT INTO public.lookup_values (id, type, value)
VALUES
  ('a1000000-0000-4000-8000-000000000001', 'GROUP', 'Perencanaan test group'),
  ('a1000000-0000-4000-8000-000000000002', 'CATEGORY', 'Perencanaan test category');

SET LOCAL ROLE authenticated;

DO $test$
DECLARE
  first_card uuid := 'a2000000-0000-4000-8000-000000000001';
  second_card uuid := 'a2000000-0000-4000-8000-000000000002';
  third_card uuid := 'a2000000-0000-4000-8000-000000000003';
  weekly uuid := 'a3000000-0000-4000-8000-000000000001';
  monthly uuid := 'a3000000-0000-4000-8000-000000000002';
  one_off uuid := 'a3000000-0000-4000-8000-000000000003';
  second_occurrence uuid;
  third_occurrence uuid;
  app_role text;
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"a4000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);

  PERFORM public.save_absensi_kanban_card(first_card, '{"title":"First","labels":["idea"]}', 'inbox');
  PERFORM public.save_absensi_kanban_card(first_card, '{"title":"Retry"}', 'done');
  PERFORM public.save_absensi_kanban_card(second_card, '{"title":"Second"}', 'inbox');
  PERFORM public.save_absensi_kanban_card(third_card, '{"title":"Third"}', 'todo');

  PERFORM public.move_absensi_kanban_card(second_card, 'todo', 1, third_card);
  IF (SELECT array_agg(id ORDER BY position) FROM public.absensi_kanban_cards
      WHERE id IN (second_card, third_card) AND status = 'todo')
      IS DISTINCT FROM ARRAY[second_card, third_card] THEN
    RAISE EXCEPTION 'A cross-column move must place the card before the supplied anchor';
  END IF;

  PERFORM public.move_absensi_kanban_card(second_card, 'todo', 2);
  IF (SELECT array_agg(id ORDER BY position) FROM public.absensi_kanban_cards
      WHERE id IN (second_card, third_card) AND status = 'todo')
      IS DISTINCT FROM ARRAY[third_card, second_card] THEN
    RAISE EXCEPTION 'Moving without an anchor must append to the destination column';
  END IF;

  BEGIN
    PERFORM public.move_absensi_kanban_card(second_card, 'done', 2);
    RAISE EXCEPTION 'A stale card move unexpectedly succeeded';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  BEGIN
    PERFORM public.move_absensi_kanban_card(third_card, 'todo', 1, first_card);
    RAISE EXCEPTION 'A stale destination anchor unexpectedly succeeded';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  IF NOT EXISTS (
    SELECT 1 FROM public.absensi_kanban_cards WHERE id = first_card AND title = 'First' AND status = 'inbox'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.absensi_kanban_cards WHERE id = second_card AND revision = 3 AND status = 'todo'
  ) THEN
    RAISE EXCEPTION 'A retry or failed move changed the saved cards';
  END IF;

  PERFORM public.create_generus_activities(weekly, '{
    "title":"Weekly","starts_on":"2027-01-05","ends_on":"2027-01-06","start_time":"19:30",
    "location":"Hall","kelompok_id":"a1000000-0000-4000-8000-000000000001",
    "category_id":"a1000000-0000-4000-8000-000000000002"
  }', 'weekly', '2027-01-19');
  PERFORM public.create_generus_activities(weekly, '{"title":"Retry","starts_on":"2027-01-05"}', 'weekly', '2027-01-19');
  PERFORM public.create_generus_activities(monthly, '{"title":"Monthly","starts_on":"2027-01-31"}', 'monthly', '2027-06-30');
  PERFORM public.create_generus_activities(one_off, '{"title":"Year end","starts_on":"2027-12-31"}');

  IF (SELECT array_agg(starts_on ORDER BY occurrence_index) FROM public.generus_activities WHERE series_id = weekly)
      IS DISTINCT FROM ARRAY[DATE '2027-01-05', DATE '2027-01-12', DATE '2027-01-19'] THEN
    RAISE EXCEPTION 'Weekly repeats must include the cutoff and be retry-safe';
  END IF;
  IF (SELECT array_agg(starts_on ORDER BY occurrence_index) FROM public.generus_activities WHERE series_id = monthly)
      IS DISTINCT FROM ARRAY[DATE '2027-01-31', DATE '2027-03-31', DATE '2027-05-31'] THEN
    RAISE EXCEPTION 'Monthly repeats must skip dates absent from the month';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.generus_activities
    WHERE id = weekly AND active_days && daterange(DATE '2027-01-06', DATE '2027-01-07')
  ) OR NOT EXISTS (
    SELECT 1 FROM public.generus_activities WHERE id = one_off
      AND start_time IS NULL AND end_time IS NULL AND location IS NULL
  ) THEN
    RAISE EXCEPTION 'An ongoing event must overlap the next day and optional fields can be omitted';
  END IF;

  SELECT id INTO STRICT second_occurrence FROM public.generus_activities WHERE series_id = weekly AND occurrence_index = 2;
  SELECT id INTO STRICT third_occurrence FROM public.generus_activities WHERE series_id = weekly AND occurrence_index = 3;
  PERFORM public.change_generus_activities(second_occurrence, 1, 'one', '{"starts_on":"2027-01-13","notes":"One date"}');
  PERFORM public.change_generus_activities(second_occurrence, 2, 'following', '{"starts_on":"2027-01-15","location":null}');

  IF NOT EXISTS (SELECT 1 FROM public.generus_activities WHERE id = weekly AND starts_on = DATE '2027-01-05' AND location = 'Hall')
    OR NOT EXISTS (SELECT 1 FROM public.generus_activities WHERE id = second_occurrence
      AND starts_on = DATE '2027-01-15' AND ends_on = DATE '2027-01-16' AND location IS NULL AND notes = 'One date')
    OR NOT EXISTS (SELECT 1 FROM public.generus_activities WHERE id = third_occurrence
      AND starts_on = DATE '2027-01-21' AND ends_on = DATE '2027-01-22' AND location IS NULL AND notes IS NULL) THEN
    RAISE EXCEPTION 'Series updates must shift affected dates and preserve omitted fields per occurrence';
  END IF;
  BEGIN
    PERFORM public.change_generus_activities(second_occurrence, 3, 'following', '{"ends_on":"2027-01-15","end_time":"09:00"}');
    RAISE EXCEPTION 'An invalid time range unexpectedly succeeded';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF EXISTS (SELECT 1 FROM public.generus_activities WHERE series_id = weekly AND end_time IS NOT NULL) THEN
    RAISE EXCEPTION 'A failed series edit must roll back in full';
  END IF;

  PERFORM public.change_generus_activities(third_occurrence, 2, 'one');
  IF (SELECT count(*) FROM public.generus_activities WHERE series_id = weekly) <> 2 THEN
    RAISE EXCEPTION 'Single-date deletion removed other occurrences';
  END IF;
  PERFORM public.change_generus_activities(second_occurrence, 3, 'following');
  IF (SELECT count(*) FROM public.generus_activities WHERE series_id = weekly) <> 1
    OR NOT EXISTS (SELECT 1 FROM public.generus_activities WHERE id = weekly) THEN
    RAISE EXCEPTION 'Series deletion removed earlier occurrences';
  END IF;

  PERFORM set_config('request.jwt.claims', '{"sub":"a4000000-0000-4000-8000-000000000002","role":"authenticated","app_metadata":{"role":"super_admin"}}', true);
  IF NOT EXISTS (SELECT 1 FROM public.absensi_kanban_cards WHERE id = first_card)
    OR NOT EXISTS (SELECT 1 FROM public.generus_activities WHERE id = one_off) THEN
    RAISE EXCEPTION 'The records must be shared by both admin roles';
  END IF;
  PERFORM public.delete_absensi_kanban_card(third_card, 1);
  PERFORM public.change_generus_activities(one_off, 1, 'one', '{"notes":"Super Admin edit"}');

  FOREACH app_role IN ARRAY ARRAY['team_manager', 'mt', 'member'] LOOP
    PERFORM set_config('request.jwt.claims', jsonb_build_object(
      'sub', 'a4000000-0000-4000-8000-000000000003', 'role', 'authenticated',
      'app_metadata', jsonb_build_object('role', app_role), 'user_metadata', '{"role":"admin"}'::jsonb
    )::text, true);
    IF EXISTS (SELECT 1 FROM public.absensi_kanban_cards WHERE id = first_card)
      OR EXISTS (SELECT 1 FROM public.generus_activities WHERE id = weekly) THEN
      RAISE EXCEPTION 'Role % can read restricted planning data', app_role;
    END IF;
    BEGIN
      PERFORM public.move_absensi_kanban_card(first_card, 'done', 1);
      RAISE EXCEPTION 'Role % can move restricted cards', app_role;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.change_generus_activities(weekly, 1, 'one');
      RAISE EXCEPTION 'Role % can remove restricted activities', app_role;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
  END LOOP;
END;
$test$;

SET LOCAL ROLE anon;

DO $test$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  BEGIN
    PERFORM 1 FROM public.absensi_kanban_cards;
    RAISE EXCEPTION 'Anonymous callers can read the board';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM 1 FROM public.generus_activities;
    RAISE EXCEPTION 'Anonymous callers can read the calendar';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.create_generus_activities(gen_random_uuid(), '{"title":"Anonymous","starts_on":"2027-01-01"}');
    RAISE EXCEPTION 'Anonymous callers can create activities';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$test$;

ROLLBACK;
