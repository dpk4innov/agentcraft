import { GitBranch } from "lucide-react";
import { api } from "@/lib/api";
import { WorkflowHistory } from "@/components/workflow-history";

export default async function WorkflowsPage() {
  const [runs, agents] = await Promise.all([api.runs(), api.agents()]);

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Workflows</h1>
          <p className="muted">Latest 10 runs across all agents. Expand any item to inspect the full trace.</p>
        </div>
        <span className="pill">
          <GitBranch size={12} style={{ marginRight: 5 }} />
          {Math.min(runs.length, 10)} recent
        </span>
      </div>

      <section className="surface anim-fade-up">
        <div className="section-bar">
          <div>
            <h2>Recent Workflow History</h2>
            <p className="muted">Each workflow card shows the input, current state, and latest output.</p>
          </div>
        </div>
        <div className="section-pad">
          <WorkflowHistory runs={runs} agents={agents} />
        </div>
      </section>
    </div>
  );
}
