import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  error: { icon: AlertCircle, cls: "border-danger/40 text-danger" },
  success: { icon: CheckCircle2, cls: "border-success/40 text-success" },
  info: { icon: Info, cls: "border-border text-text-muted" },
};

export function Alert({ tone = "info", children }: { tone?: keyof typeof styles; children: React.ReactNode }) {
  const { icon: Icon, cls } = styles[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-[var(--radius-control)] border bg-surface px-3 py-2 text-sm", cls)}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="text-text">{children}</div>
    </div>
  );
}
