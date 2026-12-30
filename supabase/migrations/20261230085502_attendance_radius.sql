-- Only the public venue is stored. A browser fix is a transient RPC argument.
alter table public.attendance_forms add column venue jsonb
  constraint attendance_forms_venue_valid check (venue is null or (
    jsonb_typeof(venue) = 'object'
    and venue - array['name','lat','lng','radius'] = '{}'::jsonb
    and jsonb_typeof(venue->'name') = 'string'
    and length(btrim(venue->>'name')) between 1 and 100
    and jsonb_typeof(venue->'lat') = 'number'
    and jsonb_typeof(venue->'lng') = 'number'
    and jsonb_typeof(venue->'radius') = 'number'
    and (venue->>'lat')::numeric between -90 and 90
    and (venue->>'lng')::numeric between -180 and 180
    and (venue->>'radius')::numeric between 1 and 100000
    and (venue->>'radius')::numeric = trunc((venue->>'radius')::numeric)
  ) is true);

create schema attendance_gate;
revoke all on schema attendance_gate from public, anon, authenticated;

-- Lock the active form through the write. No coordinate logging or storage.
create function attendance_gate.check_position(form_id uuid, status text, fix jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v jsonb;
  lat float8;
  lng float8;
  accuracy float8;
  radius float8;
  a float8;
begin
  if upper(coalesce(status,'')) not in ('HADIR','IZIN') then
    raise exception 'Status absensi tidak valid';
  end if;
  if upper(status) = 'IZIN' then return; end if;
  select af.venue into v from public.attendance_forms af
    where af.id = form_id and af.is_active for share;
  if not found then raise exception 'Form absensi tidak ditemukan atau tidak aktif'; end if;
  if v is null then return; end if;
  if (jsonb_typeof(fix->'lat') = 'number' and jsonb_typeof(fix->'lng') = 'number'
    and jsonb_typeof(fix->'accuracy') = 'number') is not true then
    raise exception 'LOCATION_REQUIRED';
  end if;
  lat := (fix->>'lat')::float8;
  lng := (fix->>'lng')::float8;
  accuracy := (fix->>'accuracy')::float8;
  radius := (v->>'radius')::float8;
  if lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'LOCATION_REQUIRED';
  end if;
  if accuracy <= 0 or accuracy > least(radius,100) then
    raise exception 'LOCATION_INACCURATE';
  end if;
  a := sin(radians(lat - (v->>'lat')::float8)/2)^2
    + cos(radians(lat))*cos(radians((v->>'lat')::float8))
    * sin(radians(lng - (v->>'lng')::float8)/2)^2;
  if 12742000 * asin(sqrt(least(1,a))) > radius then
    raise exception 'LOCATION_OUTSIDE';
  end if;
end;
$$;
revoke all on function attendance_gate.check_position from public, anon, authenticated;

-- Keep the existing category, kelompok, identity and pending guards intact.
-- Only the definer wrappers can call the original writers. A trailing default
-- keeps old clients working for unrestricted forms without a bypass overload.

alter function public.submit_attendance_guarded(uuid, uuid, text, text, text, text, text, text, text) set schema attendance_gate;
revoke all on function attendance_gate.submit_attendance_guarded(uuid, uuid, text, text, text, text, text, text, text) from public, anon, authenticated;

create function public.submit_attendance_guarded(
  p_form_id uuid,
  p_participant_id uuid,
  p_status text,
  p_permission_reason text default null,
  p_permission_description text default null,
  p_temp_name text default null,
  p_temp_group text default null,
  p_temp_category text default null,
  p_temp_gender text default null,
  p_position jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform attendance_gate.check_position(p_form_id, p_status, p_position);
  return attendance_gate.submit_attendance_guarded(p_form_id, p_participant_id, p_status, p_permission_reason, p_permission_description, p_temp_name, p_temp_group, p_temp_category, p_temp_gender);
end;
$$;
revoke all on function public.submit_attendance_guarded(uuid, uuid, text, text, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_attendance_guarded(uuid, uuid, text, text, text, text, text, text, text, jsonb) to anon, authenticated;

alter function public.submit_pending_attendance_guarded(uuid, text, text, text, text, text, text, text, text, date) set schema attendance_gate;
revoke all on function attendance_gate.submit_pending_attendance_guarded(uuid, text, text, text, text, text, text, text, text, date) from public, anon, authenticated;

create function public.submit_pending_attendance_guarded(
  p_form_id uuid,
  p_status text,
  p_permission_reason text,
  p_permission_description text,
  p_temp_name text,
  p_temp_group text,
  p_temp_category text,
  p_temp_gender text,
  p_birth_place text,
  p_birth_date date,
  p_position jsonb default null
) returns table(outcome text, attendance_id uuid, pending_participant_id uuid)
language plpgsql security definer set search_path = '' as $$
begin
  perform attendance_gate.check_position(p_form_id, p_status, p_position);
  return query select * from attendance_gate.submit_pending_attendance_guarded(p_form_id, p_status, p_permission_reason, p_permission_description, p_temp_name, p_temp_group, p_temp_category, p_temp_gender, p_birth_place, p_birth_date);
end;
$$;
revoke all on function public.submit_pending_attendance_guarded(uuid, text, text, text, text, text, text, text, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.submit_pending_attendance_guarded(uuid, text, text, text, text, text, text, text, text, date, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
