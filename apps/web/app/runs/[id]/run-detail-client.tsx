"use client";

import { useEffect, useState } from "react";
import { api, Run } from "@/lib/api";
import { RunAuditGraphView } from "@/components/run-audit-graph";
import { MarkdownOutput } from "@/components/markdown-output";
import { stepLabel } from "@/lib/step-labels";

const LIVE_STATUSES = new Set(["running", "approval_pending"]);

export function RunDetailClient({ initialRun }: { initialRun: Run }) {
  const [run, setRun] = useState<Run>(initialRun);

  useEffect(() => {
    if (!LIVE_STATUSES.has(run.status)) return;
    const interval = setInterval(async () => {
      try {
        const fresh = await api.run(run.id);
        setRun(fresh);
        if (!LIVE_STATUSES.has(fresh.status)) clearInterval(interval);
      } catch {
        clearInterval(interval);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [run.id, run.status]);

  const isLive = LIVE_STATUSES.has(run.status);

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Run Detail</h1>
          <div className="meta-row">
            <span className={
              run.status === "completed" ? "pill success" :
              run.status === "approval_pending" ? "pill pending" :
              run.status === "failed" || run.status === "rejected" ? "pill danger" :
              "pill"
            }>
              {run.status}
            </span>
            {isLive && <span className="pulse-dot" title="Live" />}
          </div>
        </div>
      </div>

      <section className="card mb-16">
        <h2>Input</h2>
        <p>{run.input}</p>
      </section>

      <section className="card mb-16">
        <h2>Output</h2>
        {run.output ? (
          <MarkdownOutput>{run.output}</MarkdownOutput>
        ) : (
          <p className="muted">{isLive ? "Waiting for response…" : "No output."}</p>
        )}
      </section>

      {run.proposed_tool_name ? (
        <section className="card mb-16">
          <h2>Pending Tool Proposal</h2>
          <p className="muted">{run.proposed_tool_name}</p>
          <pre className="pre">{JSON.stringify(run.proposed_tool_args, null, 2)}</pre>
        </section>
      ) : null}

      <section className="card mb-16">
        <h2>Audit Graph</h2>
        <p className="muted">Full per-run workflow trace from input through retrieval, model turns, approvals, and tool execution.</p>
        <RunAuditGraphView graph={run.audit_graph} />
      </section>

      <section className="card">
        <h2>Timeline</h2>
        {run.steps && run.steps.length > 0 ? (
          <div className="timeline">
            {run.steps.map((step) => (
              <div className="step" key={step.id}>
                <strong>
                  {step.step_index}. {stepLabel(step.step_type)}
                </strong>
                <p className="muted">{step.status}</p>
                <pre className="pre">{JSON.stringify(step.output, null, 2)}</pre>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">{isLive ? "Steps loading…" : "No steps recorded."}</p>
        )}
      </section>
    </div>
  );
}
