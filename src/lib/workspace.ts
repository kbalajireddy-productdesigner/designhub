import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/roles";

export type Workspace = { id: string; name: string; slug: string; request_prefix: string };

export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");
  return { supabase, user };
});

/** Workspaces the user belongs to. RLS returns only their own memberships' orgs. */
export const listMyWorkspaces = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("organisation_memberships")
    .select("role, organisations!inner(id, name, slug, request_prefix)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((m) => ({
    role: m.role as OrgRole,
    org: m.organisations as unknown as Workspace,
  }));
});

/** Resolve the workspace in the URL. Not a member = 404, so slugs of other tenants are not confirmed. */
export const getWorkspace = cache(async (slug: string) => {
  const memberships = await listMyWorkspaces();
  const match = memberships.find((m) => m.org.slug === slug);
  if (!match) notFound();
  return match;
});
