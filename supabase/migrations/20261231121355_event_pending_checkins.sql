-- Internal roster only. Keep existing RPC authorization, grants and closed snapshots.
create or replace function event_ops.people(e uuid) returns jsonb language sql stable set search_path='' as $$
 with arrivals as materialized (
  select a.id,coalesce(a.participant_id,a.merged_with_participant_id) as person,
         a.is_pending,a.temp_name,a.temp_category,a.temp_group,a.temp_gender
  from public.attendance a join event_ops.sources s on s.event_id=e and a.form_id=any(s.forms)
  where upper(a.status)='HADIR'
 ), provisional as (
  -- A submission can own multiple attendance records. Never match by name.
  select distinct on (q.id) q.id,coalesce(nullif(trim(a.temp_name),''),q.name) as name,
    coalesce(a.temp_category,q.suggested_category) as category,
    coalesce(a.temp_gender,q.suggested_gender) as gender,
    coalesce(a.temp_group,q.suggested_group) as origin
  from arrivals a join public.pending_participants q on q.attendance_ref_ids @> array[a.id]
  where a.person is null and q.status='pending'
    and not exists (select from arrivals linked where linked.id=any(q.attendance_ref_ids) and linked.person is not null)
  order by q.id,a.id
 ), present as (
  select distinct person from arrivals where person is not null and not coalesce(is_pending,false)
 ), roster as (
  select person from present union select person from event_ops.staff where event_id=e
 )
 select coalesce((select jsonb_object_agg(t.id,jsonb_build_object(
   'id',t.id,'name',t.name,'gender',t.gender,'origin',t.origin,
   'category',case t.category when 'A' then 'GPN A' when 'B' then 'GPN B' when 'Anak Remaja' then 'AR' else t.category end,
   'here',true,'staff',false,'provisional',true,'division','','fgd',false,'games',false,
   'blocked',x.person is not null))
   from provisional t left join event_ops.exclusions x on x.event_id=e and x.person=t.id),'{}')
 || coalesce(jsonb_object_agg(p.id,jsonb_build_object(
 'id',p.id,'name',p.name,'gender',p.gender,'origin',g.value,
 'category',case c.value when 'A' then 'GPN A' when 'B' then 'GPN B' when 'Anak Remaja' then 'AR' else c.value end,
 'here',h.person is not null,'staff',s.person is not null,'division',s.division,'fgd',s.fgd,'games',s.games,
 'blocked',x.person is not null)), '{}')
 from roster r join public.participants p on p.id=r.person
 left join public.lookup_values g on g.id=p.group_id left join public.lookup_values c on c.id=p.category_id
 left join present h on h.person=p.id
 left join event_ops.staff s on s.person=p.id and s.event_id=e
 left join event_ops.exclusions x on x.person=p.id and x.event_id=e
 where p.sensus_sync_reverted_at is null
$$;

