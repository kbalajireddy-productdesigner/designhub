import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { RoleBadge } from "@/components/ui/role-badge";
import { roleAtLeast, type OrgRole } from "@/lib/roles";
import { getWorkspace, requireUser } from "@/lib/workspace";
import { InviteForm, RemoveButton, RevokeButton, RoleSelect } from "./member-forms";

export const metadata: Metadata = { title: "Members" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function MembersPage({ params }: { params: Promise<{ workspace: string }> }) {
  const { workspace: slug } = await params;
  const { supabase, user } = await requireUser();
  const { org, role } = await getWorkspace(slug);
  if (!roleAtLeast(role, "requester")) notFound();
  const isAdmin = role === "admin";

  const [members, invites] = await Promise.all([
    supabase.from("organisation_memberships")
      .select("user_id, role, status, created_at, profiles!inner(full_name, email)")
      .eq("org_id", org.id).order("created_at"),
    isAdmin
      ? supabase.from("invitations").select("id, email, role, expires_at")
          .eq("org_id", org.id).is("accepted_at", null).gt("expires_at", new Date().toISOString()).order("created_at")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (members.error) throw new Error(members.error.message);
  if (invites.error) throw new Error(invites.error.message);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold">Members</h1>
        <p className="mt-1 text-text-muted">
          {isAdmin ? "Invite people and set what they can do." : "People in this workspace. Only admins can change roles."}
        </p>
      </header>

      {isAdmin && (
        <Card className="p-4">
          <h2 className="mb-3 font-semibold">Invite someone</h2>
          <InviteForm slug={slug} />
        </Card>
      )}

      <Card>
        <ul className="divide-y divide-border">
          {members.data.map((m) => {
            const p = m.profiles as unknown as { full_name: string; email: string };
            const name = p.full_name || p.email;
            const self = m.user_id === user.id;
            return (
              <li key={m.user_id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium">{name}{self && <span className="text-text-muted"> (you)</span>}</p>
                  <p className="truncate text-xs text-text-muted">{p.email} · joined {dateFmt.format(new Date(m.created_at))}</p>
                </div>
                <div className="flex items-center gap-2">
                  {isAdmin && m.role !== "guest" ? (
                    <>
                      <RoleSelect slug={slug} userId={m.user_id} role={m.role as OrgRole} name={name} />
                      {!self && <RemoveButton slug={slug} userId={m.user_id} name={name} />}
                    </>
                  ) : (
                    <RoleBadge role={m.role as OrgRole} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {isAdmin && invites.data.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Pending invitations</h2>
          <Card>
            <ul className="divide-y divide-border">
              {invites.data.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="truncate">{i.email}</p>
                    <p className="text-xs text-text-muted">expires {dateFmt.format(new Date(i.expires_at))}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <RoleBadge role={i.role as OrgRole} />
                    <RevokeButton slug={slug} id={i.id} email={i.email} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
