"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { newInviteToken } from "@/lib/invite-token";
import { getWorkspace, requireUser } from "@/lib/workspace";

const memberRoles = ["requester", "designer", "manager", "admin"] as const;

export type InviteState = { error?: string; link?: string; email?: string };
export type RowState = { error?: string };

/** Permission is enforced by RLS; these checks only produce clearer messages. */
async function adminContext(slug: string) {
  const { supabase, user } = await requireUser();
  const ws = await getWorkspace(slug);
  return { supabase, user, ws, isAdmin: ws.role === "admin" };
}

export async function inviteMember(slug: string, _: InviteState, form: FormData): Promise<InviteState> {
  const parsed = z.object({
    email: z.string().trim().toLowerCase().email(),
    role: z.enum(memberRoles),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a valid email and pick a role." };
  const { supabase, user, ws, isAdmin } = await adminContext(slug);
  if (!isAdmin) return { error: "Only admins can invite people." };

  const { token, hash } = newInviteToken();
  const { error } = await supabase.from("invitations").insert({
    org_id: ws.org.id, email: parsed.data.email, role: parsed.data.role, token_hash: hash, invited_by: user.id,
  });
  if (error) return { error: "The invitation couldn't be created. Try again." };

  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  revalidatePath(`/${slug}/settings/members`);
  return { link: `${origin}/invite/${token}`, email: parsed.data.email };
}

export async function changeRole(slug: string, userId: string, _: RowState, form: FormData): Promise<RowState> {
  const role = z.enum(memberRoles).safeParse(form.get("role"));
  if (!role.success) return { error: "Pick a role." };
  const { supabase, ws, isAdmin } = await adminContext(slug);
  if (!isAdmin) return { error: "Only admins can change roles." };
  const { data, error } = await supabase.from("organisation_memberships")
    .update({ role: role.data }).eq("org_id", ws.org.id).eq("user_id", userId).select("user_id");
  if (error) return { error: error.message.includes("at least one active admin") ? "The workspace needs at least one admin." : "Role couldn't be changed." };
  if (!data?.length) return { error: "Role couldn't be changed." };
  revalidatePath(`/${slug}/settings/members`);
  return {};
}

export async function removeMember(slug: string, userId: string, _: RowState): Promise<RowState> {
  const { supabase, ws, isAdmin } = await adminContext(slug);
  if (!isAdmin) return { error: "Only admins can remove people." };
  const { data, error } = await supabase.from("organisation_memberships")
    .delete().eq("org_id", ws.org.id).eq("user_id", userId).select("user_id");
  if (error) return { error: error.message.includes("at least one active admin") ? "You can't remove the last admin." : "Couldn't remove this person." };
  if (!data?.length) return { error: "Couldn't remove this person." };
  revalidatePath(`/${slug}/settings/members`);
  return {};
}

export async function revokeInvitation(slug: string, id: string, _: RowState): Promise<RowState> {
  const { supabase, ws, isAdmin } = await adminContext(slug);
  if (!isAdmin) return { error: "Only admins can revoke invitations." };
  const { error } = await supabase.from("invitations").delete().eq("org_id", ws.org.id).eq("id", id);
  if (error) return { error: "Couldn't revoke the invitation." };
  revalidatePath(`/${slug}/settings/members`);
  return {};
}
