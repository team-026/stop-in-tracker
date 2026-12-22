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

-- Tag a teammate: a site one rep sends to another.
create table if not exists public.handoffs (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null default auth.uid() references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  from_email text,
  site jsonb not null,
  note text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);
alter table public.handoffs enable row level security;
drop policy if exists handoffs_send on public.handoffs;
drop policy if exists handoffs_read on public.handoffs;
drop policy if exists handoffs_mark on public.handoffs;
create policy handoffs_send on public.handoffs for insert to authenticated with check (from_user = auth.uid());
create policy handoffs_read on public.handoffs for select to authenticated using (from_user = auth.uid() or to_user = auth.uid());
create policy handoffs_mark on public.handoffs for update to authenticated using (to_user = auth.uid()) with check (to_user = auth.uid());
revoke all on public.handoffs from anon;
grant select, insert, update on public.handoffs to authenticated;
-- Everyone signed in can see teammates' names and emails (to pick who to tag).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);

-- Shared team list (Dec 2026): everyone signed in sees and edits the same Team tab.
create table if not exists public.team_shared (
  coll text not null,
  id text not null,
  data jsonb not null,
  updated_by uuid default auth.uid() references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);
alter table public.team_shared enable row level security;
drop policy if exists team_shared_all on public.team_shared;
create policy team_shared_all on public.team_shared for all to authenticated using (true) with check (true);
revoke all on public.team_shared from anon;
grant select, insert, update, delete on public.team_shared to authenticated;

-- Shared job sites and customers (Dec 2026): a rep can share a site or customer with chosen teammates,
-- listed in the record's data.shareWith. Those teammates can see and edit it. Everyone can see teammates' names.
drop policy if exists records_select on public.records;
drop policy if exists records_update on public.records;
create policy records_select on public.records for select to authenticated
  using (owner = auth.uid() or public.is_manager() or (coll in ('stops','customers') and data->'shareWith' ? auth.uid()::text));
create policy records_update on public.records for update to authenticated
  using (owner = auth.uid() or (coll in ('stops','customers') and data->'shareWith' ? auth.uid()::text))
  with check (owner = auth.uid() or coll in ('stops','customers'));
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);

-- A shared teammate can view and edit a site or customer, but only its owner can hand it to someone else
create or replace function public.records_keep_owner() returns trigger language plpgsql set search_path='' as $b$
begin
  if (new.owner,new.coll,new.id) is distinct from (old.owner,old.coll,old.id) and auth.uid() is not null and old.owner<>auth.uid() then
    raise exception 'Only the owner can hand this over to someone else' using errcode='42501';
  end if;
  return new;
end $b$;
create or replace trigger records_keep_owner before update on public.records for each row execute function public.records_keep_owner();
