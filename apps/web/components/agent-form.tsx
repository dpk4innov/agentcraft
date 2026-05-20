"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { api, Agent, Resource, Tool } from "@/lib/api";

type Step = 0 | 1 | 2;

const STEPS = ["Agent details", "Knowledge", "Tools"] as const;

function toolFnName(name: string) {
  const remote = name.split("__").slice(2).join(" ");
  if (name.startsWith("mcp__")) return remote.replace(/_/g, " ");
  return name.replace(/_/g, " ");
}
function toolServerLabel(tool: Tool) {
  return tool.mcp_server_name ?? (tool.name.startsWith("mcp__") ? tool.name.split("__")[1] ?? null : null);
}
function iconLabel(str: string) {
  return str.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase() || "??";
}

const PALETTE = [
  ["rgba(99,102,241,0.18)", "#818cf8"],
  ["rgba(16,185,129,0.15)", "#34d399"],
  ["rgba(245,158,11,0.15)", "#fbbf24"],
  ["rgba(239,68,68,0.15)", "#f87171"],
  ["rgba(168,85,247,0.15)", "#c084fc"],
  ["rgba(14,165,233,0.15)", "#38bdf8"],
] as const;
const pickColor = (key: string) =>
  PALETTE[Math.abs([...key].reduce((a, c) => a + c.charCodeAt(0), 0)) % PALETTE.length];

