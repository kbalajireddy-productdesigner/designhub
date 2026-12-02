import { AppShell } from "@/components/shell/app-shell";
import { getWorkspace, listMyWorkspaces, requireUser } from "@/lib/workspace";

export default async function WorkspaceLayout({ children, params }: {
  children: React.ReactNode; params: Promise<{ workspace: string }>;
}) {
  const { workspace: slug } = await params;
  const { user } = await requireUser();
  const current = await getWorkspace(slug);
  const all = await listMyWorkspaces();
  return (
    <AppShell
      workspace={current.org}
      role={current.role}
      others={all.filter((w) => w.org.id !== current.org.id).map((w) => w.org)}
      userEmail={user.email ?? ""}
    >
      {children}
    </AppShell>
  );
}
