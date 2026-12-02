import Link from "next/link";
import { Home, LogOut, Users } from "lucide-react";
import { signOut } from "@/app/sign-in/actions";
import { roleAtLeast, type OrgRole } from "@/lib/roles";
import type { Workspace } from "@/lib/workspace";
import { NavLink } from "./nav-link";

/**
 * App shell. Only areas that exist are listed: each later slice adds its own
 * entry (Requests, New request, Library, Insights) when it ships.
 */
export function AppShell({ workspace, role, others, userEmail, children }: {
  workspace: Workspace; role: OrgRole; others: Workspace[]; userEmail: string; children: React.ReactNode;
}) {
  const base = `/${workspace.slug}`;
  const nav = [
    { href: base, label: "Home", icon: Home, exact: true },
    ...(roleAtLeast(role, "requester") ? [{ href: `${base}/settings/members`, label: "Members", icon: Users, exact: false }] : []),
  ];

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="flex shrink-0 flex-col gap-4 border-b border-border bg-surface px-4 py-3 md:sticky md:top-0 md:h-dvh md:w-60 md:border-r md:border-b-0 md:py-5">
        <div className="flex items-center justify-between gap-2 md:flex-col md:items-stretch">
          <div className="min-w-0">
            <p className="truncate font-semibold" title={workspace.name}>{workspace.name}</p>
            <p className="truncate text-xs text-text-muted">{userEmail}</p>
          </div>
          <form action={signOut} className="md:hidden">
            <button type="submit" className="rounded p-2 text-text-muted hover:bg-surface-muted" aria-label="Sign out">
              <LogOut aria-hidden className="size-4" />
            </button>
          </form>
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto md:flex-col">
          {nav.map((item) => <NavLink key={item.href} {...item} />)}
        </nav>
        {others.length > 0 && (
          <div className="hidden md:block">
            <p className="mb-1 px-2 text-xs font-medium text-text-muted">Other workspaces</p>
            <ul className="flex flex-col gap-0.5">
              {others.map((w) => (
                <li key={w.id}>
                  <Link href={`/${w.slug}`} className="block truncate rounded px-2 py-1.5 text-text-muted hover:bg-surface-muted hover:text-text">
                    {w.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <form action={signOut} className="mt-auto hidden md:block">
          <button type="submit" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-text-muted hover:bg-surface-muted hover:text-text">
            <LogOut aria-hidden className="size-4" /> Sign out
          </button>
        </form>
      </aside>
      <main id="main" className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">{children}</main>
    </div>
  );
}
