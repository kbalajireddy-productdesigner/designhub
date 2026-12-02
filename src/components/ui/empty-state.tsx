import type { LucideIcon } from "lucide-react";

export function EmptyState({ icon: Icon, title, body, action }: {
  icon: LucideIcon; title: string; body: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-border px-6 py-12 text-center">
      <Icon aria-hidden className="size-6 text-text-muted" />
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="max-w-sm text-text-muted">{body}</p>
      {action}
    </div>
  );
}
