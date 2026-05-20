"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type SyncResult = { server: string; total_received: number; created: number; updated: number };

export function ToolsConfigPanel({
  onSyncComplete,
  onToolCreated,
}: {
  onSyncComplete?: (result: SyncResult) => void;
  onToolCreated?: () => void;
}) {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const syncFormRef = useRef<HTMLFormElement>(null);

  async function onSync(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSyncing(true);
    setErrorMessage(null);
    setSyncMessage(null);
    const form = new FormData(event.currentTarget);
    const url = String(form.get("server_url") ?? "").trim();
    const server_name = String(form.get("server_name") ?? "").trim() || undefined;
    const transport = String(form.get("transport") ?? "streamable_http");
    const rawHeaders = String(form.get("auth_headers") ?? "").trim();
    let headers: Record<string, string> | undefined;
    if (rawHeaders) {
      try {
        headers = JSON.parse(rawHeaders);
      } catch {
        setErrorMessage("Headers must be valid JSON, e.g. {\"Authorization\": \"Bearer token\"}");
        setSyncing(false);
        return;
      }
    }
    try {
      const result = await api.syncMcpTools({ url, server_name, transport, headers });
      setSyncMessage(
        `Synced "${result.server}": received ${result.total_received}, created ${result.created}, updated ${result.updated}.`
      );
      onSyncComplete?.(result);
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setErrorMessage(null);
    setSyncMessage(null);
    const form = new FormData(event.currentTarget);
    const server = String(form.get("manual_server_name") ?? "").trim();
    const remoteTool = String(form.get("manual_tool_name") ?? "").trim();
    const prefixedName = `mcp__${server}__${remoteTool}`;
    const description = String(form.get("description") ?? "").trim();
    const approvalRequired = form.get("approval_required") === "on";
    const rawSchema = String(form.get("input_schema") ?? "").trim();
    try {
      const schema = rawSchema ? (JSON.parse(rawSchema) as Record<string, unknown>) : { type: "object", properties: {} };
      await api.createTool({
        name: prefixedName,
        description,
        input_schema: schema,
        approval_required: approvalRequired,
      });
      setSyncMessage(`Created ${prefixedName}.`);
      onToolCreated?.();
      (event.currentTarget as HTMLFormElement).reset();
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Tool creation failed");
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="surface mt-16">
      <div className="section-bar">
        <div>
          <h2>MCP Configuration</h2>
          <p className="muted">Use sync for normal MCP setup. Add manually only when you need a local placeholder entry.</p>
        </div>
      </div>
      <div className="section-pad stack">
        <form className="stack" onSubmit={onSync} ref={syncFormRef}>
          <div className="grid grid-2">
            <div className="field no-margin">
              <label htmlFor="server_url">Server URL</label>
              <input
                id="server_url"
                name="server_url"
                placeholder="https://host/mcp"
                required
                type="url"
              />
            </div>
            <div className="field no-margin">
              <label htmlFor="transport">Transport</label>
              <select id="transport" name="transport" defaultValue="streamable_http">
                <option value="streamable_http">Streamable HTTP (default)</option>
                <option value="sse">SSE (legacy)</option>
                <option value="websocket">WebSocket</option>
              </select>
            </div>
          </div>
          <div className="field no-margin">
            <label htmlFor="auth_headers">
              Auth headers <span className="muted">(JSON — e.g. {`{"Authorization":"Bearer token"}`})</span>
            </label>
            <input
              id="auth_headers"
              name="auth_headers"
              placeholder='{"Authorization": "Bearer YOUR_TOKEN"}'
            />
          </div>
          <div className="field no-margin">
            <label htmlFor="server_name">Server name <span className="muted">(optional — auto-derived from URL)</span></label>
            <input id="server_name" name="server_name" placeholder="my_mcp_server" />
          </div>
          <div>
            <button className="btn" disabled={syncing} type="submit">
              {syncing ? "Syncing..." : "Sync MCP tools"}
            </button>
          </div>
        </form>
        <p className="muted">
          Connects directly to the MCP server using the LangChain MCP client and imports all exposed tools.
          Use <code>streamable_http</code> for modern servers, <code>sse</code> for older ones.
          If the server requires auth, paste your token as a JSON headers object above.
        </p>

        <details className="advanced-block">
          <summary>Advanced: add one tool manually</summary>
          <form className="stack mt-16" onSubmit={onCreate}>
            <div className="grid grid-2">
              <div className="field">
                <label htmlFor="manual_server_name">Server</label>
                <input id="manual_server_name" name="manual_server_name" placeholder="acme" required />
              </div>
              <div className="field">
                <label htmlFor="manual_tool_name">Tool</label>
                <input id="manual_tool_name" name="manual_tool_name" placeholder="web_search" required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="description">Description</label>
              <input id="description" name="description" placeholder="Search public web using MCP server." required />
            </div>
            <div className="field">
              <label htmlFor="input_schema">Input schema (JSON)</label>
              <textarea
                id="input_schema"
                name="input_schema"
                defaultValue='{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}'
              />
            </div>
            <div className="toolbar">
              <label className="check-row no-margin">
                <input defaultChecked name="approval_required" type="checkbox" />
                <span>Approval required</span>
              </label>
              <button className="btn secondary" disabled={creating}>
                {creating ? "Creating..." : "Add MCP tool"}
              </button>
            </div>
          </form>
        </details>
      </div>
      {syncMessage ? <div className="section-pad"><span className="pill success">{syncMessage}</span></div> : null}
      {errorMessage ? <div className="section-pad"><span className="pill pending">{errorMessage}</span></div> : null}
    </section>
  );
}
