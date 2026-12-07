-- Run as the database owner. Test shares and outbox messages are rolled back.
begin;

do $test$
declare
  group_a uuid := gen_random_uuid();
  group_b uuid := gen_random_uuid();
  active_token text;
  other_year_token text;
  other_group_token text;
  revoked_token text;
  before_count bigint;
begin
  insert into public.lookup_values (id, type, value)
  values (group_a, 'GROUP', 'Presentation test ' || group_a),
         (group_b, 'GROUP', 'Presentation test ' || group_b);

  insert into public.lupg_presentation_shares (month, kelompok_id)
  values (date '2900-01-01', group_a) returning token into active_token;
  insert into public.lupg_presentation_shares (month, kelompok_id)
  values (date '2901-01-01', group_a) returning token into other_year_token;
  insert into public.lupg_presentation_shares (month, kelompok_id)
  values (date '2900-01-01', group_b) returning token into other_group_token;
  insert into public.lupg_presentation_shares (month, kelompok_id)
  values (date '2900-02-01', group_a) returning token into revoked_token;

  perform set_config('lupg.presentation_updates', '', true);
  perform set_config('lupg.presentation_scopes', '', true);
  perform lupg_presentation_private.notify_decks(group_a, 2900);
  perform lupg_presentation_private.notify_decks(group_a, 2900);

  if (select count(*) from realtime.messages
      where topic = 'lupg-presentation:share:' || active_token and event = 'changed') <> 2
    or (select count(*) from realtime.messages
        where topic in ('lupg-presentation:share:' || other_year_token,
                        'lupg-presentation:share:' || other_group_token)) <> 2
    or (select count(*) from realtime.messages
        where topic = 'lupg-presentation:internal:' || group_a and payload->>'year' = '2900') <> 1
    or exists (select 1 from realtime.messages
               where topic = 'lupg-presentation:share:' || active_token
                 and (payload - 'id') <> '{}'::jsonb) then
    raise exception 'Presentation update escaped its scope, leaked data, or was duplicated';
  end if;

  perform set_config('lupg.presentation_updates', '', true);
  select count(*) into before_count from realtime.messages
    where topic = 'lupg-presentation:share:' || revoked_token;
  update public.lupg_presentation_shares set is_active = false where token = revoked_token;
  if (select count(*) from realtime.messages
      where topic = 'lupg-presentation:share:' || revoked_token) <> before_count + 1 then
    raise exception 'Disabled share did not notify its existing viewers';
  end if;

  perform set_config('presentation_test.active_topic', 'lupg-presentation:share:' || active_token, true);
  perform set_config('presentation_test.revoked_topic', 'lupg-presentation:share:' || revoked_token, true);
  perform set_config('presentation_test.internal_topic', 'lupg-presentation:internal:' || group_a, true);
  perform set_config('presentation_test.other_internal_topic', 'lupg-presentation:internal:' || group_b, true);
  perform set_config('presentation_test.team_group', 'Presentation test ' || group_a, true);
end;
$test$;

set local role anon;
do $test$
begin
  perform set_config('realtime.topic', current_setting('presentation_test.active_topic'), true);
  if not exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Anonymous viewer cannot join their active share topic';
  end if;
  perform set_config('realtime.topic', current_setting('presentation_test.revoked_topic'), true);
  if exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Anonymous viewer can join a revoked share topic';
  end if;
  perform set_config('realtime.topic', current_setting('presentation_test.internal_topic'), true);
  if exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Anonymous viewer can join an internal deck topic';
  end if;
  if has_function_privilege('anon', 'lupg_presentation_private.send_update(text, integer)', 'execute') then
    raise exception 'Anonymous viewer can emit a presentation update';
  end if;
end;
$test$;

set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'app_metadata', jsonb_build_object('role', 'team_manager', 'kelompok', current_setting('presentation_test.team_group'))
  )::text, true);

  perform set_config('realtime.topic', current_setting('presentation_test.internal_topic'), true);
  if not exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Team manager cannot join their own deck topic';
  end if;
  perform set_config('realtime.topic', current_setting('presentation_test.other_internal_topic'), true);
  if exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Team manager can join another group deck topic';
  end if;
  perform set_config('realtime.topic', 'lupg-presentation:internal:desa', true);
  if exists (select 1 from realtime.messages where topic = realtime.topic()) then
    raise exception 'Team manager can join the all-group deck topic';
  end if;
end;
$test$;

rollback;
