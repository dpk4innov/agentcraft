"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Play, Check, X, Loader2, ExternalLink,
  Database, Wrench, ShieldCheck, Globe, ChevronRight, FileDown,
} from "lucide-react";
import { api, Agent, Approval, Resource, Run, Tool } from "@/lib/api";
import { MarkdownOutput } from "@/components/markdown-output";

function exportRunAsPdf(
  agent: Agent,
  run: Run,
  steps: { label: string; detail?: string }[],
  renderedResponseHtml: string,
) {
  const timestamp = new Date(run.created_at ?? Date.now()).toLocaleString();
  const stepsHtml = steps
    .map((s) => `<li><strong>${s.label}</strong>${s.detail ? `: <span class="trace-detail">${s.detail}</span>` : ""}</li>`)
    .join("");
  const statusBg = run.status === "completed" ? "#dcfce7" : "#fee2e2";
  const statusColor = run.status === "completed" ? "#166534" : "#991b1b";

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>Agent Run – ${agent.name}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 860px; margin: 40px auto; color: #111; line-height: 1.65; font-size: 14px; }
  h1 { font-size: 1.35rem; font-weight: 700; margin: 0 0 4px; }
  .meta { color: #555; font-size: 0.82rem; margin-bottom: 28px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .status { padding: 2px 10px; border-radius: 20px; font-size: 0.78rem; font-weight: 600; background: ${statusBg}; color: ${statusColor}; }
  .section-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: .07em; color: #777; font-weight: 700; margin: 28px 0 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 5px; }
  .task-box { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 16px; font-size: 0.92rem; white-space: pre-wrap; color: #222; }
  /* ── Markdown response styles ── */
  .md-output { font-size: 14px; line-height: 1.75; color: #111; }
  .md-output h1 { font-size: 20px; font-weight: 700; margin: 1.1em 0 0.4em; }
  .md-output h2 { font-size: 17px; font-weight: 700; margin: 1.1em 0 0.4em; border-bottom: 1px solid #e5e7eb; padding-bottom: 5px; }
  .md-output h3 { font-size: 14.5px; font-weight: 700; margin: 1em 0 0.3em; color: #4f46e5; }
  .md-output p { margin: 0.55em 0; }
  .md-output strong { font-weight: 700; }
  .md-output em { font-style: italic; color: #555; }
  .md-output ul, .md-output ol { margin: 0.55em 0; padding-left: 1.4em; }
  .md-output li { margin: 3px 0; line-height: 1.6; }
  .md-output code { background: #f0f0ff; border: 1px solid #ddd6fe; border-radius: 4px; color: #4f46e5; font-family: "SFMono-Regular", Consolas, monospace; font-size: 12.5px; padding: 1px 5px; }
  .md-output pre, .md-code-block { background: #f8f8f8; border: 1px solid #e5e7eb; border-radius: 6px; padding: 11px 14px; font-family: "SFMono-Regular", Consolas, monospace; font-size: 12.5px; overflow-x: auto; white-space: pre-wrap; margin: 0.7em 0; color: #222; }
  .md-output table { border-collapse: collapse; width: 100%; margin: 0.7em 0; }
  .md-output th, .md-output td { border: 1px solid #e5e7eb; padding: 8px 11px; text-align: left; vertical-align: top; font-size: 13px; }
  .md-output th { background: #f0f0ff; font-weight: 700; font-size: 12px; letter-spacing: 0.02em; }
  .md-output tbody tr:nth-child(even) td { background: #fafafa; }
  .md-output blockquote { border-left: 3px solid #a5b4fc; margin: 0.7em 0; padding: 6px 12px; color: #555; background: #f8f8ff; }
  .md-output a { color: #4f46e5; text-decoration: underline; }
  .md-table-wrap { overflow-x: auto; }
  /* ── Trace ── */
  .trace-list { padding-left: 18px; margin: 0; }
  .trace-list li { font-size: 0.85rem; margin: 4px 0; }
  .trace-detail { color: #555; font-size: 0.82rem; }
  @media print { body { margin: 20px; } }
</style></head><body>
<h1>${agent.name}</h1>
<div class="meta">
  <span>Run: <code>${run.id}</code></span>
  <span>·</span><span>${timestamp}</span>
  <span>·</span><span class="status">${run.status}</span>
</div>
<div class="section-label">Task</div>
<div class="task-box">${run.input ?? ""}</div>
<div class="section-label">Agent Response</div>
<div class="md-output">${renderedResponseHtml || `<p>${run.output ?? ""}</p>`}</div>
${stepsHtml ? `<div class="section-label">Execution Trace</div><ul class="trace-list">${stepsHtml}</ul>` : ""}
</body></html>`;

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) return;
  win.onload = () => { win.print(); URL.revokeObjectURL(url); };
}

export function RunPanel({
  agent,
  resources,
  tools,
}: {
  agent: Agent;
  resources: Resource[];
  tools: Tool[];
}) {
  const [run, setRun] = useState<Run | null>(null);
  const [runOutput, setRunOutput] = useState<string>("");
  const [displayedOutput, setDisplayedOutput] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [runSteps, setRunSteps] = useState<{ label: string; detail?: string }[]>([]);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [running, setRunning] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [approving, setApproving] = useState(false);
  const responseRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!runOutput) { setDisplayedOutput(""); return; }
    let currentText = displayedOutput;
    const targetText = runOutput;
    if (!targetText.startsWith(currentText)) { currentText = ""; setDisplayedOutput(""); }
    const interval = setInterval(() => {
      const nextIndex = currentText.length + 1;
      if (nextIndex > targetText.length) { clearInterval(interval); return; }
      currentText = targetText.slice(0, nextIndex);
      setDisplayedOutput(currentText);
      if (nextIndex === targetText.length) clearInterval(interval);
    }, 15);
    return () => clearInterval(interval);
  }, [runOutput]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setStreaming(true);
    setStatusMessage("Starting run…");
    setRun(null);
    setRunOutput("");
    setDisplayedOutput("");
    setApproval(null);
    setRunSteps([]);

    const form = new FormData(event.currentTarget);
    const input = String(form.get("input"));
    let runId: string | null = null;

    try {
      await api.createRunStream(agent.id, input, (ev) => {
        if (ev.type === "run_started") {
          runId = ev.run_id;
          setStatusMessage("Retrieving context…");
          setRunSteps([{ label: "Run started", detail: ev.run_id }]);
          return;
        }
        if (ev.type === "status") {
          const label =
            ev.status === "approval_pending" ? "Waiting for approval" :
            ev.status === "running"          ? "Running" :
            ev.status === "completed"        ? "Completed" :
            ev.status === "failed"           ? "Failed" :
            `Status: ${ev.status}`;
          setStatusMessage(label + "…");
          setRunSteps((p) => [...p, { label }]);
          return;
        }
        if (ev.type === "step") {
          let label = "Step";
          let detail: string | undefined;
          if (ev.step_type === "context_retrieved") {
            label = "Retrieved context";
            detail = `${ev.data?.chunks?.length ?? 0} chunks`;
            setStatusMessage("Retrieving relevant data…");
          } else if (ev.step_type === "response_generated") {
            label = "Generated response";
            detail = String(ev.data?.response ?? "");
            setStatusMessage("Drafting answer…");
            if (ev.data?.response) setRunOutput(String(ev.data.response));
          } else if (ev.step_type === "tool_proposed") {
            label = "Tool proposed";
            detail = String(ev.data?.tool_name ?? "");
            setStatusMessage("Tool execution proposed…");
          } else if (ev.step_type === "approval_required") {
            label = "Approval required";
            detail = String(ev.data?.tool_name ?? "");
            setStatusMessage("Waiting for your approval…");
            // Immediately fetch the run + pending approval so buttons show without waiting for stream end
            if (runId) {
              void (async () => {
                try {
                  const currentRun = await api.run(runId!);
                  setRun(currentRun);
                  const all = await api.approvals();
                  setApproval(all.find((a) => a.run_id === currentRun.id && a.status === "pending") ?? null);
                } catch { /* best-effort */ }
              })();
            }
          } else if (ev.step_type === "tool_executed") {
            label = "Tool executed";
            detail = ev.data?.result ? JSON.stringify(ev.data.result) : "";
            setStatusMessage("Tool executed…");
          }
          setRunSteps((p) => [...p, { label, detail }]);
          return;
        }
        if (ev.type === "error") {
          setStatusMessage("Run failed.");
          setRunSteps((p) => [...p, { label: "Error", detail: String(ev.message ?? "Unknown error") }]);
          return;
        }
        if (ev.type === "done") {
          setStatusMessage(ev.status === "completed" ? "Run completed." : `Finished: ${ev.status}`);
          setRunSteps((p) => [...p, { label: "Done", detail: ev.status }]);
        }
      });

      if (runId) {
        const finalRun = await api.run(runId);
        setRun(finalRun);
        setRunOutput(finalRun.output ?? runOutput);
        if (finalRun.status === "approval_pending") {
          const all = await api.approvals();
          setApproval(all.find((a) => a.run_id === finalRun.id && a.status === "pending") ?? null);
        }
      }
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to start run.");
    } finally {
      setStreaming(false);
      setRunning(false);
    }
  }

  async function resolveApproval(kind: "approve" | "reject") {
    if (!approval || !run) return;
    setApproving(true);
    try {
      kind === "approve" ? await api.approve(approval.id) : await api.reject(approval.id);
      const refreshed = await api.run(run.id);
      setRun(refreshed);
      setApproval(null);
    } catch (err) {
      console.error(err);
    } finally {
      setApproving(false);
    }
  }

  const attachedResources = resources.filter((r) => agent.resource_ids.includes(r.id));
  const enabledTools = tools.filter((t) => agent.tool_ids.includes(t.id));
  const canRunConfidently = attachedResources.length > 0 || agent.enable_web_search;
  const isLive = running || streaming;
  const isOutputStreaming = Boolean(displayedOutput && displayedOutput !== (run?.output ?? ""));

  return (
    <div className="run-workspace">
      {/* ── Main console ── */}
      <section className="surface">
        <div className="section-bar">
          <div>
            <h2>Run Console</h2>
            <p className="muted">Submit a task, inspect what the model did, and review any approval-gated actions.</p>
          </div>
          {run && (
            <span className={
              run.status === "completed"        ? "pill success" :
              run.status === "approval_pending" ? "pill pending" :
              run.status === "failed" || run.status === "rejected" ? "pill danger" :
              "pill"
            }>{run.status}</span>
          )}
        </div>

        <div className="run-composer">
          <div className="callout compact">
            <strong>{canRunConfidently ? "Ready to run" : "Limited context"}</strong>
            <p>
              {canRunConfidently
                ? "This agent has context to start. If it needs an action tool, the run will show the proposal before execution."
                : "No attached resources and web search is off — answers will rely only on the base model."}
            </p>
          </div>
          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="input">Task</label>
              <textarea
                id="input"
                name="input"
                defaultValue="Create a launch campaign brief for our new AI assistant and create a design ticket."
                placeholder="Ask a grounded question or request an action…"
                required
              />
            </div>
            <button className="btn" disabled={isLive}>
              {isLive
                ? <><Loader2 size={14} className="spin" />Running…</>
                : <><Play size={14} strokeWidth={2.5} />Run agent</>}
            </button>
            {statusMessage && <p className="muted" style={{ marginTop: "0.75rem", fontSize: "13px" }}>{statusMessage}</p>}
          </form>

          {runSteps.length > 0 && (
            <div className="run-steps-panel">
              {runSteps.map((step, i) => {
                const isLast = i === runSteps.length - 1;
                const isActive = isLast && isLive;
                return (
                  <div className={`run-step-row${isActive ? " run-step-active" : ""}`} key={`${step.label}-${i}`} style={{ animationDelay: `${i * 30}ms` }}>
                    <span className="run-step-icon">
                      {isActive
                        ? <Loader2 size={11} className="spin" style={{ color: "var(--accent)" }} />
                        : <ChevronRight size={11} style={{ color: "var(--accent)" }} />}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className="run-step-label">{step.label}</span>
                      {step.detail && <span className="run-step-detail">{step.detail}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Result panel ── */}
        {run ? (
          <div className="result-panel">
            <div className="result-header">
              <h3>Agent Response</h3>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className={
                  run.status === "completed"        ? "pill success" :
                  run.status === "approval_pending" ? "pill pending" :
                  run.status === "failed" || run.status === "rejected" ? "pill danger" :
                  "pill"
                }>{run.status}</span>
                {run.status === "completed" && (
                  <button
                    className="btn secondary"
                    style={{ padding: "4px 10px", fontSize: "12px" }}
                    onClick={() => exportRunAsPdf(agent, run, runSteps, responseRef.current?.innerHTML ?? "")}
                  >
                    <FileDown size={13} />
                    Export PDF
                  </button>
                )}
              </div>
            </div>
            <div ref={responseRef}>
              <MarkdownOutput streaming={isOutputStreaming}>{displayedOutput || run.output || ""}</MarkdownOutput>
            </div>

            {run.proposed_tool_name && (
              <div className="surface surface-subtle">
                <div className="section-bar">
                  <div>
                    <h3>Proposed Tool</h3>
                    <p className="muted">{run.proposed_tool_name}</p>
                  </div>
                  <span className="pill pending">Needs approval</span>
                </div>
                <div className="section-pad">
                  <pre className="pre">{JSON.stringify(run.proposed_tool_args, null, 2)}</pre>
                </div>
              </div>
            )}

            {approval && (
              <div className="surface surface-subtle surface-warn">
                <div className="section-bar">
                  <div>
                    <h3>Approval Required</h3>
                    <p className="muted">Approve to continue the run or reject to stop the action.</p>
                  </div>
                </div>
                <div className="toolbar section-pad">
                  <button className="btn" disabled={approving} onClick={() => resolveApproval("approve")}>
                    {approving ? <Loader2 size={14} className="spin" /> : <Check size={14} strokeWidth={2.5} />}
                    {approving ? "Working…" : "Approve"}
                  </button>
                  <button className="btn danger" disabled={approving} onClick={() => resolveApproval("reject")}>
                    <X size={14} strokeWidth={2.5} />
                    Reject
                  </button>
                </div>
              </div>
            )}

            <Link className="btn secondary fit-content" href={`/runs/${run.id}`}>
              <ExternalLink size={13} />
              View run timeline
            </Link>
          </div>
        ) : (
          <div className="result-panel">
            {streaming || runOutput ? (
              <>
                <div className="result-header">
                  <h3>Agent Response</h3>
                  <span className="pill" style={{ gap: 6 }}>
                    <Loader2 size={11} className="spin" />
                    Generating…
                  </span>
                </div>
                {displayedOutput ? (
                  <MarkdownOutput streaming>{displayedOutput}</MarkdownOutput>
                ) : (
                  <div className="md-skeleton">
                    <div className="sk-line sk-w-90" />
                    <div className="sk-line sk-w-75" />
                    <div className="sk-line sk-w-85" />
                    <div className="sk-line sk-w-60" />
                    <div className="sk-gap" />
                    <div className="sk-line sk-w-80" />
                    <div className="sk-line sk-w-70" />
                    <div className="sk-line sk-w-90" />
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state">
                Run this agent to see retrieved context, structured output, and tool approvals.
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Side panel ── */}
      <aside className="side-panel">
        <div className="surface">
          <div className="section-bar">
            <div>
              <h2>
                <Database size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                Resources
              </h2>
              <p className="muted">{attachedResources.length} attached</p>
            </div>
          </div>
          <div className="token-list section-pad">
            {attachedResources.length === 0 ? (
              <div className="empty-inline">No attached resources — the agent has no project-specific knowledge yet.</div>
            ) : (
              attachedResources.map((r) => (
                <span className="pill success" key={r.id}>{r.name}</span>
              ))
            )}
          </div>
        </div>

        <div className="surface">
          <div className="section-bar">
            <div>
              <h2>
                <Wrench size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                Tools
              </h2>
              <p className="muted">{enabledTools.length} enabled</p>
            </div>
          </div>
          <div className="token-list section-pad">
            {enabledTools.length === 0 ? (
              <div className="empty-inline">No tools enabled — the agent can answer but cannot take actions.</div>
            ) : (
              enabledTools.map((t) => (
                <span className={t.approval_required ? "pill pending" : "pill"} key={t.id}>{t.name}</span>
              ))
            )}
          </div>
        </div>

        <div className="surface">
          <div className="section-bar">
            <div>
              <h2>
                <ShieldCheck size={14} style={{ marginRight: 6, verticalAlign: "middle" }} />
                Safety
              </h2>
            </div>
          </div>
          <div className="section-pad stack">
            <div className="meta-row">
              <span className={agent.approval_required ? "pill pending" : "pill success"}>
                <ShieldCheck size={11} style={{ marginRight: 4 }} />
                {agent.approval_required ? "All tools gated" : "Per-tool approval"}
              </span>
              <span className={agent.enable_web_search ? "pill success" : "pill"}>
                <Globe size={11} style={{ marginRight: 4 }} />
                {agent.enable_web_search ? "Web search on" : "Web search off"}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
