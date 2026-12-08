-- RRI initial schema proposal. Apply only in a disposable test project after review.
create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 180),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','technician','client')),
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, tax_id text, contact_name text, email text, phone text,
  created_at timestamptz not null default now(),
  unique (organization_id,id)
);
create table if not exists public.client_user_access (
  organization_id uuid not null,
  client_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (organization_id,client_id,user_id),
  foreign key (organization_id,client_id) references public.clients(organization_id,id) on delete cascade
);
create table if not exists public.facilities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null,
  name text not null, address text, rack_type text, manufacturer text,
  module_count integer not null default 1 check (module_count between 1 and 10000),
  levels integer check (levels is null or levels between 1 and 100),
  approximate_height_m numeric(7,2) check (approximate_height_m is null or approximate_height_m > 0),
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,client_id) references public.clients(organization_id,id) on delete restrict
);
create table if not exists public.inspections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  facility_id uuid not null,
  mode text not null check (mode in ('remote','assisted','onsite')),
  status text not null default 'draft' check (status in ('draft','capture','information_required','ready','review','onsite_required','reporting','issued','closed')),
  scope text not null default '', notes text not null default '',
  inspector_id uuid references auth.users(id) on delete set null,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,facility_id) references public.facilities(organization_id,id) on delete restrict
);
create table if not exists public.inspection_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  inspection_id uuid not null,
  storage_path text not null unique,
  original_file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 25000000),
  category text not null, module_number integer, captured_at timestamptz,
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id,inspection_id) references public.inspections(organization_id,id) on delete cascade
);
create table if not exists public.inspection_observations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  inspection_id uuid not null,
  module_number integer not null check (module_number > 0),
  component text not null, description text not null,
  severity text not null default 'unclassified' check (severity in ('unclassified','green','amber','red')),
  recommended_action text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (organization_id,inspection_id) references public.inspections(organization_id,id) on delete cascade
);
create table if not exists public.inspection_measurements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  inspection_id uuid not null, module_number integer,
  label text not null, value numeric(14,4) not null, unit text not null,
  method text not null default '', measured_by uuid references auth.users(id),
  measured_at timestamptz not null default now(),
  foreign key (organization_id,inspection_id) references public.inspections(organization_id,id) on delete cascade
);
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  entity_type text not null, entity_id uuid not null, action text not null,
  details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index if not exists clients_org_name_idx on public.clients(organization_id,name);
create index if not exists facilities_org_client_idx on public.facilities(organization_id,client_id);
create index if not exists inspections_org_status_idx on public.inspections(organization_id,status,created_at desc);
create index if not exists evidence_inspection_idx on public.inspection_evidence(organization_id,inspection_id);
create index if not exists observations_inspection_idx on public.inspection_observations(organization_id,inspection_id);
create index if not exists measurements_inspection_idx on public.inspection_measurements(organization_id,inspection_id);

create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated;

create or replace function private.org_role(p_org uuid)
returns text language sql stable security definer set search_path=''
as $$
  select m.role from public.organization_memberships m
  where m.organization_id=p_org and m.user_id=(select auth.uid()) limit 1
$$;
revoke all on function private.org_role(uuid) from public,anon;
grant execute on function private.org_role(uuid) to authenticated;

create or replace function private.can_access_client(p_org uuid,p_client uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.organization_id=p_org and m.user_id=(select auth.uid())
      and (m.role in ('owner','admin','technician') or
        (m.role='client' and exists (
          select 1 from public.client_user_access a
          where a.organization_id=p_org and a.client_id=p_client and a.user_id=(select auth.uid())
        )))
  )
$$;
revoke all on function private.can_access_client(uuid,uuid) from public,anon;
grant execute on function private.can_access_client(uuid,uuid) to authenticated;

create or replace function private.can_access_inspection(p_org uuid,p_inspection uuid)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists (
    select 1 from public.inspections i
    join public.facilities f on f.organization_id=i.organization_id and f.id=i.facility_id
    where i.organization_id=p_org and i.id=p_inspection
      and private.can_access_client(i.organization_id,f.client_id)
  )
$$;
revoke all on function private.can_access_inspection(uuid,uuid) from public,anon;
grant execute on function private.can_access_inspection(uuid,uuid) to authenticated;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path=''
as $$ begin new.updated_at=now(); return new; end $$;
drop trigger if exists inspections_updated_at on public.inspections;
create trigger inspections_updated_at before update on public.inspections
for each row execute function public.set_updated_at();

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.clients enable row level security;
alter table public.client_user_access enable row level security;
alter table public.facilities enable row level security;
alter table public.inspections enable row level security;
alter table public.inspection_evidence enable row level security;
alter table public.inspection_observations enable row level security;
alter table public.inspection_measurements enable row level security;
alter table public.audit_events enable row level security;

create policy org_read_member on public.organizations for select to authenticated
using (created_by=(select auth.uid()) or private.org_role(id) is not null);
create policy org_create_self on public.organizations for insert to authenticated
with check (created_by=(select auth.uid()));

create policy membership_read_self on public.organization_memberships for select to authenticated
using (user_id=(select auth.uid()) or private.org_role(organization_id)='owner');
create policy membership_initial_owner on public.organization_memberships for insert to authenticated
with check (
  (user_id=(select auth.uid()) and role='owner' and exists (
    select 1 from public.organizations o where o.id=organization_id and o.created_by=(select auth.uid())
  ))
  or private.org_role(organization_id)='owner'
);
create policy membership_owner_update on public.organization_memberships for update to authenticated
using (private.org_role(organization_id)='owner')
with check (private.org_role(organization_id)='owner');
create policy membership_owner_delete on public.organization_memberships for delete to authenticated
using (private.org_role(organization_id)='owner' and role<>'owner');

