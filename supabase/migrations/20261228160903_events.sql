-- Events are private. The only browser entry points are the guarded RPCs below.
create extension if not exists pgcrypto with schema extensions;
create schema event_ops;
revoke all on schema event_ops from public, anon, authenticated;
create table event_ops.events (
 id uuid primary key default gen_random_uuid(),
 config jsonb not null,
 status text not null default 'prep' check(status in ('prep','open','done','archive')),
 revision bigint not null default 1,
 closed_people jsonb,
 updated_at timestamptz not null default now()
);
create table event_ops.sources (
 event_id uuid references event_ops.events primary key,
 forms uuid[] not null
);
create index event_form_links on event_ops.sources using gin(forms);
create table event_ops.staff (
 event_id uuid references event_ops.events,
 person uuid not null, division text not null default '',
 fgd boolean not null default true, games boolean not null default true,
 primary key(event_id,person)
);
-- Each document holds one version. Member and PIC maps use participant UUID keys,
-- so there is at most one assignment per person and mode.
create table event_ops.boards (
 event_id uuid references event_ops.events,
 mode text check(mode in ('fgd','games')),
 draft jsonb, live jsonb, fingerprint text,
 late text not null default 'auto' check(late in ('auto','manual','locked')),
 primary key(event_id,mode)
);
create table event_ops.rounds (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references event_ops.events,
 settings jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
create index rounds_event on event_ops.rounds(event_id);
create table event_ops.draws (
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references event_ops.events,
 round_id uuid not null references event_ops.rounds,
 slot integer not null,
 person uuid not null,
 label text not null, name text not null, origin text, category text, staff boolean,
 status text not null default 'pending' check(status in ('pending','confirmed','rejected')),
 reason text, previous uuid references event_ops.draws,
 operator_id uuid not null, drawn_at timestamptz not null default clock_timestamp(),
 resolved_by uuid, resolved_at timestamptz, request uuid not null
);
create unique index event_slot on event_ops.draws(round_id,slot) where status <> 'rejected';
create unique index event_winner on event_ops.draws(round_id,person);
create index draws_event on event_ops.draws(event_id,status);
create index draws_previous on event_ops.draws(previous);
create index staff_person on event_ops.staff(person);
create table event_ops.exclusions(event_id uuid references event_ops.events,person uuid,primary key(event_id,person));
create table event_ops.log(
 event_id uuid references event_ops.events,revision bigint, actor uuid, action text not null,
 request uuid unique, data jsonb, created_at timestamptz not null default clock_timestamp(),
 primary key(event_id,revision)
);
create table event_ops.shares(
 event_id uuid references event_ops.events, kind text check(kind in ('board','wheel','staff')),
 token uuid not null unique default gen_random_uuid(), pin_hash text, expires timestamptz not null,
 primary key(event_id,kind)
);
do $$ declare t text; begin
 for t in select tablename from pg_tables where schemaname='event_ops' loop
   execute format('alter table event_ops.%I enable row level security',t);
 end loop;
end $$;
revoke all on all tables in schema event_ops from public,anon,authenticated;

create function event_ops.authorize() returns void language plpgsql stable set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') not in ('admin','super_admin')
 then raise exception 'Akses Events ditolak' using errcode='42501'; end if;
end$$;

create function event_ops.people(e uuid) returns jsonb language sql stable set search_path='' as $$
 with present as (
  select distinct coalesce(a.participant_id,a.merged_with_participant_id) as person
  from public.attendance a join event_ops.sources s on s.event_id=e and a.form_id=any(s.forms)
  where upper(a.status)='HADIR' and not coalesce(a.is_pending,false)
 ), roster as (
  select person from present union select person from event_ops.staff where event_id=e
 )
 select coalesce(jsonb_object_agg(p.id,jsonb_build_object(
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

-- Definer reads the non-exposed schema after explicit application role authorization.
create function public.events_read(p_event uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ev event_ops.events; roster jsonb;
begin
 perform event_ops.authorize();
 if p_event is null then
 return (select coalesce(jsonb_agg(to_jsonb(e)-'closed_people' order by updated_at desc),'[]') from event_ops.events e);
 end if;
 select * into strict ev from event_ops.events where id=p_event;
 roster:=coalesce(ev.closed_people,event_ops.people(p_event));
 return (to_jsonb(ev)-'closed_people') || jsonb_build_object('people',roster,
 'wheel',event_ops.wheel(ev),
 'eligible',(select coalesce(jsonb_object_agg(r.id,(select jsonb_object_agg(person_id,excluded) from event_ops.candidates(ev,r,roster))),'{}') from event_ops.rounds r where r.event_id=p_event),
 'unresolved',coalesce((ev.config->>'closedUnresolved')::int,(select count(*) from public.attendance a join event_ops.sources s on s.event_id=p_event and a.form_id=any(s.forms)
 where upper(a.status)='HADIR' and (a.is_pending or coalesce(a.participant_id,a.merged_with_participant_id) is null))),
 'boards',(select jsonb_object_agg(mode,to_jsonb(b)||jsonb_build_object('stale',fingerprint is distinct from md5(roster::text))) from event_ops.boards b where event_id=p_event),
 'rounds',(select coalesce(jsonb_agg(to_jsonb(r) order by created_at),'[]') from event_ops.rounds r where event_id=p_event),
 'draws',(select coalesce(jsonb_agg(to_jsonb(d) order by drawn_at desc),'[]') from event_ops.draws d where event_id=p_event),
 'shares',(select coalesce(jsonb_agg(to_jsonb(s)-'pin_hash'),'[]') from event_ops.shares s where event_id=p_event));
end$$;
revoke all on function public.events_read(uuid) from public,anon,authenticated;
grant execute on function public.events_read(uuid) to authenticated;

-- Definer only inspects private links. The delete RPC is invoker and keeps existing RLS.
create function event_ops.guard_form() returns trigger language plpgsql security definer set search_path='' as $$
declare title text;
begin
 select e.config->>'title' into title from event_ops.sources s join event_ops.events e on e.id=s.event_id
 where s.forms @> array[old.id] and e.status in ('prep','open') limit 1;
 if found then raise exception 'Formulir masih digunakan untuk acara %',title; end if;
 return old;
end$$;
create trigger protect_event_source before delete on public.attendance_forms for each row execute function event_ops.guard_form();

create function public.delete_attendance_form(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') not in ('admin','super_admin')
 then raise exception 'Akses ditolak' using errcode='42501'; end if;
 perform 1 from public.attendance_forms where id=p_id for update;
 delete from public.attendance where form_id=p_id;
 delete from public.attendance_forms where id=p_id;
 if not found then raise exception 'Formulir tidak dapat dihapus'; end if;
end$$;
revoke all on function public.delete_attendance_form(uuid) from public,anon,authenticated;
grant execute on function public.delete_attendance_form(uuid) to authenticated;

create function event_ops.save_config(e uuid,c jsonb) returns uuid language plpgsql set search_path='' as $$
declare ids uuid[]; prior jsonb; src uuid;
begin
 if nullif(trim(c->>'title'),'') is null or (c->>'start')::timestamp is null or (c->>'end')::timestamp is null
 or (c->>'end')::timestamp <= (c->>'start')::timestamp or coalesce(c->>'policy','') not in ('event','session','repeat')
 or not (c @> '{"games":true}' or c @> '{"fgd":true}' or c @> '{"wheel":true}')
 then raise exception 'Periksa nama, waktu, fitur, dan kebijakan acara'; end if;
 select array_agg(distinct i::uuid) into ids from jsonb_array_elements_text(c->'forms') i;
 -- Fail fast instead of waiting on a concurrent attendance write that needs this event lock.
 foreach src in array ids loop
 if not pg_try_advisory_xact_lock(hashtextextended(src::text,1)) then raise exception 'Absensi sedang diperbarui. Coba simpan kembali.';end if;
 end loop;
 perform id from public.attendance_forms where id=any(ids) order by id for key share nowait;
 if ids is null or (select count(*) from public.attendance_forms where id=any(ids))<>cardinality(ids)
 then raise exception 'Pilih formulir sumber yang tersedia';end if;
 c:=c-'closedUnresolved';
 if e is null then
 insert into event_ops.events(config) values(c) returning id into e;
 insert into event_ops.boards(event_id,mode) values(e,'fgd'),(e,'games');
 else
 select config into prior from event_ops.events where id=e;
 if prior->>'policy'<>c->>'policy' and exists(select from event_ops.draws where event_id=e) then raise exception 'Kebijakan sudah dikunci';end if;
 if exists(select from event_ops.draws where event_id=e and status='pending') then raise exception 'Selesaikan undian terlebih dahulu';end if;
 update event_ops.events set config=c where id=e;
 delete from event_ops.shares where event_id=e and
 ((kind='wheel' and not c @> '{"wheel":true}') or (kind<>'wheel' and not (c @> '{"fgd":true}' or c @> '{"games":true}')));
 end if;
 insert into event_ops.sources values(e,ids) on conflict(event_id) do update set forms=excluded.forms;
 return e;
end$$;

-- Every mutation locks one event. A request UUID survives a lost response.
-- Definer is required because the state, attempt log and sources have no browser grants.
create function public.events_apply(p_event uuid,p_revision bigint,p_request uuid,p_action text,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare ev event_ops.events; e uuid:=p_event; prior uuid; next_status text:=p_data->>'status';
 roster jsonb; details jsonb:=p_data-'pin'; person_id uuid;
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
   if p_data->'pic' is not null and (p_action<>'staff' or jsonb_array_length(p_data->'ids')<>1 or exists(select from event_ops.boards where event_id=e and mode=p_data#>>'{pic,mode}' and draft is not null and fingerprint is distinct from md5(event_ops.people(e)::text))) then raise exception 'Sesuaikan draft sebelum menambah PIC';end if;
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
      update event_ops.boards set draft=event_ops.place(mode,draft,roster,false), fingerprint=md5(roster::text) where event_id=e and mode=p_data#>>'{pic,mode}' and draft is not null;
      perform event_ops.edit_board(ev,(p_data->'pic')||jsonb_build_object('op','pic','person',p_data#>>'{ids,0}'));
    end if;
 end if;
 update event_ops.events set revision=revision+case when p_event is null then 0 else 1 end,updated_at=clock_timestamp() where id=e returning revision into ev.revision;
 insert into event_ops.log(event_id,revision,actor,action,request,data) values(e,ev.revision,auth.uid(),p_action,p_request,details);
 return e;
end$$;
revoke all on function public.events_apply(uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.events_apply(uuid,bigint,uuid,text,jsonb) to authenticated;

create function event_ops.pool(m text,p jsonb) returns text language sql immutable set search_path='' as $$
 select case when p @> '{"here":true,"staff":false}' then
 case when m='games' then 'G' when p->>'category' in ('APR','AR') then 'A' when p->>'category' in ('GPN A','GPN B') then 'B' end end
$$;

-- Keep valid assignments. Fill smallest groups first. A shuffled order within
-- gender strata keeps proportions even without encoding a 50/50 quota.
create function event_ops.place(m text,b jsonb,people jsonb,fill boolean,only_pool text default null)
returns jsonb language plpgsql set search_path='' as $$
declare members jsonb:='{}'; pics jsonb:='{}'; rules jsonb:=b->'rules'; r record; target text;
begin
 if b is null then return null;end if;
 select coalesce(jsonb_object_agg(key,value),'{}') into members from jsonb_each_text(b->'members')
 where b->'codes' ? value and event_ops.pool(m,people->key)=left(value,1);
 select coalesce(jsonb_object_agg(key,value),'{}') into pics from jsonb_each_text(b->'pics')
 where b->'codes' ? value and people->key @> '{"staff":true}' and (people->key->>m)::boolean;
 if fill then
 for r in select key as id,value as p,event_ops.pool(m,value) as pool from jsonb_each(people)
 where not members ? key and event_ops.pool(m,value) is not null and (only_pool is null or only_pool=event_ops.pool(m,value))
 order by case when rules @> '{"gender":true}' then value->>'gender' end, random() loop
   select code into target from jsonb_array_elements_text(b->'codes') code
   left join jsonb_each_text(members) a on a.value=code
   where left(code,1)=r.pool group by code
   order by count(a.key),
   count(*) filter(where rules @> '{"gender":true}' and people->a.key->>'gender'=r.p->>'gender'),
   count(*) filter(where rules @> '{"category":true}' and people->a.key->>'category'=r.p->>'category'),
   count(*) filter(where rules @> '{"origin":true}' and people->a.key->>'origin'=r.p->>'origin'),random() limit 1;
   if target is not null then members:=members||jsonb_build_object(r.id,target); end if;
 end loop;
 end if;
 return b||jsonb_build_object('members',members,'pics',pics);
end$$;

create function event_ops.sync_boards(e uuid,people jsonb) returns void language plpgsql set search_path='' as $$
declare b event_ops.boards; latest jsonb;
begin
 for b in select * from event_ops.boards where event_id=e and live is not null loop
 latest:=event_ops.place(b.mode,b.live,people,b.late='auto');
 latest:=jsonb_set(latest,'{pics}',(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each_text(latest->'pics') where people->key @> '{"here":true}'));
 if latest<>b.live then update event_ops.boards set live=latest where event_id=e and mode=b.mode;end if;
 end loop;
end$$;

create function event_ops.edit_board(ev event_ops.events,d jsonb) returns void language plpgsql set search_path='' as $$
declare m text:=d->>'mode'; op text:=d->>'op'; b event_ops.boards; people jsonb:=event_ops.people(ev.id);
 doc jsonb; rules jsonb:=d->'rules'; codes jsonb:='[]'; p text; n int; available int; code text:=d->>'code';
 who text:=d->>'person'; other text:=d->>'other'; dest text; fp text:=md5(people::text); scope text:=d->>'pool';
begin
 select * into strict b from event_ops.boards where event_id=ev.id and mode=m;
 if not (ev.config->m='true'::jsonb) or ev.config->m is null then raise exception 'Fitur tidak aktif';end if;
 if op='late' then
 update event_ops.boards set late=d->>'late' where event_id=ev.id and mode=m;
 perform event_ops.sync_boards(ev.id,people);return;
 end if;
 if b.late='locked' then raise exception 'Buka kunci sebelum mengubah pembagian';end if;
 doc:=coalesce(b.draft,b.live,'{"members":{},"pics":{},"codes":[]}');
 if op in ('generate','plan') then
 if scope is not null and (m<>'fgd' or scope not in ('A','B') or doc->'rules' is null) then raise exception 'Pilih kumpulan FGD yang valid';end if;
 foreach p in array (case when m='fgd' then array['A','B'] else array['G'] end) loop
   if scope is not null and scope<>p then
     rules:=jsonb_set(rules,array[p],doc->'rules'->p);
     codes:=codes||(select coalesce(jsonb_agg(x),'[]') from jsonb_array_elements_text(doc->'codes') x where left(x,1)=p);
     continue;
   end if;
   n:=(rules->>p)::int;
   select count(*) into available from jsonb_each(people) where event_ops.pool(m,value)=p;
   if op='generate' and available=0 then n:=0;
   elsif n is null or n<1 or n>999 or (op='generate' and n>available) then raise exception 'Jumlah kelompok % tidak valid (% peserta)',p,available; end if;
   rules:=jsonb_set(rules,array[p],to_jsonb(n));
   codes:=codes||(select coalesce(jsonb_agg(p||lpad(i::text,greatest(2,length(i::text)),'0') order by i),'[]') from generate_series(1,n)i);
 end loop;
 if codes='[]' or rules is null then raise exception 'Belum ada peserta yang memenuhi syarat';end if;
 if exists(select from jsonb_each_text(doc->'pics') where not codes ? value) then raise exception 'Lepaskan PIC kelompok yang akan dihapus terlebih dahulu';end if;
 doc:=doc||jsonb_build_object('rules',rules,'codes',codes,'members',
 (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each_text(doc->'members') where left(value,1)<>scope));
 doc:=event_ops.place(m,doc,people,op='generate',scope);
 elsif doc->'rules' is null then raise exception 'Buat pembagian terlebih dahulu';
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
 elsif op='move' then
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
 exists(select from jsonb_each(people) pe where event_ops.pool(m,pe.value) is not null and not doc->'members' ? pe.key and exists(select from jsonb_array_elements_text(doc->'codes') x where left(x,1)=event_ops.pool(m,pe.value))) then raise exception 'Lengkapi pembagian peserta terlebih dahulu';end if;
 update event_ops.boards set live=doc,draft=null,fingerprint=null where event_id=ev.id and mode=m;return;
 else raise exception 'Tindakan kelompok tidak valid';end if;
 update event_ops.boards set draft=doc,fingerprint=fp where event_id=ev.id and mode=m;
end$$;

-- Absensi writers must never receive access to the event schema. This trigger
-- updates only events linked to the changed form or affected person.
create function event_ops.attendance_changed() returns trigger language plpgsql security definer set search_path='' as $$
declare changed_forms uuid[]; src uuid; ev record; r jsonb;
begin
 if tg_table_name='attendance' then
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
 r:=event_ops.people(ev.id);
 perform event_ops.sync_boards(ev.id,r);
 update event_ops.events set revision=revision+1,updated_at=clock_timestamp() where id=ev.id;
 insert into event_ops.log(event_id,revision,actor,action,data) values(ev.id,ev.revision+1,auth.uid(),tg_table_name||'.'||tg_op,jsonb_build_object('id',coalesce(new.id,old.id)));
 end loop;
 return null;
end$$;
create trigger events_attendance after insert or update of status,form_id,participant_id,merged_with_participant_id,is_pending or delete on public.attendance for each row execute function event_ops.attendance_changed();
create trigger events_participant after update of category_id,gender,group_id,sensus_sync_reverted_at or delete on public.participants for each row execute function event_ops.attendance_changed();

create function event_ops.candidates(ev event_ops.events,r event_ops.rounds,people jsonb,checking uuid default null)
returns table(person_id uuid,excluded text) language sql stable set search_path='' as $$
 select key::uuid,case
 when not (value->>'here')::boolean then 'Belum hadir'
 when (value->>'blocked')::boolean or r.settings->'exclude' ? key then 'Dikecualikan'
 when (value->>'staff')::boolean and r.settings @> '{"staff":false}' then 'Panitia'
 when not (value->>'staff')::boolean and r.settings @> '{"regular":false}' then 'Peserta'
 when coalesce(r.settings->>'gender','')<>'' and value->>'gender' is distinct from r.settings->>'gender' then 'Gender'
 when jsonb_array_length(r.settings->'categories')>0 and not coalesce(r.settings->'categories' ? (value->>'category'),false) then 'Kategori'
 when exists(select from event_ops.draws a where a.round_id=r.id and a.person=key::uuid and a.id is distinct from checking) then 'Sudah terpilih untuk hadiah ini'
 when exists(select from event_ops.draws a join event_ops.rounds q on a.round_id=q.id where a.event_id=ev.id and a.person=key::uuid and a.status='confirmed' and (ev.config->>'policy'='event' or (ev.config->>'policy'='session' and r.settings->>'session'=q.settings->>'session'))) then 'Sudah menang'
 end from jsonb_each(people)
$$;

create function event_ops.prize(ev event_ops.events,op text,d jsonb,req uuid) returns jsonb language plpgsql set search_path='' as $$
declare e uuid:=ev.id; r event_ops.rounds; a event_ops.draws; people jsonb:=event_ops.people(e); candidates uuid[];
 k int; n int; who uuid; p jsonb; blocked text; display_label text; labels jsonb:='{}'; i int; ticket int:=0;
begin
 if not ev.config @> '{"wheel":true}' then raise exception 'Doorprize tidak aktif'; end if;
 if op='round' then
 if nullif(trim(d->>'session'),'') is null or nullif(trim(d->>'title'),'') is null or coalesce((d->>'count')::int,0) not between 1 and 100
 or d @> '{"regular":false,"staff":false}' then raise exception 'Periksa sesi, hadiah dan jumlah pemenang';end if;
 insert into event_ops.rounds(event_id,settings) values(e,d||jsonb_build_object('session',trim(d->>'session')));
 return d;
 end if;
 if ev.status<>'open' then raise exception 'Mulai acara terlebih dahulu';end if;
 if op='exclude' then
 if d @> '{"block":true}' then insert into event_ops.exclusions values(e,(d->>'id')::uuid) on conflict do nothing;
 else delete from event_ops.exclusions where event_id=e and person=(d->>'id')::uuid;end if;
 return d;
 end if;
 if op in ('confirm','reroll') then select * into strict a from event_ops.draws where event_id=e and id=(d->>'id')::uuid and status='pending';end if;
 select * into strict r from event_ops.rounds where event_id=e and id=coalesce(a.round_id,(d->>'round')::uuid);
 if op='confirm' then
 select excluded into blocked from event_ops.candidates(ev,r,people,a.id) where person_id=a.person;
 if not found or blocked is not null then raise exception 'Pemenang tidak memenuhi syarat. Tinjau atau undi ulang';end if;
 update event_ops.draws set status='confirmed',resolved_at=clock_timestamp(),resolved_by=auth.uid() where id=a.id;
 return d;
 elsif op='reroll' then
 if nullif(trim(d->>'reason'),'') is null then raise exception 'Isi alasan undi ulang';end if;
 update event_ops.draws set status='rejected',reason=d->>'reason',resolved_at=clock_timestamp(),resolved_by=auth.uid() where id=a.id;
 if d @> '{"block":true}' then insert into event_ops.exclusions values(e,a.person) on conflict do nothing; end if;
 elsif exists(select from event_ops.draws where event_id=e and status='pending') then raise exception 'Selesaikan undian sebelumnya';end if;

 -- Each candidate gets one independent random UUID sort key. Never accept a client winner.
 select array_agg(person_id order by gen_random_uuid()) into candidates from event_ops.candidates(ev,r,people) where excluded is null;
 n:=coalesce(cardinality(candidates),0);
 if op='reroll' and n=0 then return d||'{"empty":true}'::jsonb;end if;
 if n=0 then raise exception 'Tidak ada kandidat tersisa';end if;
 if op='spin' and exists(select from event_ops.draws where round_id=r.id) then raise exception 'Hadiah sudah diundi';end if;
 for i in 1..n loop
 if ev.config#>>'{visual,numbers}'='true' then
   loop
   ticket:=ticket+1;
   display_label:=lpad(ticket::text,greatest(3,length(ticket::text)),'0');
   exit when not exists(select from event_ops.draws old where old.round_id=r.id and old.label=display_label);
   end loop;
 else display_label:=people->(candidates[i]::text)->>'name';end if;
 labels:=labels||jsonb_build_object(candidates[i],display_label);
 end loop;
 k:=0;
 for i in select slot_no from generate_series(1,(r.settings->>'count')::int) slot_no
 where (op<>'reroll' or slot_no=a.slot) and not exists(select from event_ops.draws where round_id=r.id and slot=slot_no and status<>'rejected') loop
 k:=k+1;
 if k>n then raise exception 'Jumlah kandidat tidak mencukupi';end if;
 select u.pid into who from unnest(candidates) u(pid) where not exists(select from event_ops.draws x where x.round_id=r.id and x.person=u.pid) order by gen_random_uuid() limit 1;
 p:=people->(who::text);display_label:=labels->>(who::text);
 insert into event_ops.draws(event_id,round_id,slot,person,label,name,origin,category,staff,previous,operator_id,request)
 values(e,r.id,i,who,display_label,p->>'name',p->>'origin',p->>'category',(p->>'staff')::boolean,
 (select id from event_ops.draws where round_id=r.id and slot=i order by drawn_at desc limit 1),auth.uid(),req);
 end loop;
 if k=0 then raise exception 'Hadiah sudah selesai';end if;
 return d||jsonb_build_object('round',r.id,'candidates',candidates,'labels',labels);
end$$;

create function event_ops.sharing(ev event_ops.events,op text,d jsonb) returns void language plpgsql set search_path='' as $$
declare k text:=d->>'kind'; hours int:=(d->>'hours')::int;
begin
 delete from event_ops.shares where event_id=ev.id and kind=k;
 if op='revoke' then return;end if;
 if ev.status<>'open' or coalesce(hours,0) not between 1 and 72 then raise exception 'Pilih durasi berbagi selama acara berlangsung';end if;
 if (k='wheel' and not ev.config @> '{"wheel":true}') or (k<>'wheel' and not (ev.config @> '{"fgd":true}' or ev.config @> '{"games":true}')) then raise exception 'Fitur tidak aktif';end if;
 if k='staff' and coalesce(d->>'pin','') !~ '^[0-9]{6,10}$' then raise exception 'PIN perlu 6–10 angka';end if;
 insert into event_ops.shares(event_id,kind,expires,pin_hash)
 values(ev.id,k,now()+make_interval(hours=>hours),case when k='staff' then extensions.crypt(d->>'pin',extensions.gen_salt('bf',9)) end);
end$$;
create function event_ops.wheel(ev event_ops.events) returns jsonb language sql stable set search_path='' as $$
 with last_result as (
 select * from event_ops.draws where event_id=ev.id order by drawn_at desc limit 1
 )
 select jsonb_build_object('title',r.settings->>'title','session',r.settings->>'session','at',a.drawn_at,
 'now',statement_timestamp(),'labels',(select jsonb_agg(v) from (select value v from jsonb_each_text(l.data->'labels') order by key limit 24) sample),
 'results',(select jsonb_agg(jsonb_build_object('label',d.label,'name',case when ev.config#>>'{visual,numbers}'='true' then d.label else d.name end,'origin',case when ev.config#>>'{visual,numbers}' is distinct from 'true' and coalesce((ev.config#>>'{visual,origin}')::boolean,true) then d.origin end,
 'category',case when ev.config#>>'{visual,numbers}' is distinct from 'true' and ev.config#>>'{visual,category}'='true' then d.category end,'status',d.status,'latest',a.request=d.request) order by d.slot)
 from event_ops.draws d where d.round_id=a.round_id and d.status<>'rejected'))
 from last_result a join event_ops.rounds r on r.id=a.round_id join event_ops.log l on l.request=a.request
$$;

-- Definer exposes only this short-lived, token-selected presentation, never raw records.
create function public.events_screen(p_token uuid,p_pin text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s event_ops.shares; ev event_ops.events; result jsonb; f jsonb; g jsonb;
begin
 select * into s from event_ops.shares where token=p_token and expires>now();
 if not found or (s.kind='staff' and (p_pin is null or extensions.crypt(p_pin,s.pin_hash) is distinct from s.pin_hash)) then return null;end if;
 select * into ev from event_ops.events where id=s.event_id and status='open';
 if not found then return null;end if;
 result:=jsonb_build_object('title',ev.config->>'title','kind',s.kind);
 if s.kind='wheel' then
 if not ev.config @> '{"wheel":true}' then return null;end if;
 return result||jsonb_build_object('visual',ev.config->'visual','wheel',event_ops.wheel(ev));end if;
 if not (ev.config @> '{"fgd":true}' or ev.config @> '{"games":true}') then return null;end if;
 result:=result||jsonb_build_object('fgd',ev.config->'fgd','games',ev.config->'games');
 select live into f from event_ops.boards where event_id=ev.id and mode='fgd' and ev.config @> '{"fgd":true}';
 select live into g from event_ops.boards where event_id=ev.id and mode='games' and ev.config @> '{"games":true}';
 return result||jsonb_build_object('people',coalesce((select jsonb_agg(jsonb_build_object(
 'name',case when s.kind='staff' then value->>'name' else split_part(trim(value->>'name'),' ',1) end,
 'origin',case when s.kind='staff' then value->>'origin' end,'category',case when s.kind='staff' then value->>'category' end,
 'fgd',f->'members'->>key,'games',g->'members'->>key,'fgdPic',f->'pics'->>key,'gamesPic',g->'pics'->>key) order by value->>'name')
 from jsonb_each(event_ops.people(ev.id)) where value @> '{"here":true}' and
 (f->'members' ? key or g->'members' ? key or f->'pics' ? key or g->'pics' ? key or (s.kind='staff' and not value @> '{"staff":true}'))),'[]'));
end$$;
revoke all on function public.events_screen(uuid,text) from public,anon,authenticated;
grant execute on function public.events_screen(uuid,text) to anon,authenticated;
revoke all on all functions in schema event_ops from public,anon,authenticated;

-- Calendar may be installed later. Keep the existing calendar RLS in force.
create function public.events_calendar() returns table(id uuid,title text,starts_on date) language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->'app_metadata'->>'role','') not in ('admin','super_admin') then raise exception 'Akses ditolak' using errcode='42501';end if;
 if to_regclass('public.generus_activities') is not null then
 return query execute 'select id,title,starts_on from public.generus_activities order by starts_on desc';
 end if;
end$$;
revoke all on function public.events_calendar() from public,anon,authenticated;
grant execute on function public.events_calendar() to authenticated;
