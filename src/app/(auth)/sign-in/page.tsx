import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/context";
import { AuthForm } from "@/components/auth/AuthForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  // Already signed in: there is nothing to do on this page.
  if (await getActor()) redirect("/");

  return (
    <>
      <h1 className="text-[1.75rem] leading-tight">Welcome back</h1>
      <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
        Sign in to see your basket, your orders and your lane.
      </p>

      <div className="mt-7">
        {/* useSearchParams needs a boundary during prerender. */}
        <Suspense fallback={<div className="skeleton h-72 w-full" />}>
          <AuthForm mode="sign-in" />
        </Suspense>
      </div>
    </>
  );
}
