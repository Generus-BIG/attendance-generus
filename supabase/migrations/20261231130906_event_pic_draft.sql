-- Keep the event lock, revision check and published group constraints.
create or replace function event_ops.edit_board(ev event_ops.events,d jsonb) returns void language plpgsql set search_path='' as $$
declare m text:=d->>'mode'; op text:=d->>'op'; b event_ops.boards; people jsonb:=event_ops.people(ev.id);
 doc jsonb; rules jsonb:=d->'rules'; codes jsonb:='[]'; p text; n int; available int; code text:=d->>'code';
 who text:=d->>'person'; other text:=d->>'other'; dest text; fp text:=md5(people::text); scope text:=d->>'pool';
begin
 select * into strict b from event_ops.boards where event_id=ev.id and mode=m;
 if not (ev.config->m='true'::jsonb) or ev.config->m is null then raise exception 'Fitur tidak aktif';end if;
 if op='timer' then
   if m<>'fgd' or ev.status<>'open' then raise exception 'Start the event before using the FGD timer.';end if;
   perform event_ops.set_timer(ev,d);
   return;
 end if;
 if op='late' then
 update event_ops.boards set late=d->>'late' where event_id=ev.id and mode=m;
 perform event_ops.sync_boards(ev.id,people);return;
 end if;
 if b.late='locked' then raise exception 'Buka kunci sebelum mengubah pembagian';end if;
 doc:=coalesce(b.draft,b.live,'{"members":{},"pics":{},"codes":[]}');
 if op in ('generate','plan','refresh','publish') then doc:=doc-'undo';end if;
 if op in ('generate','plan') then
 if scope is not null and (m<>'fgd' or scope not in ('A','G') or (doc->'rules' is null and not (op='plan' and scope='G'))) then raise exception 'Pilih kumpulan FGD yang valid';end if;
 foreach p in array (case when m='fgd' then array['A','G'] else array['G'] end) loop
   if scope is not null and scope<>p then
     rules:=jsonb_set(rules,array[p],coalesce(doc->'rules'->p,rules->p,'0'));
     codes:=codes||(select coalesce(jsonb_agg(x),'[]') from jsonb_array_elements_text(doc->'codes') x where left(x,1)=p);
     continue;
   end if;
   n:=(rules->>p)::int;
   select count(*) into available from jsonb_each(people) where event_ops.pool(m,value)=p;
   if op='generate' and available=0 then
     -- A planned GPN may still be waiting for its first check-in.
     select count(*) into n from jsonb_array_elements_text(doc->'codes') x
      where m='fgd' and p='G' and left(x,1)=p;
   elsif n is null or n<1 or n>999 or (op='generate' and n>available) then raise exception 'Jumlah kelompok % tidak valid (% peserta)',p,available; end if;
   rules:=jsonb_set(rules,array[p],to_jsonb(n));
   codes:=codes||(select coalesce(jsonb_agg(p||lpad(i::text,greatest(2,length(i::text)),'0') order by i),'[]') from generate_series(1,n)i);
 end loop;
 if codes='[]' or rules is null then raise exception 'Belum ada peserta yang memenuhi syarat';end if;
 if exists(select from jsonb_object_keys(doc->'materials') x where not codes ? x)
 then raise exception 'Kosongkan materi GPN pada kelompok yang akan dihapus terlebih dahulu';end if;
 if op='plan' and exists(select from jsonb_each_text(doc->'members') where not codes ? value)
 then raise exception 'Pindahkan anggota sebelum mengurangi kelompok';end if;
 if exists(select from jsonb_each_text(doc->'pics') where not codes ? value) then raise exception 'Lepaskan PIC kelompok yang akan dihapus terlebih dahulu';end if;
 doc:=doc||jsonb_build_object('rules',rules,'codes',codes,'members',
 (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each_text(doc->'members') where op='plan' or left(value,1)<>scope));
 doc:=event_ops.place(m,doc,people,op='generate',scope);
 elsif doc->'rules' is null then raise exception 'Buat pembagian terlebih dahulu';
 elsif op='material' then
 if m<>'fgd' or code is null or code !~ '^G[0-9]+$' or not doc->'codes' ? code then
   raise exception 'Materi hanya tersedia untuk kelompok GPN';end if;
 if length(d->>'caseStudy')>5000 or length(d->>'questions')>5000 then
   raise exception 'Maksimal 5.000 karakter per kolom';end if;
 doc:=jsonb_set(doc,'{materials}',coalesce(doc->'materials','{}'));
 if concat(trim(d->>'caseStudy'),trim(d->>'questions'))='' then
   doc:=doc #- array['materials',code];
 else
   doc:=jsonb_set(doc,array['materials',code],jsonb_build_object(
      'caseStudy',coalesce(d->>'caseStudy',''),'questions',coalesce(d->>'questions','')));
 end if;
 -- An edit to the discussion notes must not clear an attendance conflict.
 if b.draft is not null then fp:=b.fingerprint;end if;
 elsif op='refresh' then
 -- A check-in may already have received a live marker while this draft was open.
 doc:=jsonb_set(doc,'{members}',coalesce(b.live->'members','{}')||(doc->'members'));
 doc:=event_ops.place(m,doc,people,true);
 elsif b.draft is not null and fp is distinct from b.fingerprint and coalesce(op,'') not in ('pic','autoPics')
 then raise exception 'Daftar hadir berubah. Sesuaikan draft terlebih dahulu';
 elsif op='pic' then
 if code is null then doc:=doc #- array['pics',who];
 else
 if not (doc->'codes' ? code) or not coalesce((people->who->>m)::boolean,false) then raise exception 'PIC tidak tersedia';end if;
 if doc->'pics' ? who and doc->'pics'->>who<>code
    and (d->>'from') is distinct from (doc->'pics'->>who) then raise exception 'Lepaskan penugasan PIC sebelumnya';end if;
 doc:=jsonb_set(doc,array['pics',who],to_jsonb(code));
 end if;
 elsif op='autoPics' then
 for dest in select x from jsonb_array_elements_text(doc->'codes') x where not exists(select from jsonb_each_text(doc->'pics') where value=x) loop
 select key into who from jsonb_each(people) where (value->>m)::boolean and not doc->'pics' ? key
 order by (value->>'here')::boolean desc,random() limit 1;
 exit when who is null;
 doc:=jsonb_set(doc,array['pics',who],to_jsonb(dest));
 end loop;
 elsif op='undo' then
   if b.draft is null or not doc ? 'undo' then raise exception 'No move to undo.';end if;
   doc:=jsonb_set(doc,'{members}',doc#>'{undo,members}')-'undo';
   if event_ops.place(m,doc,people,false)<>doc then raise exception 'Attendance changed. Refresh the draft.';end if;
 elsif op='move' then
 doc:=jsonb_set(doc,'{undo}',jsonb_build_object('person',who,'members',doc->'members'));
 if code is null or not doc->'codes' ? code or event_ops.pool(m,people->who) is distinct from left(code,1) then raise exception 'Kelompok tujuan tidak sesuai'; end if;
 if other is not null then
 if doc->'members'->>other is distinct from code or not doc->'members' ? who then raise exception 'Pasangan tukar tidak valid';end if;
 doc:=jsonb_set(doc,array['members',other],doc->'members'->who);
 end if;
 doc:=jsonb_set(doc,array['members',who],to_jsonb(code));
 elsif op='publish' then
 if ev.status<>'open' or b.draft is null then raise exception 'Mulai acara dan buat draft terlebih dahulu';end if;
 if event_ops.place(m,doc,people,false)<>doc or exists(select from jsonb_each_text(doc->'pics') where not people->key @> '{"here":true}') then raise exception 'Ganti PIC yang belum hadir atau sesuaikan peserta';end if;
 if doc->'rules' @> '{"required":true}' and exists(select from jsonb_array_elements_text(doc->'codes') x where not exists(select from jsonb_each_text(doc->'pics') where value=x)) then raise exception 'Lengkapi PIC setiap kelompok';end if;
 if exists(select from jsonb_array_elements_text(doc->'codes') x where not exists(select from jsonb_each_text(doc->'members') where value=x)) or
 exists(select from jsonb_each(people) pe where event_ops.pool(m,pe.value) is not null and not doc->'members' ? pe.key) then raise exception 'Lengkapi pembagian peserta terlebih dahulu';end if;
 update event_ops.boards set live=doc,draft=null,fingerprint=null where event_id=ev.id and mode=m;return;
 else raise exception 'Tindakan kelompok tidak valid';end if;
 -- A PIC edit does not reconcile changed attendance. Keep the publish gate.
 if op in ('pic','autoPics') and b.draft is not null then fp:=b.fingerprint;end if;
 update event_ops.boards set draft=doc,fingerprint=fp where event_id=ev.id and mode=m;
end$$;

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
