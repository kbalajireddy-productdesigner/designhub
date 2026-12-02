export const ORG_ROLES = ["guest", "requester", "designer", "manager", "admin"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const ROLE_LABELS: Record<OrgRole, string> = {
  guest: "Client guest",
  requester: "Requester",
  designer: "Designer",
  manager: "Design manager",
  admin: "Admin",
};

/** Mirrors public.role_rank in SQL. UI hints only; the database enforces access. */
export function roleAtLeast(role: OrgRole | null | undefined, min: OrgRole): boolean {
  if (!role) return false;
  return ORG_ROLES.indexOf(role) >= ORG_ROLES.indexOf(min);
}
