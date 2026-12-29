-- FGD uses A / G. Games keep their own independent code namespace.
-- Upgrade just the code fields, preserving order, identity keys and PIC assignments.
create function event_ops.upgrade_fgd(doc jsonb) returns jsonb
language sql immutable strict set search_path='' as $$
 select doc || jsonb_build_object(
  'rules',case when doc->'rules' ? 'B' then ((doc->'rules')-'B')||jsonb_build_object('G',doc#>'{rules,B}') else doc->'rules' end,
  'codes',(select coalesce(jsonb_agg(regexp_replace(x,'^B','G') order by n),'[]')
           from jsonb_array_elements_text(doc->'codes') with ordinality a(x,n)),
  'members',(select coalesce(jsonb_object_agg(key,regexp_replace(value,'^B','G')),'{}') from jsonb_each_text(doc->'members')),
  'pics',(select coalesce(jsonb_object_agg(key,regexp_replace(value,'^B','G')),'{}') from jsonb_each_text(doc->'pics')))
$$;
-- Serialize the one-time conversion with writes from an older tab.
update event_ops.events e set revision=revision+1,
 config=case when config#>'{defaults,fgd}' ? 'B'
   then jsonb_set(config #- '{defaults,fgd,B}','{defaults,fgd,G}',config#>'{defaults,fgd,B}') else config end
 where config#>'{defaults,fgd}' ? 'B' or exists(
   select from event_ops.boards where event_id=e.id and mode='fgd' and (draft is not null or live is not null));
update event_ops.boards set draft=event_ops.upgrade_fgd(draft),live=event_ops.upgrade_fgd(live)
 where mode='fgd' and (draft is not null or live is not null);
drop function event_ops.upgrade_fgd(jsonb);

create or replace function event_ops.pool(m text,p jsonb) returns text language sql immutable set search_path='' as $$
 select case when p @> '{"here":true,"staff":false}' then
 case when m='games' then 'G' when p->>'category' in ('APR','AR') then 'A' when p->>'category' in ('GPN A','GPN B') then 'G' end end
$$;

create or replace function event_ops.edit_board(ev event_ops.events,d jsonb) returns void language plpgsql set search_path='' as $$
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

create or replace function event_ops.prize(ev event_ops.events,op text,d jsonb,req uuid) returns jsonb language plpgsql set search_path='' as $$
declare e uuid:=ev.id; r event_ops.rounds; a event_ops.draws; people jsonb:=event_ops.people(e); candidates uuid[];
 k int; n int; who uuid; p jsonb; blocked text; display_label text; labels jsonb:='{}'; i int; ticket int:=0;
begin
 if not ev.config @> '{"wheel":true}' then raise exception 'Doorprize tidak aktif'; end if;
 if op='round' then
 -- Preserve historical sessions, including their original eligibility policy.
 d:=jsonb_build_object('session','Acara')||d;
 if nullif(trim(d->>'session'),'') is null or nullif(trim(d->>'title'),'') is null or coalesce((d->>'count')::int,0) not between 1 and 100
 or d @> '{"regular":false,"staff":false}' then raise exception 'Periksa hadiah dan jumlah pemenang';end if;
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

-- A revocable PIN for the writing team grants no access to attendance or prizes.
alter table event_ops.shares drop constraint shares_kind_check,
 add constraint shares_kind_check check (kind in ('board','wheel','staff','materials')),
 add constraint material_pin_required check (kind<>'materials' or pin_hash is not null);

create or replace function event_ops.save_config(e uuid,c jsonb) returns uuid language plpgsql set search_path='' as $$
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
 ((kind='materials' and not c @> '{"fgd":true}') or (kind='wheel' and not c @> '{"wheel":true}') or (kind<>'wheel' and not (c @> '{"fgd":true}' or c @> '{"games":true}')));
 end if;
 insert into event_ops.sources values(e,ids) on conflict(event_id) do update set forms=excluded.forms;
 return e;
end$$;

create or replace function event_ops.sharing(ev event_ops.events,op text,d jsonb) returns void language plpgsql set search_path='' as $$
declare k text:=d->>'kind'; hours int:=(d->>'hours')::int;
begin
 delete from event_ops.shares where event_id=ev.id and kind=k;
 if op='revoke' then return;end if;
 if k='materials' and (not ev.config @> '{"fgd":true}' or not exists(
   select from event_ops.boards b cross join lateral jsonb_array_elements_text(coalesce(b.draft,b.live)->'codes') x
   where b.event_id=ev.id and b.mode='fgd' and x like 'G%'))
 then raise exception 'Siapkan kelompok GPN terlebih dahulu';end if;
 if (ev.status<>'open' and k<>'materials') or coalesce(hours,0) not between 1 and 72 then raise exception 'Pilih durasi berbagi selama acara berlangsung';end if;
 if (k='wheel' and not ev.config @> '{"wheel":true}') or (k<>'wheel' and not (ev.config @> '{"fgd":true}' or ev.config @> '{"games":true}')) then raise exception 'Fitur tidak aktif';end if;
 if k in ('staff','materials') and coalesce(d->>'pin','') !~ '^[0-9]{6,10}$' then raise exception 'PIN perlu 6–10 angka';end if;
 insert into event_ops.shares(event_id,kind,expires,pin_hash)
 values(ev.id,k,now()+make_interval(hours=>hours),case when k in ('staff','materials') then extensions.crypt(d->>'pin',extensions.gen_salt('bf',9)) end);
end$$;

create or replace function public.events_screen(p_token uuid,p_pin text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s event_ops.shares; ev event_ops.events; result jsonb; f jsonb; g jsonb;
begin
 select * into s from event_ops.shares where token=p_token and expires>now();
 if not found or (s.kind in ('staff','materials') and (coalesce(p_pin,'') !~ '^[0-9]{6,10}$' or extensions.crypt(p_pin,s.pin_hash) is distinct from s.pin_hash)) then return null;end if;
 select * into ev from event_ops.events where id=s.event_id and (status='open' or (status='prep' and s.kind='materials'));
 if not found then return null;end if;
 result:=jsonb_build_object('title',ev.config->>'title','kind',s.kind);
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

-- Definer required for the private boards. Never accept caller-selected actions
-- or event IDs. Check the capability again after taking the event lock.
create function public.events_save_material(p_token uuid,p_pin text,p_revision bigint,p_code text,p_case text,p_questions text)
returns void language plpgsql security definer set search_path='' as $$
declare ev event_ops.events; s event_ops.shares;
begin
 select * into s from event_ops.shares where token=p_token and kind='materials' and expires>clock_timestamp();
 if not found or coalesce(p_pin,'') !~ '^[0-9]{6,10}$' or extensions.crypt(p_pin,s.pin_hash) is distinct from s.pin_hash
 then raise exception 'Akses materi ditolak' using errcode='42501';end if;
 select * into ev from event_ops.events where id=s.event_id and status in ('prep','open') for update;
 if not found or not exists(select from event_ops.shares where token=p_token and event_id=ev.id
     and kind='materials' and expires>clock_timestamp() and pin_hash=s.pin_hash)
 then raise exception 'Akses materi ditolak' using errcode='42501';end if;
 if ev.revision is distinct from p_revision then raise exception 'Data berubah. Periksa kembali materi.';end if;
 perform event_ops.edit_board(ev,jsonb_build_object('mode','fgd','op','material','code',p_code,
   'caseStudy',p_case,'questions',p_questions));
 update event_ops.events set revision=revision+1,updated_at=clock_timestamp() where id=ev.id;
 insert into event_ops.log(event_id,revision,actor,action,request,data)
 values(ev.id,ev.revision+1,auth.uid(),'material',gen_random_uuid(),jsonb_build_object('code',p_code));
end$$;
revoke all on function public.events_save_material(uuid,text,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.events_save_material(uuid,text,bigint,text,text,text) to anon,authenticated;
