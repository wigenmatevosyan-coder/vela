-- VELA 2 • fresh Supabase database. Apply once in the SQL editor.
-- Auth and Storage are supplied by Supabase. Only the server knows service_role.
begin;

create table public.firms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id),
  name text not null check (length(btrim(name)) > 0),
  accent text not null default '#234f47',
  logo text not null default '',
  -- Bound by the operator after verification of the tenant domain.
  domain text unique check (domain = lower(domain) and length(domain) between 1 and 253),
  created_at timestamptz not null default now()
);
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.deals (
  id uuid primary key,
  firm_id uuid not null references public.firms(id),
  version integer not null check (version >= 1),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payload_identity check (
    (payload ->> 'id') is not distinct from id::text
    and (payload ->> 'firmId') is not distinct from firm_id::text
  )
);
create index deals_by_firm on public.deals (firm_id, updated_at desc);
create table public.ledger (
  deal_id uuid not null references public.deals(id),
  version integer not null check (version >= 1),
  event jsonb not null,
  created_at timestamptz not null default now(),
  primary key (deal_id, version),
  constraint event_envelope check (
    event -> 'seq' is not distinct from to_jsonb(version)
    and jsonb_typeof(event -> 'hash') is not distinct from 'string'
    and (event ->> 'hash') ~ '^[0-9a-f]{64}$'
    and jsonb_typeof(event -> 'prev') is not distinct from 'string'
    and (event ->> 'prev') ~ '^[0-9a-f]{64}$'
  )
);

-- Remove Supabase default grants, including defaults for the backend role.
alter table public.firms enable row level security;
alter table public.admins enable row level security;
alter table public.deals enable row level security;
alter table public.ledger enable row level security;
revoke all on table public.firms, public.admins, public.deals, public.ledger
  from public, anon, authenticated, service_role;
grant select on table public.firms, public.admins, public.deals, public.ledger
  to authenticated, service_role;
grant insert (id,owner_id,name,accent,logo), update (name,accent,logo)
  on public.firms to service_role;

create policy firm_owner on public.firms for select to authenticated
  using (owner_id = (select auth.uid()));
create policy admin_self on public.admins for select to authenticated
  using (user_id = (select auth.uid()));
create policy deal_owner on public.deals for select to authenticated
  using (firm_id in (select id from public.firms));
create policy ledger_owner on public.ledger for select to authenticated
  using (deal_id in (select id from public.deals));

-- Defense in depth against accidental edits by operators. This is not an
-- external anchor. The database owner can still alter the schema.
create function public.reject_ledger_mutation() returns trigger
  language plpgsql set search_path = '' as $$
begin
  raise exception 'Append-only ledger' using errcode = '55000';
end
$$;
revoke all on function public.reject_ledger_mutation() from public,anon,authenticated,service_role;
create trigger immutable_ledger before update or delete or truncate on public.ledger
  for each statement execute function public.reject_ledger_mutation();

-- The trusted TypeScript service authenticates the actor, checks the mutation
-- and computes the event digest. This function serializes each aggregate and
-- guards the last hash and sequence. A failed insert rolls the entire call back.
create function public.commit_deal(
  p_id uuid, p_firm uuid, p_expected integer, p_payload jsonb, p_event jsonb
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  next_version integer := p_expected + 1;
  previous_hash text := repeat('0',64);
begin
  if p_expected is null or p_expected < 0 then
    raise exception 'Invalid expected version' using errcode = '23514';
  end if;
  if p_expected = 0 then
    insert into public.deals(id,firm_id,version,payload)
      values (p_id,p_firm,next_version,p_payload)
      on conflict (id) do nothing;
  else
    update public.deals
      set version = next_version, payload = p_payload, updated_at = clock_timestamp()
      where id = p_id and firm_id = p_firm and version = p_expected;
  end if;
  if not found then
    raise exception 'Version conflict' using errcode = '40001';
  end if;
  if p_expected > 0 then
    select l.event ->> 'hash' into previous_hash
      from public.ledger l where l.deal_id = p_id and l.version = p_expected;
  end if;
  if previous_hash is null or (p_event ->> 'prev') is distinct from previous_hash then
    raise exception 'Invalid chain head' using errcode = '23514';
  end if;
  insert into public.ledger (deal_id,version,event) values (p_id,next_version,p_event);
  return next_version;
end
$$;
revoke all on function public.commit_deal(uuid,uuid,integer,jsonb,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.commit_deal(uuid,uuid,integer,jsonb,jsonb) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('room-pdfs','room-pdfs',false,3145728,array['application/pdf']);
-- Even a permissive policy for another bucket cannot grant direct PDF access.
create policy vela_private_pdfs on storage.objects as restrictive
  for all to anon,authenticated
  using (bucket_id <> 'room-pdfs')
  with check (bucket_id <> 'room-pdfs');
commit;
