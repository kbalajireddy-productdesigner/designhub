import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/workspace";
import { JoinForm } from "./join-form";

export const metadata: Metadata = { title: "Join workspace" };

/** Accepting is a deliberate POST, so link previews and prefetching never consume the invite. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { user } = await requireUser();
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-xl font-semibold">You&apos;ve been invited to DesignHub</h1>
        <p className="mt-1 mb-6 text-text-muted">You&apos;re signed in as {user.email}. The invitation must match this address.</p>
        <JoinForm token={token} />
      </Card>
    </main>
  );
}
