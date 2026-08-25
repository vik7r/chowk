"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

/**
 * The global boundary. Shows what the person can do, never a stack trace —
 * the digest is enough for us to find the real error in the logs.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    logger.error("client_boundary", { digest: error.digest, message: error.message });
  }, [error]);

  return (
    <main className="grid min-h-[70vh] place-items-center px-6">
      <div className="max-w-sm text-center">
        <span className="eyebrow">Something broke</span>
        <h1 className="mt-2 text-2xl">This page didn&apos;t load</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--ink-muted)" }}>
          The problem is on our side, not yours. Try again — if it keeps happening, quote reference{" "}
          <span className="num">{error.digest ?? "unknown"}</span> to support.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={reset} className="btn btn-primary">Try again</button>
          <a href="/" className="btn btn-secondary">Go home</a>
        </div>
      </div>
    </main>
  );
}
