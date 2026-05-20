import { api } from "@/lib/api";
import { ToolsCatalog } from "@/components/tools-catalog";

export default async function ToolsPage() {
  const tools = await api.tools();
  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Tools</h1>
          <p className="muted">Capabilities agents can use — grouped by source.</p>
        </div>
      </div>
      <div className="anim-fade-up">
        <ToolsCatalog initialTools={tools} />
      </div>
    </div>
  );
}
