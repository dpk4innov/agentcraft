import { AgentForm } from "@/components/agent-form";
import { api } from "@/lib/api";

export default async function EditAgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [agent, resources, tools, config] = await Promise.all([api.agent(id), api.resources(), api.tools(), api.config()]);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Edit Agent</h1>
          <p className="muted">Update this agent's instructions, resources, and tools.</p>
        </div>
      </div>
      <AgentForm resources={resources} tools={tools} initialAgent={agent} submitLabel="Save changes" defaultModelProvider={config.chat_provider} defaultModelName={config.chat_model} availableModels={config.models} availableProviders={config.available_providers} />
    </>
  );
}
