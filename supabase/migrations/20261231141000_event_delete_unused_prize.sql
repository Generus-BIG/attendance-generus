-- Existing admin-only definer writes private event state after event_ops.authorize().
-- CREATE OR REPLACE preserves the existing execute grants.
create or replace function public.events_apply(p_event uuid,p_revision bigint,p_request uuid,p_action text,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare ev event_ops.events; e uuid:=p_event; prior uuid; next_status text:=p_data->>'status';
 roster jsonb; details jsonb:=p_data-'pin'; person_id uuid; stale_pic boolean:=false;
begin
 perform event_ops.authorize();
 if p_request is null or jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Permintaan tidak lengkap';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select event_id into prior from event_ops.log where request=p_request;
 if found then return prior;end if;
 if e is not null then
 select * into strict ev from event_ops.events where id=e for update;
 if p_revision is distinct from ev.revision then raise exception 'Data acara berubah. Periksa kembali sebelum menyimpan.';end if;
 if ev.status in ('archive','done') and p_action<>'status' then raise exception 'Acara ini sudah selesai';end if;
 elsif p_action is distinct from 'save' then raise exception 'Pilih acara'; end if;
 case
 when p_action='save' then
   e:=event_ops.save_config(e,p_data);
 when p_action='status' then
   if (ev.status||':'||next_status) not in ('prep:open','open:done','done:archive','done:open') then raise exception 'Perubahan status tidak diizinkan'; end if;
   if exists(select from event_ops.draws where event_id=e and status='pending') then raise exception 'Selesaikan undian terlebih dahulu';end if;
   if next_status='open' then perform event_ops.save_config(e,ev.config);end if;
   update event_ops.events set status=next_status,config=case when next_status='done' then config||jsonb_build_object('closedUnresolved',public.events_read(e)->'unresolved') when next_status='open' then config-'closedUnresolved' else config end,closed_people=case when next_status='done' then event_ops.people(e) when next_status='archive' then ev.closed_people end where id=e;
   if next_status='done' then delete from event_ops.shares where event_id=e;end if;
 when p_action in ('staff','removeStaff') then
   if p_data->'pic' is not null then
     if p_action<>'staff' or jsonb_array_length(p_data->'ids') is distinct from 1 then
       raise exception 'Select one committee member for this group.';
     end if;
     select exists(select from event_ops.boards where event_id=e and mode=p_data#>>'{pic,mode}'
       and draft is not null and fingerprint is distinct from md5(event_ops.people(e)::text)) into stale_pic;
   end if;
   for person_id in select value::uuid from jsonb_array_elements_text(p_data->'ids') loop
   if p_action='removeStaff' then delete from event_ops.staff where event_id=e and person=person_id;
   else
    if not exists(select from public.participants where id=person_id and status_active and sensus_sync_reverted_at is null)
    then raise exception 'Peserta Sensus tidak aktif';end if;
    insert into event_ops.staff values(e,person_id,coalesce(p_data->>'division',''),coalesce((p_data->>'fgd')::boolean,true),coalesce((p_data->>'games')::boolean,true))
    on conflict(event_id,person) do update set division=excluded.division,fgd=excluded.fgd,games=excluded.games;
   end if;
   end loop;
 when p_action='board' then
   perform event_ops.edit_board(ev,p_data);
   select p_data||jsonb_build_object('result',to_jsonb(b)) into details from event_ops.boards b where event_id=e and mode=p_data->>'mode';
 when p_action='deletePrize' then
   -- Event lock and revision check above serialize deletion against real spins.
   delete from event_ops.rounds r
    where r.event_id=e and r.id=(p_data->>'round')::uuid
      and not exists(select from event_ops.draws a where a.round_id=r.id)
    returning jsonb_build_object('round',r.id,'title',r.settings->>'title') into details;
   if not found then raise exception 'Prize unavailable or already drawn. Refresh the prize list.';end if;
 when p_action in ('round','spin','confirm','reroll','exclude','retry') then
   details:=event_ops.prize(ev,p_action,p_data,p_request);
 when p_action in ('share','revoke') then
   perform event_ops.sharing(ev,p_action,p_data);
 else raise exception 'Tindakan tidak tersedia';
 end case;
 if p_event is not null and (p_action in ('save','staff','removeStaff') or (p_action='status' and next_status='open')) then
    roster:=event_ops.people(e);
    perform event_ops.sync_boards(e,roster);
    if p_action='staff' and p_data->'pic' is not null then
      -- Promote only the selected person. Never shuffle or accept unrelated changes.
      update event_ops.boards set
        draft=draft #- array['members',p_data#>>'{ids,0}'],
        fingerprint=case when stale_pic then fingerprint else md5(roster::text) end
      where event_id=e and mode=p_data#>>'{pic,mode}' and draft is not null;
      perform event_ops.edit_board(ev,(p_data->'pic')||jsonb_build_object('op','pic','person',p_data#>>'{ids,0}'));
    end if;
 end if;
 update event_ops.events set revision=revision+case when p_event is null then 0 else 1 end,updated_at=clock_timestamp() where id=e returning revision into ev.revision;
 insert into event_ops.log(event_id,revision,actor,action,request,data) values(e,ev.revision,auth.uid(),p_action,p_request,details);
 return e;
end$$;
