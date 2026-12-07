-- Run against a migrated database as the database owner. All test changes roll back.
begin;
do $test$
declare
  test_month date;
  share_token text;
  payload jsonb;
begin
  select m::date into strict test_month
  from generate_series(date '2900-01-01', date '2900-12-01', interval '1 month') m
  where not exists (select from public.lupg_presentation_shares s where s.month = m and s.kelompok_id is null)
  limit 1;

  insert into public.lupg_presentation_shares(month, selected_slide_keys)
    values (test_month, array['cover']) returning token into share_token;
  payload := public.get_public_lupg_presentation_payload(share_token);
  if payload->>'status' is distinct from 'ok'
    or payload#>'{data,selectedSlideKeys}' is distinct from '["cover"]'::jsonb
    or exists (
      select from jsonb_each(payload->'data') f
      where f.key <> 'selectedSlideKeys' and jsonb_typeof(f.value) = 'array' and f.value <> '[]'::jsonb
    ) then raise exception 'Cover-only share includes another slide or its data'; end if;

  update public.lupg_presentation_shares set selected_slide_keys = array['photo:deleted'] where token = share_token;
  payload := public.get_public_lupg_presentation_payload(share_token);
  if payload#>'{data,activityPhotos}' is distinct from '[]'::jsonb
    or payload#>'{data,selectedSlideKeys}' is distinct from '["photo:deleted"]'::jsonb
    then raise exception 'Deleted material must not fall back to the full deck'; end if;

  update public.lupg_presentation_shares set selected_slide_keys = array['character-monitoring-recap'] where token = share_token;
  payload := public.get_public_lupg_presentation_payload(share_token);
  if jsonb_typeof(payload#>'{data,monitoringTotals}') is distinct from 'object'
    or (payload->'data') ?| array['monitoringMasterSensus', 'monitoringDerivedSensus']
    or payload#>'{data,sensusCells}' is distinct from '[]'::jsonb
    then raise exception 'Monitoring must publish only the displayed census totals'; end if;

  update public.lupg_presentation_shares set selected_slide_keys = null where token = share_token;
  payload := public.get_public_lupg_presentation_payload(share_token);
  if payload->>'status' is distinct from 'ok' or (payload->'data') ? 'selectedSlideKeys'
    then raise exception 'Legacy full deck changed'; end if;

  update public.lupg_presentation_shares set is_active = false where token = share_token;
  if public.get_public_lupg_presentation_payload(share_token)->>'status' is distinct from 'unavailable'
    then raise exception 'Disabled link is still readable'; end if;

  if has_function_privilege('anon','public.lupg_presentation_source_payload(text)','execute')
    or has_function_privilege('authenticated','public.lupg_presentation_source_payload(text)','execute')
    then raise exception 'Browser role can read the unfiltered source'; end if;
end;
$test$;
rollback;
