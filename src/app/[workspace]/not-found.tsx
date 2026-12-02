import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function WorkspaceNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold">Workspace not found</h1>
      <p className="max-w-sm text-text-muted">It doesn&apos;t exist, or you aren&apos;t a member. Ask its admin for an invitation.</p>
      <Link href="/" className={buttonVariants({ variant: "secondary" })}>Go to your workspaces</Link>
    </main>
  );
}
