-- A reverted insert leaves the operational roster while retaining its ID
-- and any historical references.
alter table public.participants
  add column sensus_sync_reverted_at timestamptz,
  add constraint participants_reverted_sync_inactive
    check (sensus_sync_reverted_at is null or status_active is false);

create policy participants_hide_reverted_sync on public.participants
  as restrictive for all to authenticated
  using (sensus_sync_reverted_at is null)
  with check (sensus_sync_reverted_at is null);

create schema sensus_sync_private;
revoke all on schema sensus_sync_private from public, anon, authenticated, service_role;

create table sensus_sync_private.changes (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.sensus_sync_runs(id) on delete restrict,
  participant_id uuid not null,
  before_row jsonb,
  after_row jsonb not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create index on sensus_sync_private.changes (run_id, id desc);
create index on sensus_sync_private.changes (participant_id, id desc);

create table sensus_sync_private.reversions (
  run_id uuid primary key references public.sensus_sync_runs(id) on delete restrict,
  reverted_at timestamptz not null default clock_timestamp(),
  reverted_by uuid references auth.users(id) on delete set null,
  archived integer not null check (archived >= 0),
  restored integer not null check (restored >= 0)
);

alter table sensus_sync_private.changes enable row level security;
alter table sensus_sync_private.reversions enable row level security;
revoke all on all tables in schema sensus_sync_private from public, anon, authenticated, service_role;
