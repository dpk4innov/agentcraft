import Link from "next/link";
import { Pencil, Bot, Cpu, ShieldCheck, Globe } from "lucide-react";
import { RunPanel } from "@/components/run-panel";
import { DeleteAgentButton } from "@/components/delete-agent-button";
import { api } from "@/lib/api";

export default async function AgentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [agent, resources, tools, runs] = await Promise.all([
    api.agent(id),
    api.resources(),
    api.tools(),
    api.runs(),
  ]);
  const agentRuns = runs.filter((run) => run.agent_id === id);

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
            <span className="row-icon-badge lg">
              <Bot size={18} strokeWidth={1.8} />
            </span>
            <h1>{agent.name}</h1>
          </div>
          <div className="meta-row">
            <span className="pill">{agent.type}</span>
            <span className="pill">
              <Cpu size={11} style={{ marginRight: 4 }} />
              {agent.model_name}
            </span>
            <span className={agent.approval_required ? "pill pending" : "pill success"}>
              <ShieldCheck size={11} style={{ marginRight: 4 }} />
              {agent.approval_required ? "All tools gated" : "Per-tool approval"}
            </span>
            {agent.enable_web_search && (
              <span className="pill success">
                <Globe size={11} style={{ marginRight: 4 }} />
                Web search on
              </span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Link className="btn secondary" href={`/agents/${agent.id}/edit`}>
            <Pencil size={13} />
            Edit agent
          </Link>
          <DeleteAgentButton agentId={agent.id} agentName={agent.name} />
        </div>
      </div>

      <section className="surface mb-16 anim-fade-up">
        <div className="section-bar">
          <div>
            <h2>Instructions</h2>
          </div>
        </div>
        <div className="section-pad">
          <p style={{ color: "var(--ink-soft)", lineHeight: 1.65 }}>{agent.instructions}</p>
        </div>
      </section>

      <RunPanel agent={agent} resources={resources} tools={tools} />

      <section className="surface mt-16 anim-fade-up" style={{ animationDelay: "120ms" }}>
        <div className="section-bar">
          <div>
            <h2>Recent Runs</h2>
            <p className="muted">Latest execution history for this agent</p>
          </div>
        </div>
        <div className="data-list">
          {agentRuns.length === 0 ? (
            <div className="empty-state">No runs yet for this agent.</div>
          ) : (
            agentRuns.slice(0, 5).map((run, i) => (
              <Link className="data-row anim-row" href={`/runs/${run.id}`} key={run.id} style={{ animationDelay: `${i * 40}ms` }}>
                <div>
                  <p className="row-title">{run.input}</p>
                  <div className="meta-row">
                    <span className={
                      run.status === "completed" ? "pill success" :
                      run.status === "approval_pending" ? "pill pending" :
                      run.status === "failed" || run.status === "rejected" ? "pill danger" :
                      "pill"
                    }>{run.status}</span>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
