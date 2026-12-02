-- Supabase security advisor follow-up (slice 0).
-- 1. RLS helper functions move to a schema the REST API does not expose, so they
--    are no longer callable as /rest/v1/rpc/*. Policies reference functions by
--    OID, so they keep working. Signed-in users still need EXECUTE because
--    policies run as the caller.
-- 2. Trigger functions are not callable by API roles at all.
-- 3. Remaining functions get a fixed search_path.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

alter function public.role_rank(public.org_role) set schema private;
alter function public.org_role_of(uuid) set schema private;
alter function public.is_org_member(uuid, public.org_role) set schema private;
alter function public.is_project_member(uuid) set schema private;
alter function public.can_access_project(uuid, uuid) set schema private;
alter function public.request_visible(uuid, uuid, uuid) set schema private;
alter function public.can_access_request(uuid) set schema private;
alter function public.shares_org_with(uuid) set schema private;
alter function public.log_activity(uuid, text, uuid, text, jsonb) set schema private;

alter function private.role_rank(public.org_role) set search_path = public, private;
alter function private.org_role_of(uuid) set search_path = public, private;
alter function private.is_org_member(uuid, public.org_role) set search_path = public, private;
alter function private.is_project_member(uuid) set search_path = public, private;
alter function private.can_access_project(uuid, uuid) set search_path = public, private;
alter function private.request_visible(uuid, uuid, uuid) set search_path = public, private;
alter function private.can_access_request(uuid) set search_path = public, private;
alter function private.shares_org_with(uuid) set search_path = public, private;
alter function private.log_activity(uuid, text, uuid, text, jsonb) set search_path = public, private;

revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.role_rank(public.org_role), private.org_role_of(uuid),
  private.is_org_member(uuid, public.org_role), private.is_project_member(uuid),
  private.can_access_project(uuid, uuid), private.request_visible(uuid, uuid, uuid),
  private.can_access_request(uuid), private.shares_org_with(uuid)
  to authenticated;
-- log_activity stays callable only by its definer-owned callers.

-- RPCs and triggers that call the helpers resolve them through search_path.
alter function public.create_organisation(text, text, text) set search_path = public, private;
alter function public.accept_invitation(text) set search_path = public, private, extensions;
alter function public.transition_request(uuid, public.request_status, text) set search_path = public, private;
alter function public.protect_last_admin() set search_path = public, private;
alter function public.audit_membership() set search_path = public, private;
alter function public.audit_request_insert() set search_path = public, private;
alter function public.handle_new_user() set search_path = public, private;
alter function public.touch_updated_at() set search_path = public;

-- Trigger functions: never callable through the API.
revoke execute on function public.handle_new_user(), public.protect_last_admin(),
  public.audit_membership(), public.audit_request_insert(), public.touch_updated_at()
  from public, anon, authenticated;
