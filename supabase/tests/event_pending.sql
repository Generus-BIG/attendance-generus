-- Disposable DB only. Two records for one known participant, one new arrival.
begin;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"}}';
do $$
declare f uuid:=gen_random_uuid(); e uuid; p uuid:=gen_random_uuid(); a uuid:=gen_random_uuid();
  reg uuid:=gen_random_uuid(); v jsonb; r uuid:=gen_random_uuid();
begin
 insert into public.attendance_forms(id,title,slug,date,is_active) values(f,'Test','test-pending-event',current_date,true);
 insert into public.participants(id,name,gender,status_active,category_id,group_id)
 values(p,'Known','L',true,(select id from public.lookup_values where type='CATEGORY' limit 1),(select id from public.lookup_values where type='GROUP' limit 1));
 e:=public.events_apply(null,0,gen_random_uuid(),'save',jsonb_build_object('title','Test','start','2026-12-31T19:00','end','2027-01-01T06:00','forms',jsonb_build_array(f),'fgd',true,'games',true,'wheel',true,'policy','event'));
 insert into public.attendance(form_id,participant_id,status,is_pending) values(f,p,'HADIR',false);
 insert into public.attendance(form_id,merged_with_participant_id,status,is_pending) values(f,p,'HADIR',false);
 insert into public.attendance(id,form_id,status,is_pending,temp_name,temp_gender,temp_category,temp_group)
 values(a,f,'HADIR',false,'New','P','A','East');
 insert into public.pending_participants(id,name,suggested_gender,suggested_group,suggested_category,attendance_ref_ids,status)
 values(reg,'New','P','East','A',array[a],'pending');
 v:=public.events_read(e);
 assert v->'people' ? reg::text,'missing provisional check-in';
 assert (v->>'attendanceEntries')::int=3 and (select count(*) from jsonb_each(v->'people'))=2;
 assert v#>>array['people',reg::text,'category']='GPN A';
 assert event_ops.pool('fgd',v->'people'->reg::text)='G';
 update public.attendance set status='IZIN' where id=a;
 assert not (public.events_read(e)->'people' ? reg::text);
 update public.attendance set status='HADIR',is_pending=true where id=a;
 assert public.events_read(e)->'people' ? reg::text;
 update public.pending_participants set status='rejected' where id=reg;
 assert not (public.events_read(e)->'people' ? reg::text);
 update public.pending_participants set status='pending' where id=reg;
 insert into event_ops.exclusions values(e,reg);
 insert into event_ops.rounds(id,event_id,settings) values(r,e,jsonb_build_object('exclude',jsonb_build_array(reg)));
 insert into event_ops.draws(event_id,round_id,slot,person,label,name,operator_id,request,status)
 values(e,r,1,reg,'Test','New',gen_random_uuid(),gen_random_uuid(),'confirmed');
 update event_ops.boards set live=jsonb_build_object('codes',jsonb_build_array('G1'),'members',jsonb_build_object(reg,'G1'),'pics','{}'::jsonb),late='locked' where event_id=e and mode='games';
 update public.attendance set participant_id=p,is_pending=false where id=a;
 update public.pending_participants set status='approved' where id=reg;
 v:=public.events_read(e);
 assert (select count(*) from jsonb_each(v->'people'))=1;
 assert v#>>array['people',p::text,'blocked']='true';
 assert v#>>array['boards','games','live','members',p::text]='G1';
 assert exists(select from event_ops.rounds where id=r and settings->'exclude' ? p::text);
 assert exists(select from event_ops.draws where round_id=r and person=p);
end$$;
rollback;
