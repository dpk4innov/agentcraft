"use client";

import { useState } from "react";
import { ShieldCheck, Zap, ChevronDown, ChevronRight, Wrench } from "lucide-react";
import { Tool } from "@/lib/api";

function fnName(name: string) {
  return name.replace(/_/g, " ");
}

function toolLabel(tool: Tool) {
  return tool.mcp_remote_name ? tool.mcp_remote_name.replace(/_/g, " ") : fnName(tool.name);
}

function ServerGroup({ server, tools }: { server: string; tools: Tool[] }) {
  const [open, setOpen] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <section className="surface tc-server-tile">
      <button
        type="button"
        className="tc-group-header"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="tc-group-icon">
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </span>
        <span className="tc-group-avatar">
          {server[0]?.toUpperCase() ?? "M"}
        </span>
        <span className="tc-group-name">{server === "builtin" ? "Built-in" : server.replace(/_/g, " ")}</span>
        <span className="pill" style={{ marginLeft: "auto" }}>{tools.length} tool{tools.length !== 1 ? "s" : ""}</span>
      </button>

      {open && (
        <div className="data-list">
          {tools.map((tool) => {
            const label = toolLabel(tool);
            const isExpanded = expandedId === tool.id;
            return (
              <div className="tc-tool-row" key={tool.id}>
                <div className="tc-tool-main">
                  <span className="row-icon-badge">
                    {tool.mcp_server_url ? <Zap size={13} /> : <Wrench size={13} />}
                  </span>
                  <div className="tc-tool-body">
                    <p className="tc-tool-name">{label}</p>
                    {isExpanded && <p className="tc-tool-desc">{tool.description}</p>}
                  </div>
                  <div className="toolbar">
                    <span className={tool.approval_required ? "pill pending" : "pill success"}>
                      {tool.approval_required ? <><ShieldCheck size={11} style={{ marginRight: 4 }} />Approval</> : <><Zap size={11} style={{ marginRight: 4 }} />Auto</>}
                    </span>
                    <button
                      type="button"
                      className="btn secondary"
                      style={{ padding: "4px 10px", fontSize: 12 }}
                      onClick={() => setExpandedId(isExpanded ? null : tool.id)}
                    >
                      {isExpanded ? "Hide" : "Details"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ToolsCatalog({ initialTools }: { initialTools: Tool[] }) {
  const builtin = initialTools.filter((t) => !t.mcp_server_url);
  const mcp = initialTools.filter((t) => t.mcp_server_url);

  const serverMap = mcp.reduce<Record<string, Tool[]>>((acc, t) => {
    const s = t.mcp_server_name ?? "mcp";
    (acc[s] ??= []).push(t);
    return acc;
  }, {});

  if (initialTools.length === 0) {
    return (
      <section className="surface">
        <div className="empty-state">No tools yet. Import MCP tools or seed local ones first.</div>
      </section>
    );
  }

  return (
    <div className="stack">
      {builtin.length > 0 && <ServerGroup server="builtin" tools={builtin} />}
      {Object.entries(serverMap).map(([server, tools]) => (
        <ServerGroup key={server} server={server} tools={tools} />
      ))}
    </div>
  );
}
