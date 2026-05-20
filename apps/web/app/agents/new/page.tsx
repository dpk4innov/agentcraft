import { AgentForm } from "@/components/agent-form";
import { api } from "@/lib/api";

export default async function NewAgentPage() {
  const [resources, tools, config] = await Promise.all([api.resources(), api.tools(), api.config()]);
  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>New Agent</h1>
          <p className="muted">Create an agent and attach resources and tools.</p>
        </div>
      </div>
      <div className="anim-fade-up">
        <AgentForm resources={resources} tools={tools} defaultModelProvider={config.chat_provider} defaultModelName={config.chat_model} availableModels={config.models} availableProviders={config.available_providers} />
      </div>
    </div>
  );
}
