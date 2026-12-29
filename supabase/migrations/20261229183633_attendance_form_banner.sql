-- Public photo metadata only. Existing forms use the illustrated header.
alter table public.attendance_forms
  add column banner jsonb,
  add constraint attendance_forms_banner_valid check (
    banner is null or (
      jsonb_typeof(banner) = 'object'
      and banner ?& array['id','url','name','username']
      and banner - array['id','url','name','username'] = '{}'::jsonb
      and jsonb_typeof(banner->'id') = 'string'
      and jsonb_typeof(banner->'url') = 'string'
      and jsonb_typeof(banner->'name') = 'string'
      and jsonb_typeof(banner->'username') = 'string'
      and banner->>'id' ~ '^[a-zA-Z0-9_-]{1,80}$'
      and banner->>'username' ~ '^[a-zA-Z0-9_.-]{1,100}$'
      and length(trim(banner->>'name')) between 1 and 200
      and length(banner->>'url') <= 4096
      and banner->>'url' ~ '^https://images[.]unsplash[.]com/[^[:space:]]+$'
    )
  );
