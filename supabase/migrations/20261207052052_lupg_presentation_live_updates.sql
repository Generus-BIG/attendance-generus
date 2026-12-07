create schema lupg_presentation_private;
revoke all on schema lupg_presentation_private from public;
grant usage on schema lupg_presentation_private to anon, authenticated;

-- A public share token authorizes only its invalidation channel. Reading the
-- deck still requires the token check and slide projection in the public RPC.
create function lupg_presentation_private.can_receive_update()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when realtime.topic() like 'lupg-presentation:share:%' then exists (
      select 1 from public.lupg_presentation_shares s
      where s.token = split_part(realtime.topic(), ':', 3) and s.is_active
        and realtime.topic() = 'lupg-presentation:share:' || s.token
    )
    when realtime.topic() like 'lupg-presentation:internal:%' and auth.uid() is not null then
      public.user_role() in ('super_admin', 'admin')
      or (public.user_role() = 'team_manager' and
          realtime.topic() = 'lupg-presentation:internal:' || public.user_kelompok_id()::text)
    else false
  end;
$$;

revoke all on function lupg_presentation_private.can_receive_update() from public, anon, authenticated;
grant execute on function lupg_presentation_private.can_receive_update() to anon, authenticated;

create policy lupg_presentation_receive_update on realtime.messages
  for select to anon, authenticated
  using (
    extension = 'broadcast'
    and topic = (select realtime.topic())
    and (select lupg_presentation_private.can_receive_update())
  );

create function lupg_presentation_private.send_update(p_topic text, p_year integer default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  -- A bulk edit can touch the same deck via several triggers in one transaction.
  sent text := coalesce(nullif(current_setting('lupg.presentation_updates', true), ''), '|');
  marker text := p_topic || ':' || coalesce(p_year::text, '') || '|';
begin
  if strpos(sent, '|' || marker) > 0 then return; end if;
  perform set_config('lupg.presentation_updates', sent || marker, true);
  perform realtime.send(
    case when p_year is null then '{}'::jsonb else jsonb_build_object('year', p_year) end,
    'changed', p_topic, true
  );
end;
$$;

create function lupg_presentation_private.notify_decks(p_kelompok uuid, p_year integer)
returns void
language plpgsql
set search_path = ''
as $$
declare
  target text;
  scopes text := coalesce(nullif(current_setting('lupg.presentation_scopes', true), ''), '|');
  scope text := coalesce(p_kelompok::text, 'all') || ':' || coalesce(p_year::text, '') || '|';
begin
  if strpos(scopes, '|' || scope) > 0 then return; end if;
  perform set_config('lupg.presentation_scopes', scopes || scope, true);

  perform lupg_presentation_private.send_update('lupg-presentation:internal:desa', p_year);
  if p_kelompok is not null then
    perform lupg_presentation_private.send_update('lupg-presentation:internal:' || p_kelompok, p_year);
  else
    for target in select id::text from public.lookup_values where type = 'GROUP' loop
      perform lupg_presentation_private.send_update('lupg-presentation:internal:' || target, p_year);
    end loop;
  end if;

  for target in
    select s.token from public.lupg_presentation_shares s
    where s.is_active
      and (p_kelompok is null or s.kelompok_id is null or s.kelompok_id = p_kelompok)
      and (p_year is null or (s.month >= make_date(p_year, 1, 1) and s.month < make_date(p_year + 1, 1, 1)))
  loop
    perform lupg_presentation_private.send_update('lupg-presentation:share:' || target);
  end loop;
end;
$$;

-- Report child edits already touch their parent report. The deck also reads
-- the live census and common definitions without going through that parent.
create function lupg_presentation_private.notify_report_or_sensus()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  old_year integer;
  new_year integer;
begin
  if tg_argv[0] = 'report' then
    if tg_op <> 'INSERT' then old_year := extract(year from old.month)::integer; end if;
    if tg_op <> 'DELETE' then new_year := extract(year from new.month)::integer; end if;
  end if;

  if tg_op <> 'DELETE' then
    perform lupg_presentation_private.notify_decks(new.kelompok_id, new_year);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and
      (old.kelompok_id, old_year) is distinct from (new.kelompok_id, new_year)) then
    perform lupg_presentation_private.notify_decks(old.kelompok_id, old_year);
  end if;
  return null;
end;
$$;

create function lupg_presentation_private.notify_definitions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform lupg_presentation_private.notify_decks(null, null);
  return null;
end;
$$;

create function lupg_presentation_private.notify_share()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Viewers on a revoked or rotated link must recheck the old token too.
  if tg_op <> 'INSERT' then
    perform lupg_presentation_private.send_update('lupg-presentation:share:' || old.token);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.token is distinct from old.token) then
    perform lupg_presentation_private.send_update('lupg-presentation:share:' || new.token);
  end if;
  return null;
end;
$$;

revoke all on function lupg_presentation_private.send_update(text, integer) from public, anon, authenticated;
revoke all on function lupg_presentation_private.notify_decks(uuid, integer) from public, anon, authenticated;
revoke all on function lupg_presentation_private.notify_report_or_sensus() from public, anon, authenticated;
revoke all on function lupg_presentation_private.notify_definitions() from public, anon, authenticated;
revoke all on function lupg_presentation_private.notify_share() from public, anon, authenticated;

create trigger lupg_presentation_report_changed
  after insert or update or delete on public.lupg_monthly_reports
  for each row execute function lupg_presentation_private.notify_report_or_sensus('report');

create trigger lupg_presentation_sensus_changed
  after insert or update of count, kelompok_id, category_code, gender or delete on public.lupg_sensus
  for each row execute function lupg_presentation_private.notify_report_or_sensus('sensus');

create trigger lupg_presentation_share_changed
  after insert or update of token, is_active, selected_slide_keys, month, kelompok_id or delete on public.lupg_presentation_shares
  for each row execute function lupg_presentation_private.notify_share();

do $$
declare
  source_table text;
begin
  foreach source_table in array array[
    'lookup_values',
    'lupg_program_definitions',
    'lupg_metric_definitions',
    'lupg_sarpras_items',
    'lupg_mustin_templates',
    'lupg_character_target_templates',
    'lupg_character_target_items',
    'lupg_character_monitoring_activities'
  ] loop
    execute format(
      'create trigger lupg_presentation_definition_changed after insert or update or delete on public.%I
       for each statement execute function lupg_presentation_private.notify_definitions()',
      source_table
    );
  end loop;
end;
$$;
