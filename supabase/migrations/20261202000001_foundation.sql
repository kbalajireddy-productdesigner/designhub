-- DesignHub slice 0: tenancy, roles, requests core, status transitions, activity log.
-- Isolation model (planning pack D1): tenant = the design team's workspace (organisation).
-- Clients are guest members of that workspace with project-scoped access only.
-- Every tenant row carries org_id; children reference parents through composite
-- (org_id, id) foreign keys so a row can never point at another tenant's parent.

------------------------------------------------------------------------------
-- Types
------------------------------------------------------------------------------
create type public.org_role as enum ('guest', 'requester', 'designer', 'manager', 'admin');
create type public.project_role as enum ('viewer', 'contributor', 'approver');
create type public.membership_status as enum ('active', 'suspended');
create type public.request_status as enum (
  'draft', 'submitted', 'needs_clarification', 'accepted',
  'in_progress', 'in_review', 'completed', 'cancelled'
);
create type public.request_priority as enum ('low', 'normal', 'high', 'urgent');
create type public.request_category as enum (
  'ui_ux', 'website', 'mobile_app', 'dashboard', 'branding', 'social_media',
  'marketing', 'presentation', 'illustration', 'infographic', 'video_motion',
  'print', 'other'
);

-- Role ordering used by permission checks. Guest is lowest and is never
-- treated as an ordinary member.
create function public.role_rank(r public.org_role) returns int
language sql immutable as $$
  select case r
    when 'guest' then 0 when 'requester' then 1 when 'designer' then 2
    when 'manager' then 3 when 'admin' then 4 end
$$;

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,47}$'),
  request_prefix text not null default 'REQ' check (request_prefix ~ '^[A-Z]{2,6}$'),
  next_request_number int not null default 1,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 120),
  email text not null default '',
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.organisation_memberships (
  org_id uuid not null references public.organisations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null,
  status public.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.organisation_memberships (user_id);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  kind text not null check (kind in ('team', 'department')),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, kind, name)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  client_name text check (length(client_name) <= 160),
  archived boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, id)
);

create table public.project_memberships (
  org_id uuid not null,
  project_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_role public.project_role not null default 'contributor',
  created_at timestamptz not null default now(),
  primary key (project_id, user_id),
  foreign key (org_id, project_id) references public.projects (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.organisation_memberships (org_id, user_id) on delete cascade
);
create index on public.project_memberships (user_id, org_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null,
  project_id uuid,
  token_hash text not null unique,
  invited_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (org_id, project_id) references public.projects (org_id, id) on delete cascade,
  -- Guests are only ever invited into a project.
  check (role <> 'guest' or project_id is not null)
);

create table public.design_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations (id) on delete cascade,
  project_id uuid,
  number text,
  title text not null check (length(trim(title)) between 1 and 200),
  category public.request_category,
  priority public.request_priority not null default 'normal',
  status public.request_status not null default 'draft',
  due_at timestamptz,
  requester_id uuid not null references public.profiles (id),
  group_id uuid,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, number),
  foreign key (org_id, project_id) references public.projects (org_id, id),
  foreign key (org_id, group_id) references public.groups (org_id, id)
);
create index on public.design_requests (org_id, status, due_at);
create index on public.design_requests (org_id, requester_id);
create index on public.design_requests (org_id, project_id);

-- Allowed lifecycle transitions (planning pack, PRD: 9 states).
-- actor: owner = the requester; any other value is a minimum org role.
create table public.request_transitions (
  from_status public.request_status not null,
  to_status public.request_status not null,
  actor text not null check (actor in ('owner', 'designer', 'manager', 'owner_or_manager')),
  reason_required boolean not null default false,
  primary key (from_status, to_status)
);
insert into public.request_transitions values
  ('draft', 'submitted', 'owner', false),
  ('submitted', 'needs_clarification', 'manager', true),
  ('needs_clarification', 'submitted', 'owner', false),
  ('submitted', 'accepted', 'manager', false),
  ('accepted', 'in_progress', 'designer', false),
  ('in_progress', 'in_review', 'designer', false),
  ('in_review', 'in_progress', 'designer', false),
  ('in_review', 'completed', 'manager', false),
  ('completed', 'in_progress', 'manager', true),   -- reopen
  ('cancelled', 'submitted', 'manager', true),     -- reopen
  ('draft', 'cancelled', 'owner_or_manager', false),
  ('submitted', 'cancelled', 'owner_or_manager', true),
  ('needs_clarification', 'cancelled', 'owner_or_manager', true),
  ('accepted', 'cancelled', 'manager', true),
  ('in_progress', 'cancelled', 'manager', true),
  ('in_review', 'cancelled', 'manager', true);

