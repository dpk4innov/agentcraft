import { McpIntegrationsWorkspace } from "@/components/mcp-integrations-workspace";
import { api } from "@/lib/api";

export default async function McpIntegrationsPage() {
  const [tools, agents] = await Promise.all([api.tools(), api.agents()]);

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>MCP Integrations</h1>
          <p className="muted">Connect external MCP servers and manage imported tool capabilities.</p>
        </div>
      </div>
      <div className="anim-fade-up">
        <McpIntegrationsWorkspace initialAgents={agents} initialTools={tools} />
      </div>
    </div>
  );
}
