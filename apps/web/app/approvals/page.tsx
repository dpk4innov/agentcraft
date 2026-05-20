import Link from "next/link";
import { ShieldCheck, ShieldX, Clock, ExternalLink } from "lucide-react";
import { ApprovalActions } from "@/components/approval-actions";
import { api } from "@/lib/api";

function formatToolName(name: string, remoteName?: string | null, serverName?: string | null): string {
  if (remoteName) {
    return serverName ? `${remoteName.replaceAll("_", " ")} (${serverName.replaceAll("_", " ")})` : remoteName.replaceAll("_", " ");
  }
  return name.replaceAll("_", " ");
}

export default async function ApprovalsPage() {
  const [approvals, tools] = await Promise.all([api.approvals(), api.tools()]);
  const toolMap = new Map(tools.map((tool) => [tool.id, tool]));
  const pending = approvals.filter((a) => a.status === "pending");
  const resolved = approvals.filter((a) => a.status !== "pending");

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <h1>Approvals</h1>
          <p className="muted">Review proposed tool actions before they execute.</p>
        </div>
        {pending.length > 0 ? (
          <span className="pill pending">
            <Clock size={11} style={{ marginRight: 5 }} />
            {pending.length} pending
          </span>
        ) : (
          <span className="pill success">
            <ShieldCheck size={11} style={{ marginRight: 5 }} />
            All clear
          </span>
        )}
      </div>

      {approvals.length === 0 ? (
        <div className="surface anim-fade-up">
          <div className="empty-state">
            No approvals yet. When an agent proposes a gated tool, it will appear here for review.
          </div>
        </div>
      ) : (
        <div className="stack">
          {pending.length > 0 && (
            <section className="surface anim-fade-up">
              <div className="section-bar">
                <div>
                  <h2>Pending Review</h2>
                  <p className="muted">These tool calls are waiting for your decision.</p>
                </div>
              </div>
              <div className="data-list">
                {pending.map((approval, i) => (
                  <div className="approval-card anim-row" key={approval.id} style={{ animationDelay: `${i * 50}ms` }}>
                    <div className="approval-card-head">
                      <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                        <span className="row-icon-badge warn">
                          <Clock size={14} strokeWidth={2} />
                        </span>
                        <div>
                          <p className="row-title">
                            {formatToolName(
                              approval.tool_name,
                              toolMap.get(approval.tool_id ?? "")?.mcp_remote_name ?? null,
                              toolMap.get(approval.tool_id ?? "")?.mcp_server_name ?? null
                            )}
                          </p>
                          <p className="approval-raw-name">{approval.tool_name}</p>
                        </div>
                      </div>
                      <div className="toolbar">
                        <span className="pill pending">Pending</span>
                        <Link className="btn secondary" href={`/runs/${approval.run_id}`}>
                          <ExternalLink size={13} />
                          View run
                        </Link>
                      </div>
                    </div>
                    <pre className="pre">{JSON.stringify(approval.tool_args, null, 2)}</pre>
                    <ApprovalActions id={approval.id} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {resolved.length > 0 && (
            <section className="surface anim-fade-up" style={{ animationDelay: "80ms" }}>
              <div className="section-bar">
                <div>
                  <h2>Resolved</h2>
                  <p className="muted">Previously actioned approvals.</p>
                </div>
              </div>
              <div className="data-list">
                {resolved.map((approval, i) => (
                  <div className="data-row anim-row" key={approval.id} style={{ animationDelay: `${i * 30}ms` }}>
                    <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                      <span className={`row-icon-badge ${approval.status === "approved" ? "success" : "danger"}`}>
                        {approval.status === "approved" ? <ShieldCheck size={14} /> : <ShieldX size={14} />}
                      </span>
                      <div>
                        <p className="row-title">
                          {formatToolName(
                            approval.tool_name,
                            toolMap.get(approval.tool_id ?? "")?.mcp_remote_name ?? null,
                            toolMap.get(approval.tool_id ?? "")?.mcp_server_name ?? null
                          )}
                        </p>
                        <p className="approval-raw-name">{approval.tool_name}</p>
                      </div>
                    </div>
                    <div className="toolbar">
                      <span className={approval.status === "approved" ? "pill success" : "pill danger"}>
                        {approval.status}
                      </span>
                      <Link className="btn secondary" href={`/runs/${approval.run_id}`}>
                        <ExternalLink size={13} />
                        View run
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
