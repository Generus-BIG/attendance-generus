-- Administrative operations run through events_apply's event lock, revision
-- check and audit trail. The projector only receives server time and a deadline.
alter table event_ops.events add column timer jsonb;
alter table event_ops.shares drop constraint shares_kind_check,
 add constraint shares_kind_check check(kind in ('board','staff','wheel','materials','lookup'));

create function event_ops.set_timer(ev event_ops.events,d jsonb) returns void
language plpgsql set search_path='' as $$
declare
 cmd text:=d->>'command';
 ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
 deadline bigint:=(ev.timer->>'endsAt')::bigint;
 seconds_left int:=(ev.timer->>'remaining')::int;
 value jsonb;
begin
 if cmd='reset' then value:=null;
 elsif cmd='pause' and deadline>ms then
   value:=jsonb_build_object('remaining',ceil((deadline-ms)/1000.0)::int);
 elsif cmd='resume' and seconds_left>0 then
   value:=jsonb_build_object('endsAt',ms+seconds_left*1000);
 elsif cmd='start' and (d->>'seconds')::int between 1 and 86400 then
   value:=jsonb_build_object('endsAt',ms+(d->>'seconds')::int*1000);
 else raise exception 'Invalid timer action or duration.';end if;
 update event_ops.events set timer=value where id=ev.id;
end$$;
revoke all on function event_ops.set_timer(event_ops.events,jsonb) from public,anon,authenticated;

create function event_ops.clear_timer() returns trigger language plpgsql set search_path='' as $$
begin
 if new.status<>'open' or not new.config @> '{"fgd":true}' then new.timer:=null;end if;
 return new;
end$$;
revoke all on function event_ops.clear_timer() from public,anon,authenticated;
create trigger clear_timer before update of status,config on event_ops.events
for each row execute function event_ops.clear_timer();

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
 elsif b.draft is not null and fp is distinct from b.fingerprint then raise exception 'Daftar hadir berubah. Sesuaikan draft terlebih dahulu';
 elsif op='pic' then
 if code is null then doc:=doc #- array['pics',who];
 else
 if not (doc->'codes' ? code) or not coalesce((people->who->>m)::boolean,false) then raise exception 'PIC tidak tersedia';end if;
 if doc->'pics' ? who and doc->'pics'->>who<>code then raise exception 'Lepaskan penugasan PIC sebelumnya';end if;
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
 update event_ops.boards set draft=doc,fingerprint=fp where event_id=ev.id and mode=m;
end$$;

-- Definer retains the existing admin JWT guard for the private schema.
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
 'unresolved',coalesce((ev.config->>'closedUnresolved')::int,(select count(*) from public.attendance a join event_ops.sources s on s.event_id=p_event and a.form_id=any(s.forms)
 where upper(a.status)='HADIR' and (a.is_pending or coalesce(a.participant_id,a.merged_with_participant_id) is null))),
 'boards',(select jsonb_object_agg(mode,to_jsonb(b)||jsonb_build_object('stale',fingerprint is distinct from md5(roster::text))) from event_ops.boards b where event_id=p_event),
 'rounds',(select coalesce(jsonb_agg(to_jsonb(r) order by created_at),'[]') from event_ops.rounds r where event_id=p_event),
 'draws',(select coalesce(jsonb_agg(to_jsonb(d) order by drawn_at desc),'[]') from event_ops.draws d where event_id=p_event),
 'shares',(select coalesce(jsonb_agg(to_jsonb(s)-'pin_hash'),'[]') from event_ops.shares s where event_id=p_event));
end$$;

