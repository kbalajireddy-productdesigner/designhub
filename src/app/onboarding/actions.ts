"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/workspace";

export type CreateWorkspaceState = { errors?: Partial<Record<"name" | "slug" | "prefix" | "form", string>> };

const schema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters.").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,47}$/, "Use 2–48 lowercase letters, numbers or hyphens."),
  prefix: z.string().trim().toUpperCase().regex(/^[A-Z]{2,6}$/, "Use 2–6 letters, such as MKT."),
});

export async function createWorkspace(_: CreateWorkspaceState, form: FormData): Promise<CreateWorkspaceState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const f = parsed.error.flatten().fieldErrors;
    return { errors: { name: f.name?.[0], slug: f.slug?.[0], prefix: f.prefix?.[0] } };
  }
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("create_organisation", {
    p_name: parsed.data.name, p_slug: parsed.data.slug, p_prefix: parsed.data.prefix,
  });
  if (error) {
    if (error.code === "23505") return { errors: { slug: "That address is taken. Try another." } };
    return { errors: { form: "The workspace couldn't be created. Try again." } };
  }
  redirect(`/${parsed.data.slug}`);
}