create table public.request_status_history (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  request_id uuid not null,
  from_status public.request_status,
  to_status public.request_status not null,
  actor_id uuid references public.profiles (id),
  reason text,
  at timestamptz not null default now(),
  foreign key (org_id, request_id) references public.design_requests (org_id, id) on delete cascade
);
create index on public.request_status_history (org_id, request_id, at);

create table public.activity_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organisations (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  data jsonb not null default '{}',
  at timestamptz not null default now()
);
create index on public.activity_logs (org_id, entity_type, entity_id, at desc);

------------------------------------------------------------------------------
-- Access helpers. SECURITY DEFINER so policies can consult memberships
-- without recursive RLS evaluation. search_path pinned.
------------------------------------------------------------------------------
create function public.org_role_of(p_org uuid) returns public.org_role
language sql stable security definer set search_path = public as $$
  select role from organisation_memberships
  where org_id = p_org and user_id = auth.uid() and status = 'active'
$$;

create function public.is_org_member(p_org uuid, p_min public.org_role) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(role_rank(org_role_of(p_org)) >= role_rank(p_min), false)
$$;

create function public.is_project_member(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_memberships pm
    join organisation_memberships om on om.org_id = pm.org_id and om.user_id = pm.user_id
    where pm.project_id = p_project and pm.user_id = auth.uid() and om.status = 'active'
  )
$$;

