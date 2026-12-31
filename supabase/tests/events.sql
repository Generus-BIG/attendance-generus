-- Disposable database only. Synthetic people, no external connections.
begin;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","app_metadata":{"role":"member"}}';
set local role authenticated;
do $$ begin
 begin
  perform public.events_read();
  raise exception 'member allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"}}';
insert into public.lookup_values(id,type,value) values
 ('00000000-1111-4000-8000-000000000001','CATEGORY','APR'),
 ('00000000-1111-4000-8000-000000000002','CATEGORY','GPN B'),
 ('00000000-1111-4000-8000-000000000003','GROUP','Uji') on conflict(type,value) do nothing;
insert into public.attendance_forms(id,title,slug,date,is_active) values ('00000000-1111-4000-8000-000000000004', 'Uji malam','events-test-fixture',current_date,true);
insert into public.participants(id,name,gender,group_id,category_id,status_active)
 select md5(i::text)::uuid, 'Uji '||i,case when i%3=0 then 'P' else 'L' end,'00000000-1111-4000-8000-000000000003',
 (select id from public.lookup_values where type='CATEGORY' and value=case when i<=61 then 'APR' else 'GPN B' end),true
 from generate_series(1,123) i;
insert into public.attendance(form_id,participant_id,status,is_pending)
 select '00000000-1111-4000-8000-000000000004',md5(i::text)::uuid,'HADIR',false from generate_series(1,120)i;
insert into public.generus_activities(id,title,starts_on) values(gen_random_uuid(),'Kalender uji',current_date);
set local role authenticated;
do $$ declare e uuid; v jsonb; begin
 assert exists(select from public.events_calendar() where title='Kalender uji');
 e:=public.events_apply(null,0,gen_random_uuid(),'save','{"title":"Uji","start":"2026-12-31T19:00","end":"2027-01-01T06:00","forms":["00000000-1111-4000-8000-000000000004"],"fgd":true,"games":true,"wheel":true,"policy":"event","visual":{"numbers":true}}');
 perform set_config('test.event',e::text,true);
 v:=public.events_read(e);
 assert (select count(*) from jsonb_object_keys(v->'people'))=120;
 begin
 perform public.delete_attendance_form('00000000-1111-4000-8000-000000000004');
 raise exception 'deleted source';
 exception when raise_exception then assert sqlerrm like '%Uji%';end;
 assert (select count(*) from jsonb_object_keys(public.events_read(e)->'people'))=120;
end$$;
reset role;
create function pg_temp.act(a text,d jsonb) returns void language plpgsql as $$
declare e uuid:=current_setting('test.event')::uuid;
begin perform public.events_apply(e,(public.events_read(e)->>'revision')::bigint,gen_random_uuid(),a,d);end$$;
-- Delete from either pool without renumbering, orphaning PICs or editing live groups.
savepoint delete_group;
do $$
declare e uuid:=current_setting('test.event')::uuid;
 who uuid:=md5('1')::uuid; v jsonb; published jsonb;
begin
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(who)));
 perform pg_temp.act('status','{"status":"open"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"generate","rules":{"A":2,"G":3}}');
 perform pg_temp.act('board','{"mode":"fgd","op":"material","code":"G02","caseStudy":"Remove","questions":"Why?"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"material","code":"G03","caseStudy":"Keep","questions":"How?"}');
 perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',who,'code','G02'));
 perform pg_temp.act('board','{"mode":"fgd","op":"publish"}');
 published:=public.events_read(e)#>'{boards,fgd,live}';
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteGroup","code":"G02"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteGroup","code":"A01"}');
 v:=public.events_read(e)#>'{boards,fgd,draft}';
 assert v->'codes'='["A02","G01","G03"]' and v->'rules' @> '{"A":1,"G":2}';
 assert not (v->'materials' ? 'G02') and v#>>'{materials,G03,caseStudy}'='Keep';
 assert v->'pics'='{}' and not exists(select from jsonb_each_text(v->'members') where value in ('G02','A01'));
 assert public.events_read(e)#>'{boards,fgd,live}'=published;
 assert public.events_read(e)#>>array['people',who::text,'staff']='true';
 perform pg_temp.act('board','{"mode":"fgd","op":"refresh"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"generate","rules":{"A":1,"G":2}}');
 assert public.events_read(e)#>'{boards,fgd,draft,codes}'=v->'codes';
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteGroup","code":"A02"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"plan","pool":"A","rules":{"A":1,"G":2}}');
 assert public.events_read(e)#>'{boards,fgd,draft,codes}'='["A01","G01","G03"]';
