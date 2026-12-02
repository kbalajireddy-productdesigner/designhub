"use client";

import { Button } from "@/components/ui/button";

export default function WorkspaceError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center" role="alert">
      <h1 className="text-lg font-semibold">Something went wrong loading this page</h1>
      <p className="text-text-muted">Your data is safe. Try again, and if it keeps happening, tell your admin.</p>
      <Button variant="secondary" onClick={reset}>Try again</Button>
    </div>
  );
}