-- Definer with a short-lived capability. The lookup page never gets the roster.
create or replace function public.events_screen(p_token uuid,p_pin text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s event_ops.shares; ev event_ops.events; result jsonb; f jsonb; g jsonb;
begin
 select * into s from event_ops.shares where token=p_token and expires>now();
 if not found or (s.kind in ('staff','materials') and (coalesce(p_pin,'') !~ '^[0-9]{6,10}$' or extensions.crypt(p_pin,s.pin_hash) is distinct from s.pin_hash)) then return null;end if;
 select * into ev from event_ops.events where id=s.event_id and (status='open' or (status='prep' and s.kind='materials'));
 if not found then return null;end if;
 result:=jsonb_build_object('title',ev.config->>'title','kind',s.kind);
 if s.kind='lookup' then return result;end if;
 if s.kind='materials' then
   select coalesce(draft,live) into f from event_ops.boards where event_id=ev.id and mode='fgd';
   if not ev.config @> '{"fgd":true}' or f is null then return null;end if;
   return result||jsonb_build_object('revision',ev.revision,'materials',coalesce(f->'materials','{}'),
    'codes',(select coalesce(jsonb_agg(x order by n),'[]') from jsonb_array_elements_text(f->'codes') with ordinality a(x,n) where x like 'G%'));
 end if;
 if s.kind='wheel' then
 if not ev.config @> '{"wheel":true}' then return null;end if;
 return result||jsonb_build_object('visual',ev.config->'visual','wheel',event_ops.wheel(ev));end if;
 if not (ev.config @> '{"fgd":true}' or ev.config @> '{"games":true}') then return null;end if;
 result:=result||jsonb_build_object('timer',ev.timer,'serverTime',floor(extract(epoch from statement_timestamp())*1000),'fgd',ev.config->'fgd','games',ev.config->'games');
 select live into f from event_ops.boards where event_id=ev.id and mode='fgd' and ev.config @> '{"fgd":true}';
 select live into g from event_ops.boards where event_id=ev.id and mode='games' and ev.config @> '{"games":true}';
 return result||jsonb_build_object('people',coalesce((select jsonb_agg(jsonb_build_object(
 'name',case when s.kind='staff' then value->>'name' else split_part(trim(value->>'name'),' ',1) end,
 'origin',case when s.kind='staff' then value->>'origin' end,'category',case when s.kind='staff' then value->>'category' end,
 'fgd',f->'members'->>key,'games',g->'members'->>key,'fgdPic',f->'pics'->>key,'gamesPic',g->'pics'->>key) order by value->>'name')
 from jsonb_each(event_ops.people(ev.id)) where value @> '{"here":true}' and
 (f->'members' ? key or g->'members' ? key or f->'pics' ? key or g->'pics' ? key or (s.kind='staff' and not value @> '{"staff":true}'))),'[]'));
end$$;

-- Match a full name only, using the published versions of enabled groups.
-- Never return IDs, the name, origin, staff list or any draft content.
create function public.events_lookup(p_token uuid,p_name text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ev event_ops.events; f jsonb; g jsonb; result jsonb;
begin
 select e.* into ev from event_ops.shares s join event_ops.events e on e.id=s.event_id
 where s.token=p_token and s.kind='lookup' and s.expires>now() and e.status='open';
 if not found then return null;end if;
 if coalesce(length(trim(p_name)),0) not between 1 and 200 then return '[]';end if;
 select live into f from event_ops.boards where event_id=ev.id and mode='fgd' and ev.config @> '{"fgd":true}';
 select live into g from event_ops.boards where event_id=ev.id and mode='games' and ev.config @> '{"games":true}';
 select coalesce(jsonb_agg(jsonb_build_object(
     'fgd',f->'members'->>key,'games',g->'members'->>key,
     'fgdPic',f->'pics'->>key,'gamesPic',g->'pics'->>key)),'[]') into result
 from jsonb_each(event_ops.people(ev.id))
 where value @> '{"here":true}' and
 lower(regexp_replace(trim(value->>'name'),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(p_name),'[[:space:]]+',' ','g'))
 and (f->'members' ? key or g->'members' ? key or f->'pics' ? key or g->'pics' ? key);
 return result;
end$$;
revoke all on function public.events_lookup(uuid,text) from public,anon,authenticated;
grant execute on function public.events_lookup(uuid,text) to anon,authenticated;
