import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/workspace";
import { CreateWorkspaceForm } from "./create-workspace-form";

export const metadata: Metadata = { title: "Create a workspace" };

export default async function OnboardingPage() {
  await requireUser();
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md p-6">
        <h1 className="text-xl font-semibold">Create your workspace</h1>
        <p className="mt-1 mb-6 text-text-muted">
          You&apos;ll be its admin. If a colleague already set one up, ask them for an invitation link instead.
        </p>
        <CreateWorkspaceForm />
      </Card>
    </main>
  );
}