export function AgentForm({
  resources,
  tools,
  initialAgent,
  submitLabel = "Create agent",
  defaultModelProvider = "gemini",
  defaultModelName = "gemini-2.5-flash",
  availableModels = {},
  availableProviders = {},
}: {
  resources: Resource[];
  tools: Tool[];
  initialAgent?: Agent;
  submitLabel?: string;
  defaultModelProvider?: string;
  defaultModelName?: string;
  availableModels?: Record<string, { id: string; label: string }[]>;
  availableProviders?: Record<string, boolean>;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toolSearch, setToolSearch] = useState("");
  const [activeCat, setActiveCat] = useState("all");
  const [selectedProvider, setSelectedProvider] = useState(initialAgent?.model_provider ?? defaultModelProvider);
  const [selectedModel, setSelectedModel] = useState(initialAgent?.model_name ?? defaultModelName);

  const providerOptions = Object.keys(availableModels).length > 0
    ? Object.keys(availableModels)
    : [selectedProvider];
  const baseModelOptions = availableModels[selectedProvider] ?? [];
  const modelOptions = baseModelOptions.some((m) => m.id === selectedModel)
    ? baseModelOptions
    : [{ id: selectedModel, label: selectedModel }, ...baseModelOptions];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const resourceIds = resources.filter((r) => form.get(`resource:${r.id}`)).map((r) => r.id);
    const toolIds = tools.filter((t) => form.get(`tool:${t.id}`)).map((t) => t.id);
    const payload = {
      name: String(form.get("name")),
      type: String(form.get("type")),
      instructions: String(form.get("instructions")),
      model_provider: selectedProvider,
      model_name: selectedModel,
      temperature: Number(form.get("temperature")),
      approval_required: form.get("approval_required") === "on",
      enable_web_search: form.get("enable_web_search") === "on",
      resource_ids: resourceIds,
      tool_ids: toolIds,
    };
    try {
      const agent = initialAgent
        ? await api.updateAgent(initialAgent.id, payload)
        : await api.createAgent(payload);
      router.push(`/agents/${agent.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save agent.");
      setSaving(false);
    }
  }

  // Tool filtering
  const builtinTools = tools.filter((t) => !t.mcp_server_url);
  const mcpServers   = [...new Set(tools.filter((t) => t.mcp_server_url).map((t) => toolServerLabel(t) ?? "mcp"))];
  const categories   = [
    { id: "all", label: "All", count: tools.length },
    ...(builtinTools.length ? [{ id: "builtin", label: "Built-in", count: builtinTools.length }] : []),
    ...mcpServers.map((s) => ({ id: s, label: s.replace(/_/g, " "), count: tools.filter((t) => toolServerLabel(t) === s).length })),
  ];
  const visibleTools = tools.filter((t) => {
    const q = toolSearch.toLowerCase();
    if (!toolFnName(t.name).toLowerCase().includes(q)) return false;
    if (activeCat === "all") return true;
    if (activeCat === "builtin") return !t.mcp_server_url;
    return toolServerLabel(t) === activeCat;
  });

  return (
    <form ref={formRef} className="wiz-form" onSubmit={onSubmit}>
      <div className="wiz-outer surface">

        {/* ── Step indicator ─────────────────────────────────────── */}
        <div className="wiz-steps">
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              className={`wiz-step${step === i ? " active" : ""}${i < step ? " done" : ""}`}
              onClick={() => setStep(i as Step)}
            >
              <span className="wiz-step-num">{i < step ? "✓" : i + 1}</span>
              {label}
            </button>
          ))}
        </div>

        {/* ── Scrollable content area ─────────────────────────────── */}
        <div className="wiz-content">

          {/* Step 0: Agent details — always mounted so FormData can read the fields */}
          <div className="wiz-detail-body" style={{ display: step === 0 ? undefined : "none" }}>

            {/* Identity block */}
            <div className="wiz-block">
              <div className="wiz-block-label">Identity</div>
              <div className="wiz-identity-row">
                <div className="ab-avatar wiz-avatar-lg">
                  {(initialAgent?.name ?? "A")[0].toUpperCase()}
                </div>
                <div className="wiz-identity-fields">
                  <div className="field no-margin">
                    <label htmlFor="name">Agent name</label>
                    <input id="name" name="name" required defaultValue={initialAgent?.name ?? ""} placeholder="e.g. Support Agent" className="wiz-input-lg" />
                  </div>
                  <div className="field no-margin">
                    <label htmlFor="type">Type</label>
                    <select id="type" name="type" defaultValue={initialAgent?.type ?? "custom"}>
                      <option value="research">Research</option>
                      <option value="knowledge">Knowledge</option>
                      <option value="marketing">Marketing</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Instructions block */}
            <div className="wiz-block">
              <div className="wiz-block-label">Instructions</div>
              <p className="muted" style={{ marginBottom: 10, fontSize: 13 }}>Tell the agent its role, tone, and when to use tools or search.</p>
              <textarea
                name="instructions"
                required
                rows={6}
                className="wiz-textarea"
                placeholder="You are an expert in… Use attached resources first, keep answers concise, and propose tools only when an action is required."
                defaultValue={initialAgent?.instructions ?? ""}
              />
            </div>

            {/* Settings block */}
            <div className="wiz-block">
              <div className="wiz-block-label">Model settings</div>
              <div className="wiz-model-row">
                <div className="field no-margin">
                  <label>Provider</label>
                  <select
                    value={selectedProvider}
                    onChange={(e) => {
                      const p = e.target.value;
                      setSelectedProvider(p);
                      const first = availableModels[p]?.[0]?.id;
                      if (first) setSelectedModel(first);
                    }}
                  >
                    {providerOptions.map((p) => {
                      const hasKey = availableProviders[p] !== false;
                      return (
                        <option key={p} value={p}>
                          {p}{!hasKey ? " (no API key)" : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="field no-margin" style={{ flex: 2 }}>
                  <label>Model</label>
                  <select
                    value={selectedModel}
                    onChange={(e) => setSelectedModel(e.target.value)}
                  >
                    {modelOptions.map((m) => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              {availableProviders[selectedProvider] === false && (
                <p style={{ fontSize: 12, color: "var(--warn)", marginTop: 8 }}>
                  ⚠ No API key for <strong>{selectedProvider}</strong> — add <code>{selectedProvider.toUpperCase()}_API_KEY</code> to <code>api/.env</code> before running.
                </p>
              )}
              <div className="wiz-settings-grid">
                <div className="wiz-temp-box">
                  <label className="wiz-setting-label">Temperature</label>
                  <p className="muted" style={{ fontSize: 12, marginBottom: 10 }}>Higher = more creative. Lower = more focused.</p>
                  <div className="ab-temp-row">
                    <input
                      name="temperature"
                      type="range" min="0" max="2" step="0.1"
                      defaultValue={initialAgent?.temperature ?? 0.2}
                      className="ab-range"
                      onInput={(e) => {
                        const el = e.currentTarget.nextElementSibling as HTMLElement;
                        if (el) el.textContent = e.currentTarget.value;
                      }}
                    />
                    <span className="ab-range-val">{initialAgent?.temperature ?? 0.2}</span>
                  </div>
                </div>
                <div className="wiz-toggles">
                  <label className="ab-toggle-row">
                    <span className="ab-toggle-text">
                      <strong>Require approval</strong>
                      <span className="muted">Every tool call needs manual sign-off</span>
                    </span>
                    <span className="ab-switch">
                      <input name="approval_required" type="checkbox" defaultChecked={initialAgent ? initialAgent.approval_required : true} />
                      <span className="ab-switch-track" />
                    </span>
                  </label>
                  <label className="ab-toggle-row">
                    <span className="ab-toggle-text">
                      <strong>Web search</strong>
                      <span className="muted">Live Gemini search when resources fall short</span>
                    </span>
                    <span className="ab-switch">
                      <input name="enable_web_search" type="checkbox" defaultChecked={initialAgent?.enable_web_search ?? false} />
                      <span className="ab-switch-track" />
                    </span>
                  </label>
                </div>
              </div>
            </div>

          </div>

          {/* Step 1: Knowledge — always mounted */}
          <div className="wiz-tab-body" style={{ display: step === 1 ? undefined : "none" }}>
            <div className="wiz-tab-header">
              <strong>Knowledge sources</strong>
              <span className="muted">Select the resources this agent can retrieve from.</span>
            </div>
            {resources.length === 0 ? (
              <div className="ab-empty"><p>No resources yet.</p><p className="muted">Add a resource first.</p></div>
            ) : (
              <div className="wiz-card-grid">
                {resources.map((r) => (
                  <label className="ab-big-card" key={r.id}>
                    <input name={`resource:${r.id}`} type="checkbox" defaultChecked={initialAgent?.resource_ids.includes(r.id) ?? false} className="ab-checkbox" />
                    <span className="ab-big-icon" style={{ background: "rgba(16,185,129,0.15)", color: "var(--success)" }}>
                      {iconLabel(r.name)}
                    </span>
                    <span className="ab-big-body">
                      <span className="ab-big-name">{r.name}</span>
                      <span className="ab-big-desc">{r.status}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Step 2: Tools — always mounted */}
          <div className="wiz-tools-layout" style={{ display: step === 2 ? undefined : "none" }}>
            <div className="wiz-tools-sidebar">
              <div className="ab-search-wrap">
                <input className="ab-search" placeholder="Search tools…" value={toolSearch}
                  onChange={(e) => { setToolSearch(e.target.value); setActiveCat("all"); }} />
              </div>
              <p className="ab-sidebar-heading">Categories</p>
              {categories.map((cat) => (
                <button key={cat.id} type="button"
                  className={`ab-cat-row${activeCat === cat.id ? " active-cat" : ""}`}
                  onClick={() => setActiveCat(cat.id)}>
                  <span className="ab-cat-label">{cat.label}</span>
                  <span className="ab-cat-count">{cat.count}</span>
                </button>
              ))}
            </div>
            <div className="wiz-tools-content">
              <div className="wiz-tab-header">
                <strong>Tools</strong>
                <span className="muted">Tools enable the agent to take actions when relevant to the task.</span>
              </div>
              {tools.length === 0 ? (
                <div className="ab-empty"><p>No tools yet.</p><p className="muted">Import MCP tools or seed local ones first.</p></div>
              ) : visibleTools.length === 0 ? (
                <div className="ab-empty"><p className="muted">No tools match your filter.</p></div>
              ) : (
                <div className="wiz-card-grid">
                  {visibleTools.map((t) => {
                    const server = toolServerLabel(t);
                    const [bg, fg] = server ? pickColor(server) : ["var(--accent-soft)", "var(--accent-2)"];
                    return <ToolBigCard key={t.id} tool={t} initialAgent={initialAgent} bg={bg} fg={fg} />;
                  })}
                </div>
              )}
            </div>
          </div>

        </div>{/* /wiz-content */}

        {/* ── Footer nav ─────────────────────────────────────────── */}
        <div className="wiz-footer">
          <div>{error ? <span className="inline-error">{error}</span> : null}</div>
          <div className="toolbar">
            {step > 0 && (
              <button type="button" className="btn secondary" onClick={() => setStep((s) => (s - 1) as Step)}>
                Back
              </button>
            )}
            {step < 2 ? (
              <button type="button" className="btn" onClick={() => setStep((s) => (s + 1) as Step)}>
                Next
              </button>
            ) : (
              <button type="submit" className="btn" disabled={saving}>
                {saving ? (initialAgent ? "Saving…" : "Creating…") : submitLabel}
              </button>
            )}
          </div>
        </div>

      </div>{/* /wiz-outer */}
    </form>
  );
}

function ToolBigCard({ tool, initialAgent, bg, fg }: { tool: Tool; initialAgent?: Agent; bg: string; fg: string }) {
  const [expanded, setExpanded] = useState(false);
  const label = tool.mcp_remote_name ? tool.mcp_remote_name.replace(/_/g, " ") : toolFnName(tool.name);
  const server = tool.mcp_server_name ?? null;
  const remote = tool.mcp_remote_name ?? null;
  return (
    <div className={`ab-big-card ab-big-card-tool${expanded ? " expanded" : ""}`}>
      <div className="ab-big-card-top">
        <input name={`tool:${tool.id}`} type="checkbox"
          defaultChecked={initialAgent ? initialAgent.tool_ids.includes(tool.id) : tool.name === "create_ticket"}
          className="ab-checkbox" />
        <span className="ab-big-icon" style={{ background: bg, color: fg }}>{iconLabel(label)}</span>
        <span className="ab-big-body">
          <span className="ab-big-name">{label}</span>
        </span>
        <span className={`pill ${tool.approval_required ? "pending" : "success"} ab-card-badge`}>
          {tool.approval_required ? "gated" : "auto"}
        </span>
        <button type="button" className="ab-desc-toggle" onClick={() => setExpanded((v) => !v)} title={expanded ? "Hide description" : "View description"}>
          {expanded ? "▲" : "▼"}
        </button>
      </div>
      {server || remote ? (
        <div className="ab-tool-meta">
          {server ? <span className="pill">server: {server}</span> : null}
          {remote ? <span className="pill">remote: {remote}</span> : null}
        </div>
      ) : null}
      {expanded && <p className="ab-big-desc-expanded">{tool.description}</p>}
    </div>
  );
}
