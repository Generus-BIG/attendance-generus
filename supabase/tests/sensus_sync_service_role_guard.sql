begin;

set local role service_role;
do $test$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  -- A null array reaches input validation without writing to any sync table.
  perform public.apply_sensus_sync_items(null::uuid[]);
  raise exception 'Expected the null array to fail';
exception when null_value_not_allowed then
  null;
end;
$test$;

set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"admin"}}', true);
  perform public.apply_sensus_sync_items(null::uuid[]);
  raise exception 'Expected the null array to fail';
exception when null_value_not_allowed then
  null;
end;
$test$;

do $test$
begin
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"team_manager"}}', true);
  perform public.apply_sensus_sync_items(null::uuid[]);
  raise exception 'Expected the team manager to be rejected';
exception when insufficient_privilege then
  if sqlerrm <> 'Forbidden' then
    raise;
  end if;
end;
$test$;

reset role;
do $test$
begin
  if has_function_privilege('anon', 'public.apply_sensus_sync_items(uuid[])', 'execute') then
    raise exception 'Anonymous callers can execute the apply RPC';
  end if;
end;
$test$;

rollback;
