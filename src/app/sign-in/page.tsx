import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-xl font-semibold">Sign in to DesignHub</h1>
        <p className="mt-1 mb-6 text-text-muted">Use the email your workspace invited.</p>
        <SignInForm next={next?.startsWith("/") ? next : "/"} oauthError={!!error}
          googleEnabled={process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true"} />
      </Card>
    </main>
  );
}