end$$;
rollback to delete_group;
-- Only the deleted group moves. Previously unassigned people stay unassigned.
do $$
declare e uuid:=current_setting('test.event')::uuid; before_doc jsonb; after_doc jsonb;
begin
 perform pg_temp.act('board','{"mode":"fgd","op":"generate","rules":{"A":3,"G":3}}');
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteGroup","code":"A01"}');
 before_doc:=public.events_read(e)#>'{boards,fgd,draft,members}';
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteAndDistribute","code":"G02"}');
 after_doc:=public.events_read(e)#>'{boards,fgd,draft,members}';
 assert (select count(*) from jsonb_each(before_doc))=(select count(*) from jsonb_each(after_doc));
 assert not exists(select from jsonb_each_text(before_doc) where
   after_doc->>key is null or (value='G02' and after_doc->>key not in ('G01','G03'))
   or (value<>'G02' and after_doc->>key<>value));
 assert (select abs(count(*) filter(where value='G01')-count(*) filter(where value='G03')) from jsonb_each_text(after_doc))<=1;
 perform pg_temp.act('board','{"mode":"fgd","op":"deleteAndDistribute","code":"A02"}');
 assert (select count(*) from jsonb_each_text(public.events_read(e)#>'{boards,fgd,draft,members}') where value='A03')=
   (select count(*) from jsonb_each_text(before_doc) where value like 'A%');
 begin
   perform pg_temp.act('board','{"mode":"fgd","op":"deleteAndDistribute","code":"A03"}');
   raise exception 'last group accepted';
 exception when raise_exception then assert sqlerrm like 'No other group%';end;
end$$;
rollback to delete_group;
-- A new check-in must not block PIC edits or implicitly accept a stale roster.
savepoint pic_setup;
do $$
declare e uuid:=current_setting('test.event')::uuid;
 a uuid:=md5('1')::uuid; g uuid:=md5('2')::uuid; v jsonb;
begin
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(a)));
 perform pg_temp.act('board','{"mode":"fgd","op":"plan","rules":{"A":1,"G":1}}');
 insert into public.attendance(form_id,participant_id,status,is_pending)
 values('00000000-1111-4000-8000-000000000004',md5('121')::uuid,'HADIR',false);
 assert public.events_read(e)#>>'{boards,fgd,stale}'='true';
 perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',a,'code','A01'));
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(g),'pic','{"mode":"fgd","code":"G01"}'::jsonb));
 v:=public.events_read(e)#>'{boards,fgd}';
 assert v#>>array['draft','pics',a::text]='A01';
 assert v#>>array['draft','pics',g::text]='G01';
 assert v#>'{draft,members}'='{}' and v->>'stale'='true';
 begin
   perform pg_temp.act('board','{"mode":"fgd","op":"publish"}');
   raise exception 'published stale draft';
 exception when raise_exception then assert sqlerrm like 'Daftar hadir berubah%'; end;
 begin
   perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',a,'code','G01','from','A02'));
   raise exception 'moved without matching source';
 exception when raise_exception then assert sqlerrm like 'Lepaskan penugasan%'; end;
 perform pg_temp.act('board','{"mode":"fgd","op":"late","late":"locked"}');
 begin
   perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',a));
   raise exception 'edited a locked board';
 exception when raise_exception then assert sqlerrm like 'Buka kunci%'; end;
 perform pg_temp.act('board','{"mode":"fgd","op":"late","late":"auto"}');
 perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',a,'code','G01','from','A01'));
 assert public.events_read(e)#>>array['boards','fgd','draft','pics',a::text]='G01';
 perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','pic','person',a));
 perform pg_temp.act('board','{"mode":"fgd","op":"autoPics"}');
 v:=public.events_read(e)#>'{boards,fgd}';
 assert v#>>array['draft','pics',a::text]='A01' and v->>'stale'='true';
 perform pg_temp.act('board','{"mode":"fgd","op":"refresh"}');
 assert public.events_read(e)#>>'{boards,fgd,stale}'='false';
