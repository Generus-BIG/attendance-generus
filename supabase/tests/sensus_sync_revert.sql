-- Run against a disposable database as the database owner.
begin;

do $test$
declare
  actor uuid := gen_random_uuid();
  group_a uuid := gen_random_uuid();
  group_b uuid := gen_random_uuid();
  label_a text := 'Sensus test ' || group_a;
  label_b text := 'Sensus test ' || group_b;
  category_ar uuid;
  participant uuid := gen_random_uuid();
  applied_run uuid := gen_random_uuid();
  duplicate_run uuid := gen_random_uuid();
  update_item uuid := gen_random_uuid();
  insert_item uuid := gen_random_uuid();
  duplicate_item uuid := gen_random_uuid();
  added uuid;
  result jsonb;
begin
  select id into strict category_ar from public.lookup_values where type = 'CATEGORY' and value = 'AR';
  insert into auth.users (id) values (actor);
  insert into public.lookup_values (id, type, value)
  values (group_a, 'GROUP', label_a), (group_b, 'GROUP', label_b);
  insert into public.participants (id, name, gender, group_id, category_id, birth_date, is_khusus)
  values (participant, 'Fixture existing', 'L', group_a, category_ar, '2010-01-01', false);
  insert into public.sensus_sync_runs (id, mode) values (applied_run, 'manual'), (duplicate_run, 'manual');
  insert into public.sensus_sync_items
    (id, run_id, source_name, source_kelompok, source_gender, source_birth_date,
     source_kategori, source_khusus, confidence, matched_participant_id, patch)
  values
    (update_item, applied_run, 'Fixture existing', label_a, 'L', '2010-02-01', 'APR', true, 'exact', participant, '{}'),
    (insert_item, applied_run, 'Fixture new', label_a, 'P', '2010-03-01', 'AR', false, 'none', null, '{}'),
    (duplicate_item, duplicate_run, 'Fixture repeated', label_a, 'L', '2010-03-01', 'AR', false, 'none', null, '{}'),
    (gen_random_uuid(), duplicate_run, 'Fixture repeated', label_b, 'L', '2010-03-01', 'AR', false, 'none', null, '{}');

  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', actor,
    'app_metadata', jsonb_build_object('role', 'admin'))::text, true);

  begin
    perform public.apply_sensus_sync_items(array[duplicate_item]);
    raise exception 'Accepted the same identity in multiple groups';
  exception when raise_exception then
    if sqlerrm not like 'Duplicate identities%' then raise; end if;
  end;

  result := public.apply_sensus_sync_items(array[update_item, insert_item]);
  if result <> '{"applied":2,"failed":0}'::jsonb then raise exception 'Apply failed: %', result; end if;
  result := public.preview_sensus_sync_revert(applied_run);
  if result <> '{"archived":1,"restored":1,"reverted_at":null}'::jsonb then
    raise exception 'Unexpected preview: %', result;
  end if;
  select matched_participant_id into added from public.sensus_sync_items where id = insert_item;
  if added is null then raise exception 'Applied insert has no participant'; end if;

  -- A conflict on the update must also roll back the preceding archive.
  update public.participants set birth_place = 'Later edit' where id = participant;
  begin
    perform public.revert_sensus_sync_run(applied_run);
    raise exception 'Overwrote a later edit';
  exception when raise_exception then
    if sqlerrm not like 'A participant changed after%' then raise; end if;
  end;
  if not exists (select 1 from public.participants where id = added and status_active) then
    raise exception 'A conflict left a partial rollback';
  end if;
  update public.participants set birth_place = null where id = participant;

  result := public.revert_sensus_sync_run(applied_run);
  if (result->>'reverted_at') is null
    or result <> public.revert_sensus_sync_run(applied_run)
    or exists (select 1 from public.participants where id = added) then
    raise exception 'Revert should be repeatable and hide archived participants';
  end if;
  if not exists (select 1 from public.participants where id = participant
    and birth_date = '2010-01-01' and category_id = category_ar and is_khusus = false) then
    raise exception 'Participant fields were not restored from the journal';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', actor,
    'app_metadata', jsonb_build_object('role', 'team_manager'))::text, true);
  begin
    perform public.revert_sensus_sync_run(applied_run);
    raise exception 'Expected Team Manager to be denied';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  if not exists (select 1 from public.participants where id = added
    and status_active = false and sensus_sync_reverted_at is not null) then
    raise exception 'Revert lost the participant instead of archiving it';
  end if;
  if has_function_privilege('anon', 'public.revert_sensus_sync_run(uuid)', 'execute') then
    raise exception 'Anonymous callers can revert';
  end if;
end;
$test$;

rollback;
