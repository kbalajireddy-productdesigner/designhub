"use client";

import { useActionState, useState } from "react";
import { Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { ROLE_LABELS, type OrgRole } from "@/lib/roles";
import {
  changeRole, inviteMember, removeMember, revokeInvitation,
  type InviteState, type RowState,
} from "./actions";

const INVITABLE: OrgRole[] = ["requester", "designer", "manager", "admin"];

export function InviteForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember.bind(null, slug), {});
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field id="invite-email" label="Email">
            <Input id="invite-email" name="email" type="email" required autoComplete="off" />
          </Field>
        </div>
        <Field id="invite-role" label="Role">
          <Select id="invite-role" name="role" defaultValue="requester">
            {INVITABLE.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </Select>
        </Field>
        <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create invitation"}</Button>
      </form>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.link && (
        <Alert tone="success">
          <p>Invitation created for <strong>{state.email}</strong>. Email sending isn&apos;t set up yet, so send them this link yourself. It works once, for that address, for 7 days. It won&apos;t be shown again.</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-surface-muted px-2 py-1 text-xs">{state.link}</code>
            <Button type="button" size="sm" variant="secondary"
              onClick={async () => { await navigator.clipboard.writeText(state.link!); setCopied(true); }}>
              {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
        </Alert>
      )}
    </div>
  );
}

export function RoleSelect({ slug, userId, role, name }: { slug: string; userId: string; role: OrgRole; name: string }) {
  const [state, action, pending] = useActionState<RowState, FormData>(changeRole.bind(null, slug, userId), {});
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor={`role-${userId}`}>Role for {name}</label>
        <Select id={`role-${userId}`} name="role" defaultValue={role}>
          {INVITABLE.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </div>
      {state.error && <p className="text-xs text-danger" role="alert">{state.error}</p>}
    </form>
  );
}

export function RemoveButton({ slug, userId, name }: { slug: string; userId: string; name: string }) {
  const [state, action, pending] = useActionState<RowState>(removeMember.bind(null, slug, userId), {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming)
    return <Button size="sm" variant="ghost" onClick={() => setConfirming(true)}>Remove</Button>;
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <div className="flex gap-1">
        <Button type="submit" size="sm" variant="danger" disabled={pending} aria-label={`Confirm removing ${name}`}>
          {pending ? "Removing…" : "Confirm"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
      </div>
      {state.error && <p className="text-xs text-danger" role="alert">{state.error}</p>}
    </form>
  );
}

export function RevokeButton({ slug, id, email }: { slug: string; id: string; email: string }) {
  const [state, action, pending] = useActionState<RowState>(revokeInvitation.bind(null, slug, id), {});
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <Button type="submit" size="sm" variant="ghost" disabled={pending} aria-label={`Revoke invitation for ${email}`}>
        {pending ? "Revoking…" : "Revoke"}
      </Button>
      {state.error && <p className="text-xs text-danger" role="alert">{state.error}</p>}
    </form>
  );
}
