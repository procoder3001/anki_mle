-- Technical Mastery private single-user schema.
-- Run this in the Supabase SQL editor, then replace the email below.

create table if not exists public.allowed_users (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.allowed_users enable row level security;

insert into public.allowed_users (email)
values ('you@example.com')
on conflict (email) do nothing;

create or replace function public.is_allowed_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.allowed_users allowed
    where lower(allowed.email) = lower(auth.jwt() ->> 'email')
  );
$$;

create table if not exists public.study_snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.study_snapshots enable row level security;

drop policy if exists "allowlisted owner can read snapshot" on public.study_snapshots;
create policy "allowlisted owner can read snapshot"
on public.study_snapshots
for select
using (
  auth.uid() = user_id
  and public.is_allowed_user()
);

drop policy if exists "allowlisted owner can insert snapshot" on public.study_snapshots;
create policy "allowlisted owner can insert snapshot"
on public.study_snapshots
for insert
with check (
  auth.uid() = user_id
  and public.is_allowed_user()
);

drop policy if exists "allowlisted owner can update snapshot" on public.study_snapshots;
create policy "allowlisted owner can update snapshot"
on public.study_snapshots
for update
using (
  auth.uid() = user_id
  and public.is_allowed_user()
)
with check (
  auth.uid() = user_id
  and public.is_allowed_user()
);