create policy clients_read on public.clients for select to authenticated
using (private.can_access_client(organization_id,id));
create policy clients_insert on public.clients for insert to authenticated
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy clients_update on public.clients for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy clients_delete on public.clients for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy client_access_read on public.client_user_access for select to authenticated
using (user_id=(select auth.uid()) or private.org_role(organization_id) in ('owner','admin'));
create policy client_access_insert on public.client_user_access for insert to authenticated
with check (private.org_role(organization_id) in ('owner','admin'));
create policy client_access_delete on public.client_user_access for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy facilities_read on public.facilities for select to authenticated
using (private.can_access_client(organization_id,client_id));
create policy facilities_insert on public.facilities for insert to authenticated
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy facilities_update on public.facilities for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy facilities_delete on public.facilities for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy inspections_read on public.inspections for select to authenticated
using (private.can_access_inspection(organization_id,id));
create policy inspections_insert on public.inspections for insert to authenticated
with check (created_by=(select auth.uid()) and private.org_role(organization_id) in ('owner','admin','technician'));
create policy inspections_update on public.inspections for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy inspections_delete on public.inspections for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy evidence_read on public.inspection_evidence for select to authenticated
using (private.can_access_inspection(organization_id,inspection_id));
create policy evidence_insert on public.inspection_evidence for insert to authenticated
with check (uploaded_by=(select auth.uid()) and private.org_role(organization_id) in ('owner','admin','technician'));
create policy evidence_update on public.inspection_evidence for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy evidence_delete on public.inspection_evidence for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy observations_read on public.inspection_observations for select to authenticated
using (private.can_access_inspection(organization_id,inspection_id));
create policy observations_insert on public.inspection_observations for insert to authenticated
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy observations_update on public.inspection_observations for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy observations_delete on public.inspection_observations for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy measurements_read on public.inspection_measurements for select to authenticated
using (private.can_access_inspection(organization_id,inspection_id));
create policy measurements_insert on public.inspection_measurements for insert to authenticated
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy measurements_update on public.inspection_measurements for update to authenticated
using (private.org_role(organization_id) in ('owner','admin','technician'))
with check (private.org_role(organization_id) in ('owner','admin','technician'));
create policy measurements_delete on public.inspection_measurements for delete to authenticated
using (private.org_role(organization_id) in ('owner','admin'));

create policy audit_read_admin on public.audit_events for select to authenticated
using (private.org_role(organization_id) in ('owner','admin'));
create policy audit_insert_actor on public.audit_events for insert to authenticated
with check (actor_id=(select auth.uid()) and private.org_role(organization_id) in ('owner','admin','technician'));

-- Create a private Storage bucket separately. Its object policies must validate
-- organization and inspection ownership. Never make evidence storage public.

-- Private evidence bucket. Object names must follow:
-- org/<organization-uuid>/inspections/<inspection-uuid>/<opaque-file-name>
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('rri-evidence','rri-evidence',false,25000000,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set
  public=false,
  file_size_limit=25000000,
  allowed_mime_types=excluded.allowed_mime_types;

create or replace function private.storage_path_access(p_name text,p_write boolean default false)
returns boolean
language plpgsql stable security definer set search_path=''
as $$
declare
  parts text[];
  org_id uuid;
  inspection_id uuid;
begin
  parts:=string_to_array(p_name,'/');
  if array_length(parts,1)<5 or parts[1]<>'org' or parts[3]<>'inspections' then
    return false;
  end if;
  org_id:=parts[2]::uuid;
  inspection_id:=parts[4]::uuid;
  if not private.can_access_inspection(org_id,inspection_id) then
    return false;
  end if;
  if p_write then
    return private.org_role(org_id) in ('owner','admin','technician');
  end if;
  return true;
exception when others then
  return false;
end;
$$;
revoke all on function private.storage_path_access(text,boolean) from public,anon;
grant execute on function private.storage_path_access(text,boolean) to authenticated;

create policy rri_evidence_object_read on storage.objects
for select to authenticated
using (bucket_id='rri-evidence' and private.storage_path_access(name,false));
create policy rri_evidence_object_insert on storage.objects
for insert to authenticated
with check (bucket_id='rri-evidence' and private.storage_path_access(name,true));
create policy rri_evidence_object_update on storage.objects
for update to authenticated
using (bucket_id='rri-evidence' and private.storage_path_access(name,true))
with check (bucket_id='rri-evidence' and private.storage_path_access(name,true));
create or replace function private.storage_path_admin_delete(p_name text)
returns boolean
language plpgsql stable security definer set search_path=''
as $
declare
  parts text[];
  org_id uuid;
  inspection_id uuid;
begin
  parts:=string_to_array(p_name,'/');
  if array_length(parts,1)<5 or parts[1]<>'org' or parts[3]<>'inspections' then
    return false;
  end if;
  org_id:=parts[2]::uuid;
  inspection_id:=parts[4]::uuid;
  return private.can_access_inspection(org_id,inspection_id)
    and private.org_role(org_id) in ('owner','admin');
exception when others then
  return false;
end;
$;
revoke all on function private.storage_path_admin_delete(text) from public,anon;
grant execute on function private.storage_path_admin_delete(text) to authenticated;

create policy rri_evidence_object_delete on storage.objects
for delete to authenticated
using (bucket_id='rri-evidence' and private.storage_path_admin_delete(name));
