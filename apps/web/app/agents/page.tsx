import Link from "next/link";
import { Plus, ArrowRight, Bot } from "lucide-react";
import { api } from "@/lib/api";

export default async function AgentsPage() {
  const agents = await api.agents();
  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Agents</h1>
          <p className="muted">Configure agent behavior, resources, tools, and run tasks.</p>
        </div>
        <Link className="btn" href="/agents/new">
          <Plus size={15} strokeWidth={2.5} />
          New agent
        </Link>
      </div>
      <section className="surface anim-fade-up">
        <div className="section-bar">
          <div>
            <h2>Agent Registry</h2>
            <p className="muted">{agents.length} configured agent{agents.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="data-list">
          {agents.length === 0 ? (
            <div className="empty-state">
              No agents yet. Start with one agent, one attached resource, and only the tools that agent truly needs.
            </div>
          ) : (
            agents.map((agent, i) => (
              <Link
                className="data-row anim-row"
                href={`/agents/${agent.id}`}
                key={agent.id}
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
                  <span className="row-icon-badge">
                    <Bot size={14} strokeWidth={2} />
                  </span>
                  <div>
                    <p className="row-title">{agent.name}</p>
                    <p className="row-copy instructions-preview">{agent.instructions}</p>
                    <div className="meta-row">
                      <span className="pill">{agent.type}</span>
                      <span className="pill">{agent.model_name}</span>
                      <span>{agent.resource_ids.length} resource{agent.resource_ids.length !== 1 ? "s" : ""}</span>
                      <span>{agent.tool_ids.length} tool{agent.tool_ids.length !== 1 ? "s" : ""}</span>
                      {agent.enable_web_search && <span className="pill success">web search</span>}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span className={agent.approval_required ? "pill pending" : "pill success"}>
                    {agent.approval_required ? "All tools gated" : "Per-tool approval"}
                  </span>
                  <ArrowRight size={15} style={{ color: "var(--muted)", flexShrink: 0 }} />
                </div>
              </Link>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
