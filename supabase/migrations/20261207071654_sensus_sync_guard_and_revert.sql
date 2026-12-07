create index on sensus_sync_private.reversions (reverted_by);

alter table public.sensus_sync_runs
  add column duplicate_count integer not null default 0 check (duplicate_count >= 0),
  add column conflict_count integer not null default 0 check (conflict_count >= 0);

create or replace function public.sensus_sync_reconcile_applied()
returns void
language sql
security definer
set search_path = ''
as $$
  with matching as (
    select lower(regexp_replace(i.source_name, '[^a-zA-Z0-9]', '', 'g')) as name_key,
           i.source_kelompok, i.source_gender, i.source_birth_date, i.source_kategori, i.source_khusus,
           min(p.id::text)::uuid as participant_id
    from public.sensus_sync_items i
    join public.sensus_sync_runs r on r.id = i.run_id and r.status = 'staged'
    join public.participants p on p.id = i.matched_participant_id
    join public.lookup_values g on g.id = p.group_id and g.value = i.source_kelompok
    join public.lookup_values c on c.id = p.category_id
    where i.status = 'applied'
      and p.sensus_sync_reverted_at is null
      and p.gender = i.source_gender
      and p.birth_date is not distinct from i.source_birth_date
      and p.is_khusus is not distinct from i.source_khusus
      and (c.value = i.source_kategori
           or (i.source_kategori = 'GPN A' and c.value = 'GPN B'
               and public.calculate_age(p.birth_date) >= 23))
      and not exists (select 1 from sensus_sync_private.reversions v where v.run_id = r.id)
    group by 1, 2, 3, 4, 5, 6
    having count(distinct p.id) = 1
  )
  update public.sensus_sync_items i
  set status = 'applied', matched_participant_id = m.participant_id, error = null
  from matching m, public.sensus_sync_runs r
  where r.id = i.run_id and r.status = 'staged'
    and not exists (select 1 from sensus_sync_private.reversions v where v.run_id = r.id)
    and i.status = 'pending'
    and (i.matched_participant_id is null or i.matched_participant_id = m.participant_id)
    and lower(regexp_replace(i.source_name, '[^a-zA-Z0-9]', '', 'g')) = m.name_key
    and i.source_kelompok = m.source_kelompok
    and i.source_gender = m.source_gender
    and i.source_birth_date is not distinct from m.source_birth_date
    and i.source_kategori = m.source_kategori
    and i.source_khusus = m.source_khusus;
$$;

