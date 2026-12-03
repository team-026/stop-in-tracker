-- Stop-In Tracker: database setup. Paste all of this into Supabase > SQL Editor and click Run.

-- Every record (site, customer, deal, rep, task...) belongs to one signed-in rep.
create table if not exists public.records (
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  coll text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, coll, id)
);

-- Name and email of each rep, so managers can pick whose dashboard to view.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  name text
);

-- People listed here can VIEW every rep's data (read-only).
create table if not exists public.managers (
  user_id uuid primary key references auth.users on delete cascade
);

alter table public.records  enable row level security;
alter table public.profiles enable row level security;
alter table public.managers enable row level security;

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.managers where user_id = auth.uid()) $$;

-- records: reps read/write only their own rows; managers can also read everyone's.
drop policy if exists records_select on public.records;
drop policy if exists records_insert on public.records;
drop policy if exists records_update on public.records;
drop policy if exists records_delete on public.records;
create policy records_select on public.records for select to authenticated using (owner = auth.uid() or public.is_manager());
create policy records_insert on public.records for insert to authenticated with check (owner = auth.uid());
create policy records_update on public.records for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy records_delete on public.records for delete to authenticated using (owner = auth.uid());

-- profiles: each person keeps their own; managers can read all.
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_upsert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_manager());
create policy profiles_upsert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- managers: you can only see whether YOU are a manager. Add managers from the Table Editor.
drop policy if exists managers_self on public.managers;
create policy managers_self on public.managers for select to authenticated using (user_id = auth.uid());

-- Nobody signed out can touch anything.
revoke all on public.records, public.profiles, public.managers from anon;
grant select, insert, update, delete on public.records to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.managers to authenticated;
