"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { Upload, FileText } from "lucide-react";
import { api } from "@/lib/api";

type Tab = "text" | "file";

export function ResourceForm() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("text");
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name"));

    try {
      if (tab === "file") {
        if (!selectedFile) return;
        await api.uploadResource(name, selectedFile);
      } else {
        await api.createResource({ name, raw_text: String(form.get("raw_text")) });
      }
      router.push("/resources");
    } finally {
      setSaving(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) setSelectedFile(file);
  }

  return (
    <form className="card" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" placeholder="NetSuite Orders API Guide" required />
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "4px" }}>
        {(["text", "file"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            style={{
              padding: "6px 14px",
              borderRadius: "6px",
              border: "1px solid var(--border)",
              background: tab === t ? "var(--accent, #6366f1)" : "transparent",
              color: tab === t ? "#fff" : "inherit",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            {t === "text" ? "Paste text" : "Upload file"}
          </button>
        ))}
      </div>

      {tab === "text" ? (
        <div className="field">
          <label htmlFor="raw_text">Text</label>
          <textarea
            id="raw_text"
            name="raw_text"
            placeholder="Paste the parts of your docs, runbooks, or API notes that an agent should be able to retrieve during a run."
            required
          />
        </div>
      ) : (
        <div className="field">
          <label>File <span className="muted" style={{ fontWeight: 400 }}>.txt or .pdf</span></label>
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            style={{
              border: `2px dashed ${dragOver ? "var(--accent, #6366f1)" : "var(--border)"}`,
              borderRadius: "8px",
              padding: "32px",
              textAlign: "center",
              cursor: "pointer",
              background: dragOver ? "var(--accent-muted, #6366f110)" : "transparent",
              transition: "all 0.15s",
            }}
          >
            {selectedFile ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                <FileText size={16} />
                <span>{selectedFile.name}</span>
                <span className="muted">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
              </div>
            ) : (
              <>
                <Upload size={20} style={{ margin: "0 auto 8px", opacity: 0.5 }} />
                <p style={{ margin: 0 }}>Drop a file here or click to browse</p>
                <p className="muted" style={{ margin: "4px 0 0" }}>Supports .txt and .pdf</p>
              </>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.pdf,text/plain,application/pdf"
            style={{ display: "none" }}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
        </div>
      )}

      <p className="muted">
        Best results come from focused material. Prefer one topic per resource so retrieval stays precise and easier to audit.
      </p>
      <button className="btn" disabled={saving || (tab === "file" && !selectedFile)}>
        {saving ? "Indexing..." : "Create resource"}
      </button>
    </form>
  );
}
