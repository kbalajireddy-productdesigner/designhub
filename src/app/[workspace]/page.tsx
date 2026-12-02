import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RoleBadge } from "@/components/ui/role-badge";
import { buttonVariants } from "@/components/ui/button";
import { roleAtLeast } from "@/lib/roles";
import { getWorkspace, requireUser } from "@/lib/workspace";

export const metadata: Metadata = { title: "Home" };

export default async function WorkspaceHome({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace: slug } = await params;
  const { supabase } = await requireUser();
  const { org, role } = await getWorkspace(slug);

  // Real counts, filtered by RLS to what this user may see.
  const [{ count: requestCount, error: reqErr }, members] = await Promise.all([
    supabase.from("design_requests").select("id", { count: "exact", head: true }).eq("org_id", org.id),
    roleAtLeast(role, "requester")
      ? supabase.from("organisation_memberships").select("user_id", { count: "exact", head: true }).eq("org_id", org.id).eq("status", "active")
      : Promise.resolve({ count: null }),
  ]);
  if (reqErr) throw new Error(reqErr.message);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{org.name}</h1>
        <RoleBadge role={role} />
      </header>

      <dl className="grid gap-4 sm:grid-cols-2">
        <Card className="p-4">
          <dt className="text-text-muted">Requests you can see</dt>
          <dd className="mt-1 text-2xl font-semibold">{requestCount ?? 0}</dd>
        </Card>
        {members.count !== null && (
          <Card className="p-4">
            <dt className="text-text-muted">Active members</dt>
            <dd className="mt-1 text-2xl font-semibold">{members.count}</dd>
          </Card>
        )}
      </dl>

      {!requestCount && (
        <EmptyState
          icon={Inbox}
          title="No requests yet"
          body="Submitting design requests isn't available in this build yet. Meanwhile, set up your team so everyone is ready."
          action={roleAtLeast(role, "admin") ? (
            <Link href={`/${org.slug}/settings/members`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Invite your team
            </Link>
          ) : undefined}
        />
      )}
    </div>
  );
}
