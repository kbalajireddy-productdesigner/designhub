"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function NavLink({ href, label, icon: Icon, exact }: { href: string; label: string; icon: LucideIcon; exact: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2 rounded px-2 py-1.5 whitespace-nowrap",
        active ? "bg-surface-muted font-medium text-text" : "text-text-muted hover:bg-surface-muted hover:text-text",
      )}
    >
      <Icon aria-hidden className="size-4" /> {label}
    </Link>
  );
}
