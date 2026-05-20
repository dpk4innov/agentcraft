"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { Plus, FileText, CheckCircle2, Clock, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { Resource } from "@/lib/api";

export default function ResourcesPage() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    api.resources().then(setResources);
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("Delete this resource? This cannot be undone.")) return;
    setDeleting(id);
    await api.deleteResource(id);
    setResources((prev) => prev.filter((r) => r.id !== id));
    setDeleting(null);
  }

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Resources</h1>
          <p className="muted">Internal knowledge that agents can retrieve during runs.</p>
        </div>
        <Link className="btn" href="/resources/new">
          <Plus size={15} strokeWidth={2.5} />
          New resource
        </Link>
      </div>
      <section className="surface anim-fade-up">
        <div className="section-bar">
          <div>
            <h2>Knowledge Sources</h2>
            <p className="muted">{resources.length} indexed resource{resources.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="data-list">
          {resources.length === 0 ? (
            <div className="empty-state">
              No resources yet. Add one focused document or notes page so new agents have something reliable to retrieve.
            </div>
          ) : (
            resources.map((resource, i) => (
              <div className="data-row anim-row" key={resource.id} style={{ animationDelay: `${i * 40}ms` }}>
                <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", flex: 1 }}>
                  <span className="row-icon-badge">
                    <FileText size={14} strokeWidth={2} />
                  </span>
                  <div>
                    <p className="row-title">{resource.name}</p>
                    <p className="row-copy">{resource.raw_text.slice(0, 200)}</p>
                    <div className="meta-row">
                      <span className={resource.status === "indexed" ? "pill success" : "pill pending"}>
                        {resource.status === "indexed"
                          ? <><CheckCircle2 size={11} style={{ marginRight: 4 }} />Indexed</>
                          : <><Clock size={11} style={{ marginRight: 4 }} />{resource.status}</>}
                      </span>
                      <span>manual text</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(resource.id)}
                  disabled={deleting === resource.id}
                  title="Delete resource"
                  style={{
                    background: "none",
                    border: "none",
                    cursor: deleting === resource.id ? "not-allowed" : "pointer",
                    opacity: deleting === resource.id ? 0.4 : 0.6,
                    color: "#e55",
                    padding: "4px",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Trash2 size={15} strokeWidth={2} />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