end$$;
rollback to pic_setup;
do $$declare e uuid:=current_setting('test.event')::uuid; t uuid; v jsonb; rev bigint; claims text:=current_setting('request.jwt.claims');begin
 perform pg_temp.act('board','{"mode":"fgd","op":"plan","pool":"G","rules":{"A":6,"G":5}}');
 v:=public.events_read(e)#>'{boards,fgd,draft}';
 assert v->'codes'='["G01","G02","G03","G04","G05"]' and v->'members'='{}';
 perform pg_temp.act('share','{"kind":"materials","hours":2,"pin":"654321"}');
 t:=(public.events_read(e)#>>'{shares,0,token}')::uuid;
 perform set_config('request.jwt.claims','{}',true);
 set local role anon;
 assert not has_schema_privilege('anon','event_ops','USAGE');
 assert not has_function_privilege('anon','public.events_read(uuid)','EXECUTE');
 assert public.events_screen(t,null) is null;
 assert public.events_screen(t,'000000') is null;
 v:=public.events_screen(t,'654321');
 assert v->>'kind'='materials' and not v ? 'people' and not v ? 'members';
 rev:=(v->>'revision')::bigint;
 begin perform public.events_save_material(t,'123456',rev,'G01','x','y');raise exception 'bad PIN';exception when insufficient_privilege then null;end;
 begin perform public.events_save_material(gen_random_uuid(),'654321',rev,'G01','x','y');raise exception 'bad token';exception when insufficient_privilege then null;end;
 begin perform public.events_save_material(t,'654321',rev,'G09','x','y');raise exception 'missing group';exception when raise_exception then assert sqlerrm like '%GPN%';end;
 perform public.events_save_material(t,'654321',rev,'G01','Kasus','Mengapa?');
 begin perform public.events_save_material(t,'654321',rev,'G01','lama','');raise exception 'stale';exception when raise_exception then assert sqlerrm like '%berubah%';end;
 reset role;
 perform set_config('request.jwt.claims',claims,true);
 perform pg_temp.act('revoke','{"kind":"materials"}');
 assert public.events_screen(t,'654321') is null;
 begin perform public.events_save_material(t,'654321',rev,'G01','x','y');raise exception 'revoked';exception when insufficient_privilege then null;end;
end$$;
do $$declare e uuid:=current_setting('test.event')::uuid; b jsonb;begin
 perform pg_temp.act('staff',jsonb_build_object('ids',(select jsonb_agg(md5(i::text)::uuid) from generate_series(111,120)i)));
 perform pg_temp.act('status','{"status":"open"}');
 perform pg_temp.act('board','{"mode":"games","op":"generate","rules":{"G":8,"gender":true,"category":true}}');
 perform pg_temp.act('board','{"mode":"games","op":"publish"}');
 b:=public.events_read(e)#>'{boards,games,live,members}';
 assert (select array_agg(n order by n) from (select count(*) n from jsonb_each_text(b) group by value)t)=array[13,13,14,14,14,14,14,14]::bigint[];
 perform pg_temp.act('board','{"mode":"fgd","op":"generate","rules":{"A":6,"G":5,"gender":true,"required":true}}');
 perform pg_temp.act('board','{"mode":"fgd","op":"autoPics"}');
 begin perform pg_temp.act('board','{"mode":"fgd","op":"publish"}');raise exception 'published';
 exception when raise_exception then assert sqlerrm like '%PIC%';end;
 b:=public.events_read(e)#>'{boards,fgd,draft,members}';
 assert (select max(n)-min(n) from (select count(*) filter(where p.gender='P') n from jsonb_each_text(b) a join public.participants p on p.id=a.key::uuid where a.value like 'A%' group by a.value)t)<=1;
 assert (select array_agg(n order by n) from (select count(*) n from jsonb_each_text(b) where value like 'G%' group by value)t)=array[9,10,10,10,10]::bigint[];
 assert (select array_agg(n order by n) from (select count(*) n from jsonb_each_text(b) where value like 'A%' group by value)t)=array[10,10,10,10,10,11]::bigint[];
 assert public.events_read(e)#>>'{boards,fgd,draft,materials,G01,caseStudy}'='Kasus';
 begin perform pg_temp.act('board','{"mode":"fgd","op":"material","code":"A01","caseStudy":"x"}');raise exception 'non-GPN';exception when raise_exception then assert sqlerrm like '%GPN%';end;
 begin perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','move','person',md5('62')::uuid,'code','A01'));raise exception 'wrong pool';exception when raise_exception then assert sqlerrm like '%tujuan%';end;
 perform pg_temp.act('board',jsonb_build_object('mode','fgd','op','move','person',md5('62')::uuid,'code','G02'));
 assert public.events_read(e)#>>array['boards','fgd','draft','members',md5('62')::uuid::text]='G02';
 perform pg_temp.act('board','{"mode":"fgd","op":"undo"}');
 assert public.events_read(e)#>'{boards,fgd,draft,members}'=b;
 begin perform pg_temp.act('board','{"mode":"fgd","op":"undo"}');raise exception 'second undo';exception when raise_exception then assert sqlerrm like '%undo%';end;
end$$;
do $$declare e uuid:=current_setting('test.event')::uuid; prev jsonb; b jsonb; begin
 prev:=public.events_read(e)#>'{boards,games,live,members}';
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(md5('121')::uuid)));
 insert into public.attendance(form_id,participant_id,status,is_pending)
 select '00000000-1111-4000-8000-000000000004',md5(i::text)::uuid,'HADIR',false from generate_series(121,122)i;
 perform pg_temp.act('board','{"mode":"fgd","op":"refresh"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"autoPics"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"publish"}');
 b:=public.events_read(e)#>'{boards,games,live,members}';
 assert b ? (md5('122')::uuid::text) and b @> prev and not b ? (md5('121')::uuid::text);
 perform pg_temp.act('board','{"mode":"games","op":"late","late":"locked"}');
 insert into public.attendance(form_id,participant_id,status,is_pending) values('00000000-1111-4000-8000-000000000004',md5('123')::uuid,'HADIR',false);
 assert b=public.events_read(e)#>'{boards,games,live,members}';
 update public.attendance set status='IZIN' where participant_id=md5('122')::uuid;
 assert prev=public.events_read(e)#>'{boards,games,live,members}';
