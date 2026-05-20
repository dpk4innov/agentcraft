import { RunAuditGraph } from "@/lib/api";

function formatData(data: Record<string, unknown>): string {
  if ("input" in data && typeof data.input === "string") {
    return data.input;
  }
  if ("output" in data && typeof data.output === "string") {
    return data.output;
  }
  return JSON.stringify(data, null, 2);
}

export function RunAuditGraphView({ graph }: { graph?: RunAuditGraph }) {
  if (!graph || graph.nodes.length === 0) {
    return <div className="empty-state">No audit graph is available for this run yet.</div>;
  }

  return (
    <div className="audit-graph">
      {graph.nodes.map((node, index) => (
        <div className="audit-flow" key={node.id}>
          <article className={`audit-node kind-${node.kind}`}>
            <div className="audit-node-top">
              <span className="audit-node-index">{node.step_index}</span>
              <span className="audit-node-kind">{node.kind.replaceAll("_", " ")}</span>
              <span className={`pill ${node.status === "pending" ? "pending" : "success"}`}>{node.status}</span>
            </div>
            <h3>{node.title}</h3>
            {node.subtitle ? <p className="muted">{node.subtitle}</p> : null}
            <pre className="pre audit-node-data">{formatData(node.data)}</pre>
          </article>
          {index < graph.nodes.length - 1 ? <div className="audit-edge" aria-hidden="true" /> : null}
        </div>
      ))}
    </div>
  );
}
