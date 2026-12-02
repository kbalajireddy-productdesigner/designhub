"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { createWorkspace, type CreateWorkspaceState } from "./actions";

const toSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);

export function CreateWorkspaceForm() {
  const [state, action, pending] = useActionState<CreateWorkspaceState, FormData>(createWorkspace, {});
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const e = state.errors ?? {};

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {e.form && <Alert tone="error">{e.form}</Alert>}
      <Field id="name" label="Workspace name" hint="Usually your design team or agency." error={e.name}>
        <Input id="name" name="name" required value={name} aria-invalid={!!e.name}
          onChange={(ev) => { setName(ev.target.value); if (!slugEdited) setSlug(toSlug(ev.target.value)); }} />
      </Field>
      <Field id="slug" label="Web address" hint={`designhub.app/${slug || "your-team"}`} error={e.slug}>
        <Input id="slug" name="slug" required value={slug} aria-invalid={!!e.slug}
          onChange={(ev) => { setSlug(ev.target.value); setSlugEdited(true); }} />
      </Field>
      <Field id="prefix" label="Request number prefix" hint="Requests will be numbered like MKT-0001." error={e.prefix}>
        <Input id="prefix" name="prefix" required defaultValue="REQ" maxLength={6} className="w-28 uppercase" aria-invalid={!!e.prefix} />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create workspace"}</Button>
    </form>
  );
}
