-- SiteLine: database setup. Paste all of this into Supabase > SQL Editor and click Run.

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

-- Someone a record is shared with can add to it, but can't remove or change what others logged, and can't touch the owner's follow-up schedule.
create or replace function public.records_keep_logs() returns trigger language plpgsql set search_path to '' as $function$
declare me text := auth.uid()::text; k text; o jsonb; n jsonb; merged jsonb;
begin
  if me is null or old.owner::text = me or new.coll not in ('stops','customers') or jsonb_typeof(new.data) <> 'object' then return new; end if;
  foreach k in array array['history','siteVisits','touches'] loop
    o := case when jsonb_typeof(old.data->k)='array' then old.data->k else '[]'::jsonb end;
    n := case when jsonb_typeof(new.data->k)='array' then new.data->k else '[]'::jsonb end;
    if o = n or (o = '[]'::jsonb and n = '[]'::jsonb) then continue; end if;
    select coalesce(jsonb_agg(e order by g, i),'[]'::jsonb) into merged from (
      -- what they sent: untouched entries, their own, and unsigned lines such as status changes
      select e, 0 g, i from jsonb_array_elements(n) with ordinality x(e,i)
        where e in (select jsonb_array_elements(o)) or coalesce(e->>'byId',me) = me
      union all
      -- what others logged and is missing from what they sent
      select e, 1 g, i from jsonb_array_elements(o) with ordinality x(e,i)
        where coalesce(e->>'byId','') <> me and e not in (select jsonb_array_elements(n))
    ) z;
    new.data := jsonb_set(new.data, array[k], merged);
  end loop;
  foreach k in array array['nextFollow','followEvery','followStart','followAuto','followTitle','followType','followCat','followContact','followNote'] loop
    if old.data ? k then new.data := jsonb_set(new.data, array[k], old.data->k); else new.data := new.data - k; end if;
  end loop;
  return new;
end $function$;
drop trigger if exists records_keep_logs on public.records;
create trigger records_keep_logs before update on public.records for each row execute function public.records_keep_logs();

-- Only the owner decides who sees a record, and once the owner stops sharing with someone, nothing (not even an old open screen) can share it with them again until the owner chooses to.
create or replace function public.records_share_guard() returns trigger language plpgsql set search_path to '' as $f$
declare me text := auth.uid()::text; sw jsonb; stopped jsonb;
begin
  if new.coll not in ('stops','customers') or jsonb_typeof(new.data) <> 'object' then return new; end if;
  if tg_op = 'UPDATE' and me is not null and old.owner::text <> me then
    sw := coalesce(old.data->'shareWith','[]'::jsonb);
    if not coalesce(new.data->'shareWith','[]'::jsonb) ? me then sw := sw - me; end if;
    new.data := jsonb_set(new.data,'{shareWith}',sw);
  end if;
  sw := new.data->'shareWith';
  if jsonb_typeof(sw) = 'array' and sw <> '[]'::jsonb then
    select r.data->'ids' into stopped from public.records r where r.owner = new.owner and r.coll = 'settings' and r.id = 'sharestop';
    if jsonb_typeof(stopped) = 'array' then
      new.data := jsonb_set(new.data,'{shareWith}', sw - array(select jsonb_array_elements_text(stopped)));
    end if;
  end if;
  return new;
end $f$;
drop trigger if exists records_share_guard on public.records;
create trigger records_share_guard before insert or update on public.records for each row execute function public.records_share_guard();

-- Take back everything the signed-in rep shared with one teammate, in one step.
create or replace function public.stop_sharing(who uuid) returns integer language plpgsql security invoker set search_path to '' as $f$
declare me uuid := auth.uid(); n integer;
begin
  if me is null or who is null or who = me then raise exception 'not allowed'; end if;
  insert into public.records(owner,coll,id,data,updated_at) values (me,'settings','sharestop',jsonb_build_object('ids',jsonb_build_array(who::text)),now())
    on conflict (owner,coll,id) do update set updated_at = now(),
      data = jsonb_build_object('ids', (coalesce(public.records.data->'ids','[]'::jsonb) - who::text) || jsonb_build_array(who::text));
  update public.records set updated_at = now(), data = jsonb_set(data,'{defaultWith}',(data->'defaultWith') - who::text)
    where owner = me and coll = 'settings' and id = 'share' and jsonb_typeof(data->'defaultWith') = 'array';
  update public.records set updated_at = now(), data = jsonb_set(data,'{shareWith}',(data->'shareWith') - who::text)
    where owner = me and coll in ('stops','customers') and jsonb_typeof(data->'shareWith') = 'array' and data->'shareWith' ? who::text;
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function public.stop_sharing(uuid) from public, anon;
grant execute on function public.stop_sharing(uuid) to authenticated;

