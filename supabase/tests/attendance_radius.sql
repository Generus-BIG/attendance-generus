-- Run only on a disposable database. All inputs are synthetic.
begin;
insert into public.attendance_forms(id,title,slug,date,is_active,allowed_categories,venue)
values ('11111111-1111-4111-8111-111111111111','Radius test','radius-test',now(),true,array['A'],
 '{"name":"Test venue","lat":0,"lng":0,"radius":100}'),
 ('22222222-2222-4222-8222-222222222222','Legacy test','legacy-test',now(),true,array['A'],null);

-- Match Create and Edit Form, including the precision of pasted map points.
do $$
declare
  expected jsonb := '{"name":"Aula Contoh","lat":-6.3752176,"lng":106.7889728,"radius":300}';
  new_id uuid;
begin
  insert into public.attendance_forms(title,slug,date,is_active,allowed_categories,venue)
  values ('Venue fixture','venue-round-trip',now(),true,array['A'],expected)
  returning id into new_id;
  if (select venue from public.attendance_forms where id=new_id) is distinct from expected then
    raise exception 'Create lost venue';
  end if;
  update public.attendance_forms set venue=null where id=new_id;
  if (select venue from public.attendance_forms where id=new_id) is not null then
    raise exception 'Disable did not clear venue';
  end if;
  update public.attendance_forms set venue=expected where id=new_id;
  update public.attendance_forms set title='Edited fixture' where id=new_id;
  if (select venue from public.attendance_forms where id=new_id) is distinct from expected then
    raise exception 'Edit lost venue';
  end if;
end $$;

set local role anon;
do $$
declare
  site uuid := '11111111-1111-4111-8111-111111111111';
  legacy uuid := '22222222-2222-4222-8222-222222222222';
  test record;
  inside jsonb := '{"lat":0.00089,"lng":0,"accuracy":5}';
begin
  if has_schema_privilege(current_user,'attendance_gate','usage') then raise exception 'private schema exposed'; end if;
  for test in select * from (values
    (null::jsonb, 'LOCATION_REQUIRED'),
    ('{"lat":0,"lng":0}', 'LOCATION_REQUIRED'),
    ('{"lat":91,"lng":0,"accuracy":5}', 'LOCATION_REQUIRED'),
    ('{"lat":0,"lng":0,"accuracy":101}', 'LOCATION_INACCURATE'),
    ('{"lat":0,"lng":0,"accuracy":0}', 'LOCATION_INACCURATE'),
    ('{"lat":0.00091,"lng":0,"accuracy":5}', 'LOCATION_OUTSIDE')
  ) as cases(fix,reason) loop
    begin
      perform public.submit_attendance_guarded(site,null,'hadir',null,null,'Test','BIG 1','A','L',test.fix);
      raise exception 'unexpected acceptance';
    exception when raise_exception then if sqlerrm <> test.reason then raise; end if; end;
    begin
      perform public.submit_pending_attendance_guarded(site,'HADIR',null,null,'Fixture','BIG 1','A','L',null,null,test.fix);
      raise exception 'unexpected acceptance';
    exception when raise_exception then if sqlerrm <> test.reason then raise; end if; end;
  end loop;
  perform public.submit_attendance_guarded(site,null,'hadir',null,null,'Test','BIG 1','A','L',inside);
  perform public.submit_attendance_guarded(site,null,'izin','Sakit',null,'Test B','BIG 1','A','L');
  perform public.submit_attendance_guarded(legacy,null,'hadir',null,null,'Test','BIG 1','A','L');
  perform public.submit_pending_attendance_guarded(site,'hadir',null,null,'Fixture','BIG 1','A','L',null,null,inside);
  perform public.submit_pending_attendance_guarded(site,'izin','Sakit',null,'Fixture B','BIG 1','A','L',null,null);
  perform public.submit_pending_attendance_guarded(legacy,'hadir',null,null,'Fixture','BIG 1','A','L',null,null);
end $$;
reset role;
do $$begin
 if (select count(*) from public.attendance where form_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222')) <> 6 then raise exception 'wrong write count'; end if;
end $$;
rollback;
