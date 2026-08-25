import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/context";
import { AuthForm } from "@/components/auth/AuthForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUpPage() {
  if (await getActor()) redirect("/");

  return (
    <>
      <h1 className="text-[1.75rem] leading-tight">Join your lane</h1>
      <p className="mt-1.5 text-sm" style={{ color: "var(--ink-muted)" }}>
        One account to order from every shop nearby — or to open one of your own.
      </p>

      <div className="mt-7">
        <Suspense fallback={<div className="skeleton h-96 w-full" />}>
          <AuthForm mode="sign-up" />
        </Suspense>
      </div>
    </>
  );
}
