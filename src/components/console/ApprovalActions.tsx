"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";

/**
 * The approval queue's two buttons. Rejection asks for a reason first — the
 * retailer is told why, so refusing without one would just generate a support
 * ticket asking the same question.
 */
export function ApprovalActions({ retailerId, name }: { retailerId: string; name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: "APPROVED" | "REJECTED") => {
    setBusy(decision);
    setError(null);

    const response = await fetch(`/api/admin/retailers/${retailerId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reason: decision === "REJECTED" ? reason.trim() || null : null }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setError(body?.error?.message ?? "That decision didn't go through.");
      setBusy(null);
      return;
    }

    setBusy(null);
    setRejecting(false);
    router.refresh();
  };

  if (rejecting) {
    return (
      <div className="w-full space-y-2">
        <textarea
          className="textarea text-[0.8125rem]"
          rows={2}
          maxLength={300}
          autoFocus
          placeholder={`Why is ${name} not being approved? They will see this.`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-danger btn-sm press"
            onClick={() => decide("REJECTED")}
            disabled={busy !== null}
          >
            {busy === "REJECTED" && <Loader2 size={13} className="animate-spin" />}
            Confirm rejection
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => { setRejecting(false); setReason(""); }}
          >
            Back
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm press"
          onClick={() => decide("APPROVED")}
          disabled={busy !== null}
        >
          {busy === "APPROVED" ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
          Approve
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setRejecting(true)}
          disabled={busy !== null}
          style={{ color: "var(--alert)" }}
        >
          <X size={13} /> Reject
        </button>
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