create function public.can_access_project(p_org uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_org_member(p_org, 'requester') or is_project_member(p_project)
$$;

-- Designers and above see every request in their org. Requesters see their own
-- and those in projects they belong to. Guests see only their projects' requests.
-- Evaluated on row values so it also works for rows being inserted/updated.
create function public.request_visible(p_org uuid, p_requester uuid, p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_org_member(p_org, 'designer')
    or (p_requester = auth.uid() and is_org_member(p_org, 'guest'))
    or (p_project is not null and is_project_member(p_project))
$$;

create function public.can_access_request(p_request uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from design_requests r
    where r.id = p_request and request_visible(r.org_id, r.requester_id, r.project_id)
  )
$$;

create function public.shares_org_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid()
  or exists (  -- members (not guests) see everyone in their orgs
    select 1 from organisation_memberships me
    join organisation_memberships them on them.org_id = me.org_id
    where me.user_id = auth.uid() and me.status = 'active'
      and role_rank(me.role) >= role_rank('requester') and them.user_id = p_user
  )
  or exists (  -- guests see people on their projects only
    select 1 from project_memberships mine
    join project_memberships theirs on theirs.project_id = mine.project_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user
  )
$$;

------------------------------------------------------------------------------
-- Activity log writer (only callable from definer functions / triggers)
------------------------------------------------------------------------------
create function public.log_activity(p_org uuid, p_type text, p_id uuid, p_action text, p_data jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into activity_logs (org_id, actor_id, entity_type, entity_id, action, data)
  values (p_org, auth.uid(), p_type, p_id, p_action, coalesce(p_data, '{}'))
$$;
revoke execute on function public.log_activity(uuid, text, uuid, text, jsonb) from public, anon, authenticated;

------------------------------------------------------------------------------
-- Triggers
------------------------------------------------------------------------------
-- Profile row for every new auth user.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- An org must always keep at least one active admin.
create function public.protect_last_admin() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid := coalesce(old.org_id, new.org_id);
begin
  if old.role = 'admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'admin' or new.status <> 'active')
     and not exists (
       select 1 from organisation_memberships
       where org_id = v_org and role = 'admin' and status = 'active' and user_id <> old.user_id)
     and exists (select 1 from organisations where id = v_org) then
    raise exception 'An organisation must keep at least one active admin' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger protect_last_admin before update or delete on public.organisation_memberships
  for each row execute function public.protect_last_admin();

-- Membership changes are audited.
create function public.audit_membership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(coalesce(new.org_id, old.org_id), 'membership', coalesce(new.user_id, old.user_id),
    lower(tg_op), jsonb_build_object('role', coalesce(new.role, old.role), 'old_role', old.role));
  return coalesce(new, old);
end $$;
create trigger audit_membership after insert or update or delete on public.organisation_memberships
  for each row execute function public.audit_membership();

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger touch_design_requests before update on public.design_requests
  for each row execute function public.touch_updated_at();

-- Request creation is logged.
create function public.audit_request_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform log_activity(new.org_id, 'request', new.id, 'created', jsonb_build_object('title', new.title));
  return new;
end $$;
create trigger audit_request_insert after insert on public.design_requests
  for each row execute function public.audit_request_insert();

------------------------------------------------------------------------------
-- RPCs
------------------------------------------------------------------------------
-- Create a workspace; the caller becomes its first admin.
create function public.create_organisation(p_name text, p_slug text, p_prefix text default 'REQ')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  insert into organisations (name, slug, request_prefix) values (p_name, p_slug, upper(p_prefix))
  returning id into v_org;
  insert into organisation_memberships (org_id, user_id, role) values (v_org, auth.uid(), 'admin');
  perform log_activity(v_org, 'organisation', v_org, 'created', jsonb_build_object('name', p_name));
  return v_org;
end $$;

-- Accept an invitation by its raw token (only the hash is stored).
create function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_inv invitations; v_email text;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select * into v_inv from invitations
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') for update;
  if not found or v_inv.accepted_at is not null or v_inv.expires_at < now() then
    raise exception 'Invitation is invalid or expired' using errcode = 'P0002';
  end if;
  select email into v_email from auth.users where id = auth.uid();
  if lower(v_email) <> lower(v_inv.email) then
    raise exception 'Invitation was sent to a different email address' using errcode = '42501';
  end if;
  insert into organisation_memberships (org_id, user_id, role)
  values (v_inv.org_id, auth.uid(), v_inv.role)
  on conflict (org_id, user_id) do nothing;
  if v_inv.project_id is not null then
    insert into project_memberships (org_id, project_id, user_id)
    values (v_inv.org_id, v_inv.project_id, auth.uid()) on conflict do nothing;
  end if;
  update invitations set accepted_at = now() where id = v_inv.id;
  return v_inv.org_id;
end $$;

-- The only way to change a request's status. Checks the transition table and
-- the actor, assigns the request number on first submit, writes history and
-- the activity log in the same transaction.
create function public.transition_request(p_request uuid, p_to public.request_status, p_reason text default null)
returns public.design_requests
language plpgsql security definer set search_path = public as $$
declare r design_requests; t request_transitions; v_ok boolean; v_num int;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '28000'; end if;
  select * into r from design_requests where id = p_request for update;
  if not found or not can_access_request(p_request) then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  select * into t from request_transitions where from_status = r.status and to_status = p_to;
  if not found then
    raise exception 'Cannot move a request from % to %', r.status, p_to using errcode = 'P0001';
  end if;
  v_ok := case t.actor
    when 'owner' then r.requester_id = auth.uid()
    when 'designer' then is_org_member(r.org_id, 'designer')
    when 'manager' then is_org_member(r.org_id, 'manager')
    when 'owner_or_manager' then r.requester_id = auth.uid() or is_org_member(r.org_id, 'manager')
  end;
  if not v_ok then raise exception 'Not allowed' using errcode = '42501'; end if;
  if t.reason_required and coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required for this change' using errcode = '22023';
  end if;

  if r.number is null and p_to = 'submitted' then
    update organisations set next_request_number = next_request_number + 1
     where id = r.org_id returning next_request_number - 1 into v_num;
    r.number := (select request_prefix from organisations where id = r.org_id) || '-' || lpad(v_num::text, 4, '0');
  end if;

  update design_requests set
    status = p_to,
    number = r.number,
    submitted_at = case when p_to = 'submitted' and submitted_at is null then now() else submitted_at end,
    completed_at = case when p_to = 'completed' then now() when p_to <> 'completed' then null end
  where id = p_request returning * into r;

  insert into request_status_history (org_id, request_id, from_status, to_status, actor_id, reason)
  values (r.org_id, r.id, t.from_status, p_to, auth.uid(), nullif(trim(p_reason), ''));
  perform log_activity(r.org_id, 'request', r.id, 'status_changed',
    jsonb_build_object('from', t.from_status, 'to', p_to, 'reason', nullif(trim(p_reason), '')));
  return r;
end $$;

------------------------------------------------------------------------------
-- Row level security
------------------------------------------------------------------------------
alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.organisation_memberships enable row level security;
alter table public.groups enable row level security;
alter table public.projects enable row level security;
alter table public.project_memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.design_requests enable row level security;
alter table public.request_transitions enable row level security;
alter table public.request_status_history enable row level security;
alter table public.activity_logs enable row level security;

-- organisations: members read; admins rename. Created only through RPC.
create policy org_select on public.organisations for select to authenticated
  using (is_org_member(id, 'guest'));
create policy org_update on public.organisations for update to authenticated
  using (is_org_member(id, 'admin')) with check (is_org_member(id, 'admin'));

-- profiles
create policy profile_select on public.profiles for select to authenticated
  using (shares_org_with(id));
create policy profile_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- memberships: members read their org's roster; guests read only their own row.
create policy mem_select on public.organisation_memberships for select to authenticated
  using (user_id = auth.uid() or is_org_member(org_id, 'requester'));
create policy mem_admin_insert on public.organisation_memberships for insert to authenticated
  with check (is_org_member(org_id, 'admin'));
create policy mem_admin_update on public.organisation_memberships for update to authenticated
  using (is_org_member(org_id, 'admin')) with check (is_org_member(org_id, 'admin'));
create policy mem_admin_delete on public.organisation_memberships for delete to authenticated
  using (is_org_member(org_id, 'admin'));

-- groups
create policy groups_select on public.groups for select to authenticated
  using (is_org_member(org_id, 'requester'));
create policy groups_write on public.groups for all to authenticated
  using (is_org_member(org_id, 'manager')) with check (is_org_member(org_id, 'manager'));

-- projects
create policy projects_select on public.projects for select to authenticated
  using (can_access_project(org_id, id));
create policy projects_write on public.projects for all to authenticated
  using (is_org_member(org_id, 'manager')) with check (is_org_member(org_id, 'manager'));

-- project memberships
create policy pm_select on public.project_memberships for select to authenticated
  using (can_access_project(org_id, project_id));
create policy pm_write on public.project_memberships for all to authenticated
  using (is_org_member(org_id, 'manager')) with check (is_org_member(org_id, 'manager'));

-- invitations: admins only (accepting goes through accept_invitation)
create policy inv_admin on public.invitations for all to authenticated
  using (is_org_member(org_id, 'admin')) with check (is_org_member(org_id, 'admin'));

-- requests
create policy req_select on public.design_requests for select to authenticated
  using (request_visible(org_id, requester_id, project_id));
create policy req_insert on public.design_requests for insert to authenticated
  with check (
    requester_id = auth.uid() and status = 'draft' and number is null
    and (is_org_member(org_id, 'requester')
         or (project_id is not null and is_project_member(project_id)))
  );
-- Content edits: the requester while in draft or needs_clarification; managers any time.
create policy req_update on public.design_requests for update to authenticated
  using ((requester_id = auth.uid() and status in ('draft', 'needs_clarification'))
         or is_org_member(org_id, 'manager'))
  with check (request_visible(org_id, requester_id, project_id));
create policy req_delete_draft on public.design_requests for delete to authenticated
  using (requester_id = auth.uid() and status = 'draft');

create policy transitions_read on public.request_transitions for select to authenticated using (true);

create policy history_select on public.request_status_history for select to authenticated
  using (can_access_request(request_id));

create policy activity_select on public.activity_logs for select to authenticated
  using (is_org_member(org_id, 'manager')
         or (entity_type = 'request' and can_access_request(entity_id)));

------------------------------------------------------------------------------
-- Privileges. Status, number and tenancy columns are never writable directly.
------------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.request_transitions, public.request_status_history,
  public.activity_logs from authenticated;
revoke insert, delete on public.organisations, public.profiles from authenticated;
revoke update on public.design_requests from authenticated;
grant update (title, category, priority, due_at, project_id, group_id) on public.design_requests to authenticated;
revoke update on public.organisations from authenticated;
grant update (name) on public.organisations to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
revoke update on public.organisation_memberships from authenticated;
grant update (role, status) on public.organisation_memberships to authenticated;
revoke execute on all functions in schema public from public, anon;