-- A teammate removes one shared record from their own dashboard. It stays with its owner.
create or replace function public.leave_shared(rec_owner uuid, rec_coll text, rec_id text) returns void language sql security definer set search_path to '' as $f$
  update public.records set data = jsonb_set(data,'{shareWith}',(data->'shareWith') - auth.uid()::text)
    where owner = rec_owner and coll = rec_coll and id = rec_id and coll in ('stops','customers') and auth.uid() is not null and data->'shareWith' ? auth.uid()::text;
$f$;
revoke all on function public.leave_shared(uuid,text,text) from public, anon;
grant execute on function public.leave_shared(uuid,text,text) to authenticated;

-- What each teammate sees of what a rep shares (Dec 30, 2026).
-- The owner's choices are in their own settings row 'sharesee': {"<teammate id>": ["visits","contacts",...]} lists the kinds that are switched OFF for that person.
-- Switched-off details are taken out here, in the database, so they never reach the teammate's device.
-- Always shown: customer name, site address and pin. Never shown to anyone: next stops and follow-up schedules.

-- Which switch a field belongs to. '' = always shown, 'never' = never leaves the owner. A field nobody has listed counts as a site detail.
create or replace function public.share_group(k text) returns text language sql immutable set search_path to '' as $f$
  select case
    when k in ('company','name','address','addrFromPin','lat','lng','pinSrc','shareWith') then ''
    when k in ('nextFollow','followEvery','followStart','followAuto','followTitle','followType','followCat','followContact','followNote') then 'never'
    when k in ('contactName','contactPhone','contactEmail','contactRole','contactRoleFor','pastContacts','onsite','siteCon','siteConPhone','siteConEmail','siteConRole','siteConCo','siteMore','contacts','otherContacts') then 'contacts'
    when k in ('notes','siteNotes','check','photos') then 'notes'
    when k in ('status','sitePhase') then 'status'
    when k in ('budget','siteAcct','custNo') then 'money'
    when k in ('rentalCo','firstCall','secondCall','siteComps') then 'rental'
    when k in ('rep','stores','storeAcct') then 'rep'
    when k in ('phase','phaseSince','pri','sitePri','tags','needsAttn','attnSince','attnWhy','siteAttn','siteAttnSince','siteAttnWhy') then 'standing'
    when k in ('history','siteVisits','touches','lastTouch') then 'log'
    else 'details' end $f$;

-- Which switch one logged line belongs to.
create or replace function public.share_line(k text, e jsonb) returns text language sql immutable set search_path to '' as $f$
  select case
    when coalesce(e->>'kind','') = 'Site created' then 'details'
    when coalesce(e->>'kind','') ~ '^Status[: ]' then 'status'
    when k = 'siteVisits' and coalesce(e->>'kind','') = '' then 'visits'
    when coalesce(e->>'kind','') in ('','Visit','Site visit','Dropped in','No one there','Left card') then 'visits'
    else 'touches' end $f$;