end$$;
do $$declare e uuid:=current_setting('test.event')::uuid; t uuid; v jsonb; begin
 perform pg_temp.act('board','{"mode":"fgd","op":"timer","command":"start","seconds":600}');
 perform pg_temp.act('share','{"kind":"board","hours":1}');
 select token into t from event_ops.shares where event_id=e and kind='board';
 assert public.events_screen(t,null)#>>'{timer,endsAt}'=public.events_read(e)#>>'{timer,endsAt}';
 assert public.events_lookup(t,'Uji 1') is null;
 perform pg_temp.act('board','{"mode":"fgd","op":"timer","command":"pause"}');
 assert (public.events_screen(t,null)#>>'{timer,remaining}')::int between 590 and 600;
 perform pg_temp.act('board','{"mode":"fgd","op":"timer","command":"resume"}');
 assert public.events_screen(t,null)#>>'{timer,endsAt}' is not null;
 perform pg_temp.act('board','{"mode":"fgd","op":"timer","command":"reset"}');
 assert public.events_screen(t,null)->'timer'='null'::jsonb;
 perform pg_temp.act('revoke','{"kind":"board"}');
 perform pg_temp.act('share','{"kind":"lookup","hours":1}');
 select token into t from event_ops.shares where event_id=e and kind='lookup';
 set local role anon;
 assert not public.events_screen(t,null) ? 'people';
 assert public.events_lookup(t,'Uji')='[]'::jsonb;
 v:=public.events_lookup(t,'  uJi   1 ');
 assert v#>>'{0,fgd}' like 'A%' and v#>>'{0,games}' like 'G%' and not (v->0 ?| array['id','name','members','materials']);
 reset role;
 perform pg_temp.act('revoke','{"kind":"lookup"}');
 assert public.events_lookup(t,'Uji 1') is null;
end$$;
do $$declare e uuid:=current_setting('test.event')::uuid; v jsonb; rid uuid; req uuid:=gen_random_uuid(); begin
 perform pg_temp.act('round','{"title":"Voucher","count":3,"regular":true,"staff":true}');
 rid:=(public.events_read(e)#>>'{rounds,0,id}')::uuid;
 perform public.events_apply(e,(public.events_read(e)->>'revision')::bigint,req,'spin',jsonb_build_object('round',rid));
 perform public.events_apply(e,0,req,'spin',jsonb_build_object('round',rid));
 v:=public.events_read(e);
 assert jsonb_array_length(v->'draws')=3;
 begin perform pg_temp.act('spin',jsonb_build_object('round',rid));raise exception 'overlap';
 exception when raise_exception then assert sqlerrm like '%undian%';end;
 perform pg_temp.act('reroll',jsonb_build_object('id',v#>>'{draws,0,id}','reason','Pulang','block',true));
 v:=public.events_read(e);
 assert jsonb_array_length(v->'draws')=4 and v#>>'{draws,0,previous}' is not null;
 assert (select count(distinct x->>'label') from jsonb_array_elements(v->'draws') x)=4;
 for i in 0..3 loop
 if v#>>array['draws',i::text,'status']='pending' then perform pg_temp.act('confirm',jsonb_build_object('id',v#>>array['draws',i::text,'id'])); end if;
 end loop;
 assert (select count(*) from jsonb_array_elements(public.events_read(e)->'draws') x where x->>'status'='confirmed')=3;
end$$;
do $$declare e uuid:=current_setting('test.event')::uuid; t uuid; payload jsonb; begin
 perform pg_temp.act('share','{"kind":"staff","hours":6,"pin":"543218"}');
 t:=(public.events_read(e)#>>'{shares,0,token}')::uuid;
 assert public.events_screen(t,'123456') is null;
 begin perform public.events_save_material(t,'543218',1,'G01','x','y');raise exception 'read-only token';exception when insufficient_privilege then null;end;
 payload:=public.events_screen(t,'543218');
 assert not payload ? 'materials';
 assert payload->>'title'='Uji' and payload::text not like '%'||md5('1')::uuid::text||'%';
 perform pg_temp.act('save',(public.events_read(e)->'config')||'{"fgd":false,"games":false}'::jsonb);
 assert public.events_screen(t,'543218') is null;
 perform pg_temp.act('revoke','{"kind":"staff"}');
 assert public.events_screen(t,'543218') is null;
 perform pg_temp.act('share','{"kind":"wheel","hours":2}');
 t:=(public.events_read(e)#>>'{shares,0,token}')::uuid;
 payload:=public.events_screen(t,null);
 assert payload#>>'{wheel,title}'='Voucher' and not payload ? 'people' and payload::text not like '%operator%' and payload::text not like '%Uji %';
 perform pg_temp.act('status','{"status":"done"}');
 assert public.events_screen(t,null) is null;
end$$;
-- Same person on two forms and a second event. Check independent policies,
-- one available ticket, no candidates after reroll, and role rollback.
do $$declare original uuid:=current_setting('test.event')::uuid; e uuid; ev jsonb;
 p uuid:=md5('1')::uuid; r uuid; t uuid; d uuid; begin
 insert into public.attendance_forms(id,slug,title,date,is_active) values('00000000-1111-4000-8000-000000000005','events-overlap','Uji pagi',current_date+1,true);
 insert into public.attendance(form_id,participant_id,status,is_pending) values('00000000-1111-4000-8000-000000000005',p,'HADIR',false);
 e:=public.events_apply(null,0,gen_random_uuid(),'save','{"title":"Uji kedua","start":"2026-12-31T19:00","end":"2027-01-01T06:00","forms":["00000000-1111-4000-8000-000000000004","00000000-1111-4000-8000-000000000005"],"games":true,"wheel":true,"policy":"session"}');
 perform set_config('test.event',e::text,true);
 ev:=public.events_read(e);
 assert (select count(*) from jsonb_object_keys(ev->'people'))=122;
 assert ev#>'{boards,games,live}'='null'::jsonb;
 perform pg_temp.act('save',(ev->'config')||'{"forms":["00000000-1111-4000-8000-000000000005"]}'::jsonb);
 perform pg_temp.act('status','{"status":"open"}');
 perform pg_temp.act('board','{"mode":"games","op":"plan","rules":{"G":1}}');
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(p),'pic','{"mode":"games","code":"G01"}'::jsonb));
 assert public.events_read(e)#>>array['boards','games','draft','pics',p::text]='G01';
 perform pg_temp.act('round','{"title":"Unused","count":1}');
 r:=(public.events_read(e)#>>'{rounds,0,id}')::uuid;
 perform pg_temp.act('deletePrize',jsonb_build_object('round',r));
 assert public.events_read(e)->'rounds'='[]';
 perform pg_temp.act('round','{"session":"Satu","title":"A","count":1}');
 r:=(public.events_read(e)#>>'{rounds,0,id}')::uuid;
 perform pg_temp.act('spin',jsonb_build_object('round',r));
 begin
   perform pg_temp.act('deletePrize',jsonb_build_object('round',r));
   raise exception 'deleted a drawn prize';
 exception when raise_exception then assert sqlerrm like 'Prize unavailable%';end;
 assert jsonb_array_length(public.events_read(e)->'draws')=1;

 d:=(public.events_read(e)#>>'{draws,0,id}')::uuid;
 update public.attendance set status='IZIN' where form_id='00000000-1111-4000-8000-000000000005';
 begin perform pg_temp.act('confirm',jsonb_build_object('id',d));raise exception 'confirmed absent';exception when raise_exception then assert sqlerrm like '%syarat%';end;
 update public.attendance set status='HADIR' where form_id='00000000-1111-4000-8000-000000000005';
 perform pg_temp.act('confirm',jsonb_build_object('id',d));
 perform pg_temp.act('round','{"session":"Satu","title":"B","count":1}');
 perform pg_temp.act('round','{"session":"Dua","title":"C","count":1}');
 ev:=public.events_read(e);
 assert ev#>>array['eligible',ev#>>'{rounds,1,id}',p::text]='Sudah menang';
 t:=(ev#>>'{rounds,2,id}')::uuid;
 perform pg_temp.act('spin',jsonb_build_object('round',t));
 perform pg_temp.act('reroll',jsonb_build_object('id',public.events_read(e)#>>'{draws,0,id}','reason','Uji'));
 assert public.events_read(e)#>>'{draws,0,status}'='rejected';
 assert public.events_read(original)->>'status'='done';
end$$;
do $$declare source uuid:=current_setting('test.event')::uuid; target uuid; ev jsonb;begin
 target:=public.events_duplicate(source,gen_random_uuid(),
 '{"title":"Salinan","start":"2027-12-31T18:00","end":"2028-01-01T06:00","forms":["00000000-1111-4000-8000-000000000004"],"games":true,"wheel":true,"policy":"repeat"}',true,false);
 ev:=public.events_read(target);
 assert ev->>'status'='prep' and ev->'draws'='[]' and ev->'shares'='[]';
 assert jsonb_array_length(ev->'rounds')=3;
 perform set_config('test.event',target::text,true);
 perform pg_temp.act('save',(ev->'config')||'{"fgd":true,"simultaneous":true}'::jsonb);
 perform pg_temp.act('status','{"status":"open"}');
 perform pg_temp.act('staff',jsonb_build_object('ids',jsonb_build_array(md5('1')::uuid)));
 perform pg_temp.act('board','{"mode":"games","op":"generate","rules":{"G":2}}');
 perform pg_temp.act('board','{"mode":"games","op":"autoPics"}');
 perform pg_temp.act('board','{"mode":"games","op":"publish"}');
 perform pg_temp.act('board','{"mode":"fgd","op":"generate","rules":{"A":2,"G":2}}');
 perform pg_temp.act('board','{"mode":"fgd","op":"autoPics"}');
 begin perform pg_temp.act('board','{"mode":"fgd","op":"publish"}');raise exception 'overlap';exception when raise_exception then assert sqlerrm like '%bersamaan%';end;
 assert ev#>'{boards,games,live}'='null'::jsonb and ev#>'{boards,games,draft}'='null'::jsonb;
 assert ev#>>'{config,defaults,games,G}'='1';
 assert not exists(select from jsonb_each(ev->'people') x where x.value @> '{"staff":true}');
end$$;
rollback;
