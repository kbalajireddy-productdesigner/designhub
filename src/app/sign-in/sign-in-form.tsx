"use client";

import { useActionState } from "react";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/alert";
import { sendMagicLink, signInWithGoogle, type SignInState } from "./actions";

export function SignInForm({ next, oauthError, googleEnabled }: { next: string; oauthError: boolean; googleEnabled: boolean }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(sendMagicLink, {});

  if (state.sent) {
    return (
      <Alert tone="success">
        Check <strong>{state.sent}</strong> for a sign-in link. It expires in one hour.
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {oauthError && <Alert tone="error">Google sign-in didn&apos;t complete. Try again or use email.</Alert>}
      {googleEnabled && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="secondary" className="w-full">Continue with Google</Button>
          </form>
          <div className="flex items-center gap-3 text-xs text-text-muted">
            <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <form action={action} className="flex flex-col gap-3" noValidate>
        <input type="hidden" name="next" value={next} />
        <Field id="email" label="Work email" error={state.error}>
          <Input id="email" name="email" type="email" autoComplete="email" required
            aria-invalid={!!state.error} aria-describedby={state.error ? "email-error" : undefined} />
        </Field>
        <Button type="submit" disabled={pending}>
          <Mail aria-hidden className="size-4" />
          {pending ? "Sending link…" : "Email me a sign-in link"}
        </Button>
      </form>
    </div>
  );
}
