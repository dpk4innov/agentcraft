"use client";

import { useMemo, useState } from "react";
import { api, Agent, Tool } from "@/lib/api";
import { ToolsConfigPanel } from "@/components/tools-config-panel";

type SyncResult = { server: string; total_received: number; created: number; updated: number };

export function McpIntegrationsWorkspace({
  initialAgents,
  initialTools,
}: {
  initialAgents: Agent[];
  initialTools: Tool[];
}) {
  const [tools, setTools] = useState(initialTools);
  const [lastSync, setLastSync] = useState<{
    server: string; at: string; received: number; created: number; updated: number;
  } | null>(null);

  const mcpTools = tools.filter((t) => Boolean(t.mcp_server_url));

  // Group by server for the status display
  const serverMap = useMemo(() => {
    return mcpTools.reduce<Record<string, { count: number; url?: string | null }>>((acc, t) => {
      const s = t.mcp_server_name ?? "unknown";
      acc[s] = { count: (acc[s]?.count ?? 0) + 1, url: t.mcp_server_url };
      return acc;
    }, {});
  }, [mcpTools]);

  async function refreshTools() {
    const next = await api.tools();
    setTools(next);
  }

  function onSyncComplete(result: SyncResult) {
    setLastSync({ server: result.server, at: new Date().toISOString(), received: result.total_received, created: result.created, updated: result.updated });
    void refreshTools();
  }

  const step1 = Boolean(lastSync?.server);
  const step2 = mcpTools.length > 0;

  return (
    <div className="stack">

      {/* Setup flow */}
      <section className="surface">
        <div className="section-bar">
          <div><h2>Setup</h2><p className="muted">Connect a server and sync its tools.</p></div>
        </div>
        <div className="step-strip section-pad">
          <div className={`step-chip ${step1 ? "done" : ""}`}>1. Connect Server</div>
          <div className={`step-chip ${step2 ? "done" : ""}`}>2. Sync Tools</div>
          <div className={`step-chip ${step2 ? "done" : ""}`}>3. Attach via Agent editor</div>
        </div>
      </section>

      {/* Server connection status */}
      {Object.keys(serverMap).length > 0 && (
        <section className="surface">
          <div className="section-bar">
            <div><h2>Connected Servers</h2><p className="muted">Servers with imported tools.</p></div>
          </div>
          <div className="data-list">
              {Object.entries(serverMap).map(([server, info]) => (
                <div className="data-row" key={server}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className="wiz-avatar-lg ab-avatar" style={{ width: 34, height: 34, fontSize: 13, borderRadius: 8 }}>
                      {server[0]?.toUpperCase() ?? "M"}
                    </span>
                    <div>
                      <p className="row-title" style={{ textTransform: "capitalize" }}>{server.replace(/_/g, " ")}</p>
                      <p className="row-copy">{info.count} tool{info.count !== 1 ? "s" : ""} imported</p>
                      {info.url ? <p className="row-copy">{info.url}</p> : null}
                    </div>
                  </div>
                  <span className="pill success">Connected</span>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Last sync summary */}
      {lastSync && (
        <section className="surface">
          <div className="section-bar">
            <div><h2>Last Sync</h2></div>
          </div>
          <div className="status-grid section-pad">
            <div>
              <p className="row-title">Server</p>
              <p className="row-copy">{lastSync.server}</p>
            </div>
            <div>
              <p className="row-title">Time</p>
              <p className="row-copy">{new Date(lastSync.at).toLocaleString()}</p>
            </div>
            <div>
              <p className="row-title">Result</p>
              <p className="row-copy">received {lastSync.received} · created {lastSync.created} · updated {lastSync.updated}</p>
            </div>
          </div>
        </section>
      )}

      {/* Configuration */}
      <ToolsConfigPanel onSyncComplete={onSyncComplete} onToolCreated={() => void refreshTools()} />
    </div>
  );
}
