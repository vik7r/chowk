"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";

type Mode = "sign-in" | "sign-up";

type FieldErrors = Record<string, string>;

/**
 * Sign in and registration, one component.
 *
 * The two forms differ by three fields and one endpoint, and keeping them
 * together is what stops the pair from drifting apart in styling and error
 * handling — which is exactly where auth screens usually rot.
 */
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const presetRole = params.get("role") === "RETAILER" ? "RETAILER" : "CUSTOMER";

  const [role, setRole] = useState<"CUSTOMER" | "RETAILER">(presetRole);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    setFieldErrors({});

    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const payload =
      mode === "sign-in"
        ? { email: data.email, password: data.password }
        : {
            name: data.name,
            email: data.email,
            password: data.password,
            role,
            ...(data.phone ? { phone: data.phone } : {}),
          };

    const response = await fetch(`/api/auth/${mode === "sign-in" ? "login" : "register"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const body = await response.json().catch(() => null);

    if (!response.ok) {
      setBusy(false);
      // Zod sends a field list; anything else is a single message.
      const details = body?.error?.details;
      if (Array.isArray(details)) {
        setFieldErrors(
          Object.fromEntries(details.map((d: { field: string; message: string }) => [d.field, d.message])),
        );
      }
      setFormError(Array.isArray(details) ? null : body?.error?.message ?? "That didn't work.");
      return;
    }

    router.replace(body?.data?.next && next === "/" ? body.data.next : next);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {mode === "sign-up" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(["CUSTOMER", "RETAILER"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setRole(option)}
                className="rounded-[var(--radius)] border p-3 text-left transition-all"
                style={{
                  borderColor: role === option ? "var(--signal)" : "var(--line-strong)",
                  background: role === option ? "var(--signal-wash)" : "var(--paper-raised)",
                  boxShadow: role === option ? "0 0 0 3px var(--signal-ring)" : undefined,
                }}
              >
                <span className="block text-sm font-semibold">
                  {option === "CUSTOMER" ? "I'm shopping" : "I run a shop"}
                </span>
                <span className="block text-xs" style={{ color: "var(--ink-muted)" }}>
                  {option === "CUSTOMER" ? "Order from your lane" : "Sell to your lane"}
                </span>
              </button>
            ))}
          </div>

          <div>
            <label className="label" htmlFor="name">Your name</label>
            <input
              id="name" name="name" className="input" autoComplete="name" required
              aria-invalid={Boolean(fieldErrors.name)} placeholder="Anjali Deshmukh"
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </div>
        </>
      )}

      <div>
        <label className="label" htmlFor="email">Email</label>
        <input
          id="email" name="email" type="email" className="input" autoComplete="email" required
          aria-invalid={Boolean(fieldErrors.email)} placeholder="you@example.com"
        />
        {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
      </div>

      {mode === "sign-up" && (
        <div>
          <label className="label" htmlFor="phone">
            Mobile <span style={{ color: "var(--ink-faint)" }}>(optional)</span>
          </label>
          <input
            id="phone" name="phone" type="tel" inputMode="numeric" className="input num"
            autoComplete="tel" maxLength={10} placeholder="9876543210"
            aria-invalid={Boolean(fieldErrors.phone)}
          />
          {fieldErrors.phone && <span className="field-error">{fieldErrors.phone}</span>}
        </div>
      )}

      <div>
        <label className="label" htmlFor="password">Password</label>
        <div className="relative">
          <input
            id="password" name="password" className="input pr-11"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            required aria-invalid={Boolean(fieldErrors.password)}
            placeholder={mode === "sign-in" ? "Your password" : "At least 10 characters"}
          />
          <button
            type="button"
            className="absolute right-1 top-1/2 -translate-y-1/2 btn btn-ghost btn-sm btn-icon"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
        {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
        {mode === "sign-up" && !fieldErrors.password && (
          <span className="mt-1.5 block text-xs" style={{ color: "var(--ink-faint)" }}>
            Ten characters or more, with an uppercase letter, a lowercase letter and a number.
          </span>
        )}
      </div>

      {formError && (
        <p
          className="rounded-[var(--radius)] p-3 text-[0.8125rem]"
          style={{ background: "var(--alert-wash)", color: "var(--alert)" }}
          role="alert"
        >
          {formError}
        </p>
      )}

      <button type="submit" className="btn btn-primary btn-lg press sheen w-full" disabled={busy}>
        {busy && <Loader2 size={16} className="animate-spin" />}
        {busy
          ? mode === "sign-in" ? "Signing in…" : "Creating account…"
          : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>

      <p className="text-center text-[0.8125rem]" style={{ color: "var(--ink-muted)" }}>
        {mode === "sign-in" ? (
          <>
            New here?{" "}
            <Link href={`/sign-up?next=${encodeURIComponent(next)}`} className="font-medium underline"
                  style={{ color: "var(--signal)" }}>
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have one?{" "}
            <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-medium underline"
                  style={{ color: "var(--signal)" }}>
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
