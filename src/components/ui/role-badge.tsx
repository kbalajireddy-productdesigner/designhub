import type { OrgRole } from "@/lib/roles";
import { ROLE_LABELS } from "@/lib/roles";

export function RoleBadge({ role }: { role: OrgRole }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-surface-muted px-2 py-0.5 text-xs font-medium text-text">
      {ROLE_LABELS[role]}
    </span>
  );
}
