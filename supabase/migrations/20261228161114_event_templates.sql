-- Copy configuration only. Private relations have no grants for browser roles,
-- so this transactional operation runs as definer after the same admin check.
create function public.events_duplicate(
  p_source uuid, p_request uuid, p_config jsonb,
  p_prizes boolean, p_staff boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  defaults jsonb;
begin
  perform event_ops.authorize();
  if p_request is null then raise exception 'Permintaan tidak lengkap'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
  select event_id into target from event_ops.log where request=p_request;
  if found then return target; end if;
  perform id from event_ops.events where id=p_source for share;
  if not found then raise exception 'Acara asal tidak ditemukan'; end if;
  select jsonb_object_agg(mode,coalesce(draft,live)->'rules')
    into defaults from event_ops.boards where event_id=p_source;
  target:=event_ops.save_config(null,p_config||jsonb_build_object('defaults',defaults));
  if p_prizes then
    insert into event_ops.rounds(event_id,settings)
    select target,settings-'exclude'||'{"exclude":[]}'::jsonb
    from event_ops.rounds where event_id=p_source order by created_at;
  end if;
  if p_staff then
    insert into event_ops.staff(event_id,person,division,fgd,games)
    select target,s.person,s.division,s.fgd,s.games from event_ops.staff s
    join public.participants p on p.id=s.person
    where s.event_id=p_source and p.status_active and p.sensus_sync_reverted_at is null;
  end if;
  insert into event_ops.log(event_id,revision,actor,action,request,data)
    values(target,1,auth.uid(),'duplicate',p_request,jsonb_build_object('source',p_source,'prizes',p_prizes,'staff',p_staff));
  return target;
end$$;
revoke all on function public.events_duplicate(uuid,uuid,jsonb,boolean,boolean) from public,anon,authenticated;
grant execute on function public.events_duplicate(uuid,uuid,jsonb,boolean,boolean) to authenticated;

-- Publishing and configuration writes already hold the event row lock.
create function event_ops.check_duties() returns trigger language plpgsql set search_path='' as $$
declare e uuid;
begin
  if tg_table_name='boards' then e:=new.event_id; else e:=new.id; end if;
  if exists(select from event_ops.events where id=e and config @> '{"simultaneous":true,"fgd":true,"games":true}') and
    exists(select from event_ops.boards b cross join lateral jsonb_object_keys(b.live->'pics') who
           where b.event_id=e group by who having count(*)>1) then
    raise exception 'FGD dan Games bersamaan. Ganti PIC yang bertugas di kedua kegiatan.';
  end if;
  return null;
end$$;
revoke all on function event_ops.check_duties() from public,anon,authenticated;
create trigger event_pic_schedule after update of config on event_ops.events
  for each row execute function event_ops.check_duties();
create trigger event_pic_publication after update of live on event_ops.boards
  for each row execute function event_ops.check_duties();
