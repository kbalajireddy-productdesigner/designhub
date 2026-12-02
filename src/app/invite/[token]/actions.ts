"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/workspace";

export type JoinState = { error?: string };

export async function acceptInvite(_: JoinState, form: FormData): Promise<JoinState> {
  const token = String(form.get("token") ?? "");
  const { supabase, user } = await requireUser();
  const { data: orgId, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error || !orgId) {
    return {
      error: error?.code === "42501"
        ? `This invitation was sent to a different email address than ${user.email}. Sign in with the invited address.`
        : "This invitation has expired or was already used. Ask the person who invited you for a new link.",
    };
  }
  const { data: org } = await supabase.from("organisations").select("slug").eq("id", orgId).single();
  redirect(org ? `/${org.slug}` : "/");
}
