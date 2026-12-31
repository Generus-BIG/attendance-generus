-- Disposable database only. Keep these records synthetic.
begin;
insert into public.lookup_values(type,value) values
 ('GROUP','Search East'),('GROUP','Search West'),('CATEGORY','ACR'),('CATEGORY','APR'),
 ('CATEGORY','GPN A'),('CATEGORY','GPN B'),('CATEGORY','Anak Remaja')
on conflict (type,value) do nothing;

insert into public.participants(name,gender,group_id,category_id,status_active,is_khusus)
select v.name,'P',g.id,c.id,v.active,v.khusus
from (values
 ('Raisha  Fixture','ACR','Search East',true,false),
 ('Raisha West','ACR','Search West',true,false),
 ('Raisha Inactive','ACR','Search East',false,false),
 ('SearchTest Junior','APR','Search East',true,true),
 ('SearchTest A','GPN A','Search East',true,false),
 ('SearchTest B','GPN B','Search East',true,false),
 ('SearchTest AR','Anak Remaja','Search East',true,false)
) as v(name,cat,grp,active,khusus)
join public.lookup_values g on g.type='GROUP' and g.value=v.grp
join public.lookup_values c on c.type='CATEGORY' and c.value=v.cat;

insert into public.attendance_forms(id,title,slug,date,is_active,form_type,kelompok_id,allowed_categories)
select md5(v.slug)::uuid,v.slug,v.slug,current_date,v.active,'kelompok',g.id,v.categories
from (values ('search-test-apr',true,array['A','B','AR','APR']),
             ('search-test-acr',true,array['ACR']),
             ('search-test-off',false,array['ACR'])) v(slug,active,categories)
join public.lookup_values g on g.type='GROUP' and g.value='Search East';

insert into public.participants(name,gender,group_id,category_id,status_active)
select 'A'||i||' SearchTest Junior','P',g.id,c.id,true
from generate_series(1,24) i
join public.lookup_values g on g.type='GROUP' and g.value='Search East'
join public.lookup_values c on c.type='CATEGORY' and c.value='APR';

set local role anon;
do $$
declare
 apr uuid:=md5('search-test-apr')::uuid;
 acr uuid:=md5('search-test-acr')::uuid;
begin
 if exists(select from public.search_form_participants(apr,'Rais')) then raise exception 'ACR leaked into APR'; end if;
 if (select count(*) from public.search_form_participants(acr,'Rais')) <> 1 then raise exception 'wrong category, group or active scope'; end if;
 if exists(select from public.search_form_participants(md5('search-test-off')::uuid,'Rais')) then raise exception 'inactive form'; end if;
 if (select count(*) from public.search_form_participants(apr,'SearchTest A')) <> 2
    or not exists(select from public.search_form_participants(apr,'SearchTest B')) then raise exception 'lost aliases'; end if;
 if not exists(select from public.search_form_participants(acr,'raisha fixture') where name='Raisha  Fixture') then raise exception 'double space hides eligible participant'; end if;
 if not exists(select from public.search_form_participants(acr,E'  RAISHA\t FIXTURE  ')) then raise exception 'query whitespace'; end if;
 if (select count(*) from public.search_form_participants(acr,'Raisha')) <> 1 then raise exception 'full first name'; end if;
 if exists(select from public.search_form_participants(acr,'%')) then raise exception 'wildcard query'; end if;
 if (select count(*) from public.search_form_participants(apr,'SearchTest Junior')) <> 20 then raise exception 'result limit'; end if;
 if (select name from public.search_form_participants(apr,'SearchTest Junior') limit 1) is distinct from 'SearchTest Junior' then raise exception 'exact match or khusus lost'; end if;
end $$;
reset role;
-- Switching to a desa form removes the group restriction, not the status filter.
update public.attendance_forms set form_type='desa', kelompok_id=null
 where id=md5('search-test-acr')::uuid;
set local role authenticated;
do $$
begin
 if (select count(*) from public.search_form_participants(md5('search-test-acr')::uuid,'Raisha')) <> 2 then raise exception 'desa scope'; end if;
end $$;
reset role;
rollback;
