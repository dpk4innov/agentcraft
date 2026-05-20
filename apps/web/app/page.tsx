import Link from "next/link";
import { Plus, Bot, Database, ShieldAlert, CheckCircle2, Circle, FileText } from "lucide-react";
import { api } from "@/lib/api";
import { DashboardCharts } from "@/components/dashboard-charts";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

export default async function DashboardPage() {
  const [agents, resources, approvals, tools, runs] = await Promise.all([
    api.agents(),
    api.resources(),
    api.approvals(),
    api.tools(),
    api.runs(),
  ]);
  const pending = approvals.filter((a) => a.status === "pending");
  const combinedResourceBytes = resources.reduce((total, resource) => total + new TextEncoder().encode(resource.raw_text ?? "").length, 0);
  const setupItems = [
    {
      label: "Add a knowledge resource",
      href: "/resources/new",
      done: resources.length > 0,
      hint: "Paste product docs, API notes, or internal instructions the agent should retrieve.",
    },
    {
      label: "Create an agent",
      href: "/agents/new",
      done: agents.length > 0,
      hint: "Define behavior, choose a model, and decide whether this agent can use web search.",
    },
    {
      label: "Connect MCP tools if needed",
      href: "/mcp-integrations",
      done: tools.some((t) => Boolean(t.mcp_server_url)),
      hint: "Optional: import external tools, then attach only the ones each agent should be allowed to use.",
    },
  ];

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Control center for agents, knowledge, tools, and approvals.</p>
        </div>
        <Link className="btn" href="/agents/new">
          <Plus size={15} strokeWidth={2.5} />
          New agent
        </Link>
      </div>

      <section className="surface mb-16 anim-fade-up" style={{ animationDelay: "60ms" }}>
        <div className="section-bar">
          <div>
            <h2>Getting Started</h2>
            <p className="muted">Three steps to your first working agent run.</p>
          </div>
        </div>
        <div className="data-list">
          {setupItems.map((item, i) => (
            <Link className="data-row" href={item.href} key={item.label} style={{ animationDelay: `${80 + i * 50}ms` }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                <span style={{ flexShrink: 0, marginTop: "2px", color: item.done ? "var(--success)" : "var(--muted)" }}>
                  {item.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                </span>
                <div>
                  <p className="row-title">{item.label}</p>
                  <p className="row-copy">{item.hint}</p>
                </div>
              </div>
              <span className={item.done ? "pill success" : "pill"}>
                {item.done ? "Done" : "Open"}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid mb-16">
        {[
          { value: agents.length,  label: "Agents",           icon: Bot,         delay: "80ms"  },
          { value: resources.length,label: "Resources",       icon: Database,    delay: "120ms" },
          { value: formatBytes(combinedResourceBytes), label: "Combined resource size", icon: FileText, delay: "160ms" },
          { value: pending.length, label: "Pending approvals",icon: ShieldAlert, delay: "200ms" },
        ].map(({ value, label, icon: Icon, delay }) => (
          <div className="stat-card anim-fade-up" key={label} style={{ animationDelay: delay }}>
            <div className="stat-card-icon">
              <Icon size={18} strokeWidth={1.8} />
            </div>
            <div className="stat-card-value">{value}</div>
            <div className="stat-card-label">{label}</div>
          </div>
        ))}
      </section>

      <section className="surface anim-fade-up" style={{ animationDelay: "220ms" }}>
        <div className="section-bar">
          <div>
            <h2>Overview</h2>
            <p className="muted">Quick health of runs, MCP, and agents at a glance.</p>
          </div>
        </div>
        <div className="section-pad">
          <DashboardCharts runs={runs} agents={agents} tools={tools} />
        </div>
      </section>
    </div>
  );
}
