"use client";

import { Check, X, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function ApprovalActions({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(kind: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      if (kind === "approve") {
        await api.approve(id);
      } else {
        await api.reject(id);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="approval-actions-block">
      {error ? <p className="inline-error">{error}</p> : null}
      <div className="actions-row">
        <button className="btn" disabled={busy} onClick={() => act("approve")}>
          {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} strokeWidth={2.5} />}
          {busy ? "Working…" : "Approve"}
        </button>
        <button className="btn danger" disabled={busy} onClick={() => act("reject")}>
          <X size={14} strokeWidth={2.5} />
          Reject
        </button>
      </div>
    </div>
  );
}