-- The logged lines one person may see. What they logged themselves always stays whole.
create or replace function public.share_lines(k text, l jsonb, hide text[], who text) returns jsonb language sql immutable set search_path to '' as $f$
  select coalesce(jsonb_agg(case when e->>'byId' = who then e else
      (case when 'contacts' = any(hide) and jsonb_typeof(x.e2->'spoke') = 'array' then jsonb_set(x.e2,'{spoke}',(select coalesce(jsonb_agg(s - 'contact'),'[]'::jsonb) from jsonb_array_elements(x.e2->'spoke') s where jsonb_typeof(s) = 'object')) else x.e2 end) end order by i),'[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality t(e,i)
  cross join lateral (select e || (case when 'said' = any(hide) and e ? 'note' then '{"note":""}'::jsonb else '{}'::jsonb end) || (case when 'contacts' = any(hide) and e ? 'contact' then '{"contact":""}'::jsonb else '{}'::jsonb end) e2) x
  where jsonb_typeof(e) = 'object' and (e->>'byId' = who or not public.share_line(k,e) = any(hide)) $f$;

-- One record as that person may see it.
create or replace function public.share_mask(d jsonb, hide text[], who text) returns jsonb language plpgsql immutable set search_path to '' as $f$
declare o jsonb := '{}'; k text; v jsonb; g text; last text;
begin
  for k, v in select * from jsonb_each(d) loop
    g := public.share_group(k);
    if g = 'never' then continue; end if;
    if cardinality(hide) = 0 or g = '' then o := o || jsonb_build_object(k,v);
    elsif g = 'log' then if k <> 'lastTouch' then o := o || jsonb_build_object(k,public.share_lines(k,v,hide,who)); end if;
    elsif not g = any(hide) then o := o || jsonb_build_object(k,v);
    elsif k = 'contacts' and jsonb_typeof(v) = 'array' then o := o || jsonb_build_object(k,(select coalesce(jsonb_agg(c order by i),'[]'::jsonb) from jsonb_array_elements(v) with ordinality t(c,i) where c->>'byId' = who));
    end if;
  end loop;
  if cardinality(hide) = 0 then return o; end if;
  if jsonb_typeof(d->'shareWith') = 'array' then o := o || jsonb_build_object('shareWith',jsonb_build_array(who)); end if;
  if d ? 'lastTouch' then
    if hide && array['visits','touches'] then
      select max(e->>'date') into last from (select jsonb_array_elements(coalesce(o->'history','[]'::jsonb)) e union all select jsonb_array_elements(coalesce(o->'siteVisits','[]'::jsonb))) z
        where not public.share_line('history',e) in ('details','status');
      o := o || jsonb_build_object('lastTouch',coalesce(last,''));
    else o := o || jsonb_build_object('lastTouch',d->'lastTouch'); end if;
  end if;
  return o;
end $f$;

-- What the owner switched off for one person.
create or replace function public.share_hide(own uuid, who text) returns text[] language sql stable security definer set search_path to '' as $f$
  select coalesce((select array(select jsonb_array_elements_text(r.data->who) order by 1) from public.records r where r.owner = own and r.coll = 'settings' and r.id = 'sharesee' and jsonb_typeof(r.data->who) = 'array'),'{}'::text[]) $f$;
revoke all on function public.share_hide(uuid,text) from public, anon, authenticated;

create or replace function public.share_limited(own uuid) returns boolean language sql stable security definer set search_path to '' as $f$
  select auth.uid() is not null and cardinality(public.share_hide(own,auth.uid()::text)) > 0 $f$;
revoke all on function public.share_limited(uuid) from public, anon;
grant execute on function public.share_limited(uuid) to authenticated;

-- Everything others share with me, already trimmed. A manager looking at someone's dashboard gets exactly what that person gets.
create or replace function public.shared_rows(who uuid default null, brief boolean default false) returns jsonb language plpgsql stable security definer set search_path to '' as $f$
declare me uuid := auth.uid(); w text; lim jsonb; rows jsonb; stamp text;
begin
  who := coalesce(who,me);
  if me is null or (who <> me and not public.is_manager()) then raise exception 'not allowed' using errcode = '42501'; end if;
  w := who::text;
  select coalesce(jsonb_object_agg(owner::text,to_jsonb(public.share_hide(owner,w))),'{}'::jsonb) into lim
    from (select distinct owner from public.records where owner <> who and coll in ('stops','customers') and data->'shareWith' ? w) z;
  select md5(coalesce(string_agg(owner::text||coll||id,',' order by owner,coll,id),'')||lim::text) into stamp
    from public.records where owner <> who and coll in ('stops','customers') and data->'shareWith' ? w;
  if brief then return jsonb_build_object('stamp',stamp); end if;
  select coalesce(jsonb_agg(jsonb_build_object('owner',r.owner,'coll',r.coll,'id',r.id,'data',public.share_mask(r.data,array(select jsonb_array_elements_text(lim->(r.owner::text))),w)) order by r.owner,r.coll,r.id),'[]'::jsonb) into rows
    from public.records r where r.owner <> who and r.coll in ('stops','customers') and r.data->'shareWith' ? w;
  return jsonb_build_object('stamp',stamp,'limits',lim,'rows',rows);
end $f$;
revoke all on function public.shared_rows(uuid,boolean) from public, anon;
grant execute on function public.shared_rows(uuid,boolean) to authenticated;

-- A teammate saves a shared record. Whatever was hidden from them, now or when their screen loaded (had), stays as the owner has it.
create or replace function public.save_shared(rec_owner uuid, rec_coll text, rec_id text, doc jsonb, had text[] default '{}') returns void language plpgsql security definer set search_path to '' as $f$
declare me text := auth.uid()::text; old jsonb; hide text[]; seen jsonb; o jsonb; k text; g text; a jsonb; b jsonb;
begin
  if me is null or jsonb_typeof(doc) is distinct from 'object' or rec_coll not in ('stops','customers') then raise exception 'not allowed' using errcode = '42501'; end if;
  select data into old from public.records where owner = rec_owner and coll = rec_coll and id = rec_id and data->'shareWith' ? me for update;
  if old is null then return; end if; -- taken back in the meantime
  hide := array(select distinct x from unnest(public.share_hide(rec_owner,me) || coalesce(had,'{}')) x);
  if cardinality(hide) = 0 then o := doc;
  else
    o := '{}';
    for k in select distinct x from (select jsonb_object_keys(old) x union all select jsonb_object_keys(doc)) z loop
      g := public.share_group(k);
      if g = 'log' and k <> 'lastTouch' then
        a := case when jsonb_typeof(old->k) = 'array' then old->k else '[]'::jsonb end;
        b := case when jsonb_typeof(doc->k) = 'array' then doc->k else '[]'::jsonb end;
        seen := public.share_lines(k,a,hide,me);
        -- the owner's lines as they are, plus what this person logged
        select coalesce(jsonb_agg(e order by n, i),'[]'::jsonb) into b from (
          select e, 0 n, i from jsonb_array_elements(b) with ordinality x(e,i) where e->>'byId' = me or (coalesce(e->>'byId','') = '' and e not in (select jsonb_array_elements(seen)) and e not in (select jsonb_array_elements(a)))
          union all select e, 1, i from jsonb_array_elements(a) with ordinality x(e,i) where e->>'byId' is distinct from me) z;
        if b <> '[]'::jsonb or old ? k then o := o || jsonb_build_object(k,b); end if;
      elsif k = 'lastTouch' then
        o := o || jsonb_build_object(k, case when hide && array['visits','touches'] then to_jsonb(greatest(old->>k,doc->>k)) else coalesce(doc->k,old->k) end);
      elsif g = any(hide) then
        if k = 'contacts' and jsonb_typeof(doc->k) = 'array' then
          select coalesce(jsonb_agg(c order by n, i),'[]'::jsonb) into b from (
            select c, 0 n, i from jsonb_array_elements(case when jsonb_typeof(old->k) = 'array' then old->k else '[]'::jsonb end) with ordinality x(c,i) where c->>'byId' is distinct from me
            union all select c, 1, i from jsonb_array_elements(doc->k) with ordinality x(c,i) where c->>'byId' = me) z;
          o := o || jsonb_build_object(k,b);
        elsif old ? k then o := o || jsonb_build_object(k,old->k); end if;
      elsif doc ? k then o := o || jsonb_build_object(k,doc->k); end if;
    end loop;
  end if;
  update public.records set data = o, updated_at = now() where owner = rec_owner and coll = rec_coll and id = rec_id;
end $f$;
revoke all on function public.save_shared(uuid,text,text,jsonb,text[]) from public, anon;
grant execute on function public.save_shared(uuid,text,text,jsonb,text[]) to authenticated;

-- Reading or changing the full row directly stays possible only while nothing is switched off for that person.
alter policy records_select on public.records using (owner = auth.uid() or public.is_manager() or (coll in ('stops','customers') and data->'shareWith' ? auth.uid()::text and not public.share_limited(owner)));
alter policy records_update on public.records using (owner = auth.uid() or (coll in ('stops','customers') and data->'shareWith' ? auth.uid()::text and not public.share_limited(owner)));
