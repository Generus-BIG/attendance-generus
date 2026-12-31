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
   -- Keep existing codes first. Fill gaps only on expansion, so removing
   -- G02 cannot silently rename G03 or detach its materials on reshuffle.
   select codes || coalesce(jsonb_agg(candidate order by num),'[]') into codes
   from (
     select i as num,p||lpad(i::text,greatest(2,length(i::text)),'0') as candidate
     from generate_series(1,greatest(n,coalesce((select max(substr(x,2)::int)
       from jsonb_array_elements_text(doc->'codes') x where left(x,1)=p),0))) i
     order by (doc->'codes' ? (p||lpad(i::text,greatest(2,length(i::text)),'0'))) desc,i
     limit n
   ) chosen;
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
 elsif op in ('deleteGroup','deleteAndDistribute') then
   if m<>'fgd' or code is null or not (doc->'codes' ? code) then
     raise exception 'Choose an existing FGD group.';
   end if;
   p:=left(code,1);
   codes:=(doc->'codes')-code;
   select count(*) into n from jsonb_array_elements_text(codes) x where left(x,1)=p;
   doc:=jsonb_set((doc-'undo') #- array['materials',code],array['rules',p],to_jsonb(n))
     || jsonb_build_object('codes',codes,
       'members',(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each_text(doc->'members') where value<>code),
       'pics',(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each_text(doc->'pics') where value<>code));
   if op='deleteAndDistribute' then
     if n=0 then raise exception 'No other group in this pool.';end if;
     -- Move only eligible members from the removed group. Never backfill
     -- unrelated arrivals or replace existing assignments during deletion.
     for who in
       select key from jsonb_each_text(coalesce(b.draft,b.live)->'members')
       where value=code and event_ops.pool(m,people->key)=p order by random()
     loop
       select x into dest from jsonb_array_elements_text(codes) x
       left join jsonb_each_text(doc->'members') a on a.value=x
       where left(x,1)=p group by x
       order by count(a.key),
         count(*) filter(where doc->'rules' @> '{"gender":true}' and people->a.key->>'gender'=people->who->>'gender'),
         count(*) filter(where doc->'rules' @> '{"category":true}' and people->a.key->>'category'=people->who->>'category'),
         count(*) filter(where doc->'rules' @> '{"origin":true}' and people->a.key->>'origin'=people->who->>'origin'),
         random() limit 1;
       doc:=jsonb_set(doc,array['members',who],to_jsonb(dest));
     end loop;
   end if;
   if b.draft is not null then fp:=b.fingerprint;end if;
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
 if doc->'codes'='[]' then raise exception 'Create a group before publishing.';end if;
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
