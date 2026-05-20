import Link from "next/link";
import { ArrowRight, Clock3 } from "lucide-react";
import { Agent, Run } from "@/lib/api";

export function WorkflowHistory({ runs, agents }: { runs: Run[]; agents: Agent[] }) {
  const agentMap = new Map(agents.map((agent) => [agent.id, agent]));

  return (
    <div className="stack">
      {runs.length === 0 ? (
        <div className="empty-state">
          No runs yet. Create an agent, attach a resource, and run a simple question to verify the full flow.
        </div>
      ) : (
        runs.slice(0, 10).map((run, i) => {
          const agent = agentMap.get(run.agent_id);
          const statusClass =
            run.status === "completed" ? "pill success" :
            run.status === "approval_pending" ? "pill pending" :
            run.status === "failed" || run.status === "rejected" ? "pill danger" :
            "pill";
          return (
            <details className="workflow-card anim-row" key={run.id} style={{ animationDelay: `${i * 40}ms` }}>
              <summary className="workflow-summary">
                <div className="workflow-summary-main">
                  <span className="workflow-index">{i + 1}</span>
                  <div>
                    <p className="row-title">{run.input}</p>
                    <p className="row-copy">
                      {agent?.name ?? run.agent_id}
                      {run.created_at ? ` · ${new Date(run.created_at).toLocaleString()}` : ""}
                    </p>
                  </div>
                </div>
                <div className="workflow-summary-side">
                  <span className={statusClass}>{run.status}</span>
                  <ArrowRight size={15} style={{ color: "var(--muted)", flexShrink: 0 }} />
                </div>
              </summary>
              <div className="workflow-body">
                {run.proposed_tool_name ? (
                  <p className="row-copy"><strong>Pending tool:</strong> {run.proposed_tool_name}</p>
                ) : null}
                {run.output ? (
                  <p className="workflow-output">{run.output}</p>
                ) : (
                  <p className="muted">No final output yet.</p>
                )}
                <div className="toolbar">
                  <Link className="btn secondary" href={`/runs/${run.id}`}>
                    <Clock3 size={13} />
                    Open run
                  </Link>
                </div>
              </div>
            </details>
          );
        })
      )}
    </div>
  );
}