create or replace function public.events_read(p_event uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ev event_ops.events; roster jsonb;
begin
 perform event_ops.authorize();
 if p_event is null then
 return (select coalesce(jsonb_agg(to_jsonb(e)-'closed_people' order by updated_at desc),'[]') from event_ops.events e);
 end if;
 select * into strict ev from event_ops.events where id=p_event;
 roster:=coalesce(ev.closed_people,event_ops.people(p_event));
 return (to_jsonb(ev)-'closed_people') || jsonb_build_object('serverTime',floor(extract(epoch from statement_timestamp())*1000),'people',roster,
 'wheel',event_ops.wheel(ev),
 'eligible',(select coalesce(jsonb_object_agg(r.id,(select jsonb_object_agg(person_id,excluded) from event_ops.candidates(ev,r,roster))),'{}') from event_ops.rounds r where r.event_id=p_event),
 -- Only active events have a live form total. Never mix live counts into closed snapshots.
 'attendanceEntries',case when ev.closed_people is null then (
   select count(*) from public.attendance a join event_ops.sources s on s.event_id=p_event and a.form_id=any(s.forms)
   where upper(a.status)='HADIR') end,
 'unresolved',coalesce((ev.config->>'closedUnresolved')::int,(select count(*) from public.attendance a join event_ops.sources s on s.event_id=p_event and a.form_id=any(s.forms)
 where upper(a.status)='HADIR' and (a.is_pending or coalesce(a.participant_id,a.merged_with_participant_id) is null))),
 'boards',(select jsonb_object_agg(mode,to_jsonb(b)||jsonb_build_object('stale',fingerprint is distinct from md5(roster::text))) from event_ops.boards b where event_id=p_event),
 'rounds',(select coalesce(jsonb_agg(to_jsonb(r) order by created_at),'[]') from event_ops.rounds r where event_id=p_event),
 'draws',(select coalesce(jsonb_agg(to_jsonb(d) order by drawn_at desc),'[]') from event_ops.draws d where event_id=p_event),
 'shares',(select coalesce(jsonb_agg(to_jsonb(s)-'pin_hash'),'[]') from event_ops.shares s where event_id=p_event));
end$$;

create function event_ops.rekey_member(doc jsonb, prior text, target text)
returns jsonb language sql immutable strict set search_path='' as $$
 select case when doc->'members' ? prior then
  jsonb_set(doc,'{members}',((doc->'members')-prior) ||
   jsonb_build_object(target,coalesce(doc->'members'->target,doc->'members'->prior)))
 else doc end
$$;
revoke all on function event_ops.rekey_member(jsonb,text,text) from public,anon,authenticated;

-- Existing definer is needed to sync private boards from public form writes.
create or replace function event_ops.attendance_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare changed_forms uuid[]; src uuid; prior uuid; target uuid; ev record; r jsonb;
begin
 if tg_table_name='pending_participants' then
 changed_forms:=array(select distinct form_id from public.attendance
   where id=any(coalesce(old.attendance_ref_ids,'{}') || coalesce(new.attendance_ref_ids,'{}')));
 elsif tg_table_name='attendance' then
 if tg_op='UPDATE' and coalesce(old.participant_id,old.merged_with_participant_id) is null then
   target:=coalesce(new.participant_id,new.merged_with_participant_id);
   if target is not null then
     select id into prior from public.pending_participants
     where attendance_ref_ids @> array[new.id] and status='pending' order by id limit 1;
   end if;
 end if;
 changed_forms:=array_remove(array[old.form_id,new.form_id],null);
 foreach src in array changed_forms loop
 perform pg_advisory_xact_lock_shared(hashtextextended(src::text,1));
 end loop;
 else
 if not exists(select from event_ops.events where status in ('prep','open')) then return null;end if;
 select array_agg(distinct a.form_id) into changed_forms from event_ops.sources src join public.attendance a on a.form_id=any(src.forms) where coalesce(a.participant_id,a.merged_with_participant_id)=old.id;
 end if;
 for ev in select e.id,e.revision from event_ops.events e join event_ops.sources s on s.event_id=e.id
 where e.status in ('prep','open') and (s.forms && changed_forms or (tg_table_name='participants' and exists(select from event_ops.staff st where st.event_id=e.id and st.person=old.id)))
 order by e.id for update of e loop
 -- Approval links attendance before marking its registration approved.
 -- Transfer group seats and prize restrictions under the existing event lock.
 if prior is not null and prior<>target then
   update event_ops.boards set
     live=event_ops.rekey_member(live,prior::text,target::text),
     draft=event_ops.rekey_member(draft,prior::text,target::text)
   where event_id=ev.id;
   insert into event_ops.exclusions select ev.id,target from event_ops.exclusions
    where event_id=ev.id and person=prior on conflict do nothing;
   delete from event_ops.exclusions where event_id=ev.id and person=prior;
   update event_ops.rounds set settings=jsonb_set(settings,'{exclude}',((settings->'exclude')-prior::text)||jsonb_build_array(target))
    where event_id=ev.id and settings->'exclude' ? prior::text;
   -- Keep both historical draws if a merge resolves two winners of one round.
   update event_ops.draws d set person=target where d.event_id=ev.id and d.person=prior
    and not exists(select from event_ops.draws other where other.round_id=d.round_id and other.person=target);
 end if;
 r:=event_ops.people(ev.id);
 perform event_ops.sync_boards(ev.id,r);
 update event_ops.events set revision=revision+1,updated_at=clock_timestamp() where id=ev.id;
 insert into event_ops.log(event_id,revision,actor,action,data) values(ev.id,ev.revision+1,auth.uid(),tg_table_name||'.'||tg_op,jsonb_build_object('id',coalesce(new.id,old.id)));
 end loop;
 return null;
end$$;

-- Registration follows attendance insertion. Rejections also need live reconciliation.
create trigger events_registration after insert or update of status,attendance_ref_ids,suggested_category,suggested_gender,suggested_group,name or delete
on public.pending_participants for each row execute function event_ops.attendance_changed();
