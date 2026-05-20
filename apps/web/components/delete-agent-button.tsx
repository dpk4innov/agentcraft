"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2 } from "lucide-react";
import { api } from "@/lib/api";

export function DeleteAgentButton({ agentId, agentName }: { agentId: string; agentName: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.deleteAgent(agentId);
      router.push("/agents");
      router.refresh();
    } catch {
      setDeleting(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <span style={{ fontSize: 13, color: "var(--ink-soft)" }}>Delete &ldquo;{agentName}&rdquo;?</span>
        <button className="btn danger" disabled={deleting} onClick={handleDelete} style={{ minHeight: 34, padding: "6px 12px" }}>
          {deleting ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
          {deleting ? "Deleting…" : "Confirm"}
        </button>
        <button className="btn secondary" disabled={deleting} onClick={() => setConfirming(false)} style={{ minHeight: 34, padding: "6px 12px" }}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button className="btn secondary" onClick={() => setConfirming(true)} style={{ minHeight: 34, padding: "6px 12px" }}>
      <Trash2 size={13} />
      Delete
    </button>
  );
}