create or replace function public.apply_sensus_sync_items(p_item_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_service boolean := current_setting('role', true) is not distinct from 'service_role';
  v_id uuid;
  v_item public.sensus_sync_items%rowtype;
  v_group_id uuid;
  v_category_id uuid;
  v_before public.participants%rowtype;
  v_after public.participants%rowtype;
  v_ok integer := 0;
  v_fail integer := 0;
begin
  if not v_service and (auth.uid() is null or public.user_role() not in ('admin', 'super_admin')) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if p_item_ids is null then
    raise exception 'item_ids required' using errcode = '22004';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.sensus_sync.write', 0));
  if v_service then
    perform 1 from public.sensus_sync_settings where id = 1 and auto_apply_new for share;
    if not found then
      return jsonb_build_object('applied', 0, 'failed', 0);
    end if;
  end if;

  if exists (
    select 1 from public.sensus_sync_items i
    join public.sensus_sync_runs r on r.id = i.run_id
    where i.id = any(p_item_ids) and i.status = 'pending'
      and (r.status <> 'staged' or exists (
        select 1 from sensus_sync_private.reversions v where v.run_id = r.id
      ))
  ) then
    raise exception 'This sync run cannot be applied. Stage a fresh source after resolving the error.';
  end if;

  -- Validate historical staged rows too. The Edge Function drops ambiguous
  -- identities before staging new snapshots.
  if exists (
    with chosen as (
      select run_id, lower(regexp_replace(source_name, '[^a-zA-Z0-9]', '', 'g')) as name_key,
             source_gender, source_birth_date
      from public.sensus_sync_items
      where id = any(p_item_ids) and status = 'pending'
    )
    select 1 from chosen c join public.sensus_sync_items i
      on i.run_id = c.run_id
      and lower(regexp_replace(i.source_name, '[^a-zA-Z0-9]', '', 'g')) = c.name_key
      and i.source_gender = c.source_gender
      and i.source_birth_date is not distinct from c.source_birth_date
    group by c.run_id, c.name_key, c.source_gender, c.source_birth_date
    having count(distinct i.id) > 1
  ) then
    raise exception 'Duplicate identities in the staged source. Stage a fresh source before applying.';
  end if;

  foreach v_id in array p_item_ids loop
    begin
      select * into v_item from public.sensus_sync_items
      where id = v_id and status = 'pending' for update;
      if not found then continue; end if;

      select id into strict v_group_id from public.lookup_values
      where type = 'GROUP' and value = v_item.source_kelompok;
      select id into strict v_category_id from public.lookup_values
      where type = 'CATEGORY' and value = v_item.source_kategori;
      v_before := null;

      if v_service and (v_item.confidence <> 'none' or v_item.matched_participant_id is not null
                         or jsonb_array_length(coalesce(v_item.patch->'candidates', '[]'::jsonb)) <> 0) then
        raise exception 'Auto-Apply only accepts new rows without candidates';
      end if;

      if v_item.matched_participant_id is null then
        if jsonb_array_length(coalesce(v_item.patch->'candidates', '[]'::jsonb)) <> 0 then
          raise exception 'Select a participant before applying this row';
        end if;
        if exists (
          select 1 from public.participants p
          where p.group_id = v_group_id and p.gender = v_item.source_gender
            and p.sensus_sync_reverted_at is null
            and lower(regexp_replace(p.name, '[^a-zA-Z0-9]', '', 'g'))
                = lower(regexp_replace(v_item.source_name, '[^a-zA-Z0-9]', '', 'g'))
        ) then
          raise exception 'A matching participant already exists. Stage a fresh source.';
        end if;
        insert into public.participants
          (name, gender, group_id, category_id, status_active, birth_date, is_khusus)
        values
          (v_item.source_name, v_item.source_gender, v_group_id, v_category_id, true,
           v_item.source_birth_date, v_item.source_khusus)
        returning * into v_after;
      else
        select * into v_before from public.participants
        where id = v_item.matched_participant_id and group_id = v_group_id
          and gender = v_item.source_gender and sensus_sync_reverted_at is null
        for update;
        if not found then
          raise exception 'Matched participant is no longer available in this group';
        end if;
        if jsonb_typeof(v_item.patch->'current') = 'object'
          and (v_before.birth_date::text is distinct from v_item.patch#>>'{current,birth_date}'
            or v_before.is_khusus::text is distinct from v_item.patch#>>'{current,khusus}'
            or (select value from public.lookup_values where id = v_before.category_id)
               is distinct from v_item.patch#>>'{current,kategori}') then
          raise exception 'Matched participant changed after review. Stage a fresh source.';
        end if;
        if exists (
          select 1 from public.sensus_sync_items i
          where i.run_id = v_item.run_id and i.matched_participant_id = v_before.id
            and i.status = 'applied' and i.id <> v_item.id
        ) then
          raise exception 'This participant is already matched to another applied row in this run';
        end if;
        update public.participants
        set birth_date = v_item.source_birth_date,
            category_id = v_category_id,
            is_khusus = v_item.source_khusus
        where id = v_before.id
        returning * into v_after;
      end if;

      if v_before.id is null or to_jsonb(v_before) is distinct from to_jsonb(v_after) then
        insert into sensus_sync_private.changes (run_id, participant_id, before_row, after_row)
        values (v_item.run_id, v_after.id,
                case when v_before.id is not null then to_jsonb(v_before) end,
                to_jsonb(v_after));
      end if;
      update public.sensus_sync_items
      set status = 'applied', matched_participant_id = v_after.id, error = null
      where id = v_id;
      v_ok := v_ok + 1;
    exception when others then
      update public.sensus_sync_items set error = sqlerrm where id = v_id and status = 'pending';
      v_fail := v_fail + 1;
    end;
  end loop;

  perform public.sensus_sync_reconcile_applied();
  return jsonb_build_object('applied', v_ok, 'failed', v_fail);
end;
$$;

create function public.preview_sensus_sync_revert(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reversion sensus_sync_private.reversions%rowtype;
begin
  if auth.uid() is null or public.user_role() not in ('admin', 'super_admin') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  select * into v_reversion from sensus_sync_private.reversions where run_id = p_run_id;
  if found then
    return jsonb_build_object('archived', v_reversion.archived, 'restored', v_reversion.restored,
                              'reverted_at', v_reversion.reverted_at);
  end if;
  return (
    select jsonb_build_object(
      'archived', count(*) filter (where before_row is null),
      'restored', count(*) filter (where before_row is not null),
      'reverted_at', null
    ) from sensus_sync_private.changes where run_id = p_run_id
  );
end;
$$;

create function public.revert_sensus_sync_run(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change sensus_sync_private.changes%rowtype;
  v_current public.participants%rowtype;
  v_original public.participants%rowtype;
  v_at timestamptz := clock_timestamp();
  v_archived integer := 0;
  v_restored integer := 0;
begin
  if auth.uid() is null or public.user_role() not in ('admin', 'super_admin') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('public.sensus_sync.write', 0));
  if exists (select 1 from sensus_sync_private.reversions where run_id = p_run_id) then
    return public.preview_sensus_sync_revert(p_run_id);
  end if;

  if exists (
    select 1 from sensus_sync_private.changes c
    join sensus_sync_private.changes later
      on later.participant_id = c.participant_id and later.id > c.id and later.run_id <> c.run_id
    where c.run_id = p_run_id
      and not exists (select 1 from sensus_sync_private.reversions v where v.run_id = later.run_id)
  ) then
    raise exception 'A later sync changed a participant in this run. Revert that run first.';
  end if;

  for v_change in
    select * from sensus_sync_private.changes where run_id = p_run_id order by id desc
  loop
    select * into v_current from public.participants
    where id = v_change.participant_id for update;
    if not found or to_jsonb(v_current) is distinct from v_change.after_row then
      raise exception 'A participant changed after this sync. Review the newer edits before reverting.';
    end if;

    if v_change.before_row is null then
      if exists (select 1 from public.attendance
        where participant_id = v_current.id or merged_with_participant_id = v_current.id)
        or exists (select 1 from public.lupg_intensif_attendance where participant_id = v_current.id) then
        raise exception 'An added participant has attendance records. Review those links before reverting.';
      end if;
      update public.participants set status_active = false, sensus_sync_reverted_at = v_at
        where id = v_current.id;
      v_archived := v_archived + 1;
    else
      v_original := jsonb_populate_record(null::public.participants, v_change.before_row);
      update public.participants
      set birth_date = v_original.birth_date, category_id = v_original.category_id,
          is_khusus = v_original.is_khusus
      where id = v_current.id
      returning * into v_current;
      if to_jsonb(v_current) is distinct from v_change.before_row then
        raise exception 'The original participant values cannot be restored under current census rules.';
      end if;
      v_restored := v_restored + 1;
    end if;
  end loop;

  if v_archived + v_restored = 0 then
    raise exception 'This run has no recorded participant changes to revert.';
  end if;
  insert into sensus_sync_private.reversions (run_id, reverted_at, reverted_by, archived, restored)
  values (p_run_id, v_at, auth.uid(), v_archived, v_restored);
  update public.sensus_sync_items set status = 'rejected', error = 'Sync run reverted'
  where run_id = p_run_id and status = 'pending';
  return public.preview_sensus_sync_revert(p_run_id);
end;
$$;

revoke all on function public.apply_sensus_sync_items(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.apply_sensus_sync_items(uuid[]) to authenticated, service_role;
revoke all on function public.sensus_sync_reconcile_applied() from public, anon, authenticated, service_role;
grant execute on function public.sensus_sync_reconcile_applied() to service_role;
revoke all on function public.preview_sensus_sync_revert(uuid) from public, anon, authenticated, service_role;
revoke all on function public.revert_sensus_sync_run(uuid) from public, anon, authenticated, service_role;
grant execute on function public.preview_sensus_sync_revert(uuid), public.revert_sensus_sync_run(uuid) to authenticated;
