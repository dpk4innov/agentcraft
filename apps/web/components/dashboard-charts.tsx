type DonutSegment = {
  label: string;
  value: number;
  color: string;
};

function sum(values: DonutSegment[]) {
  return values.reduce((acc, item) => acc + item.value, 0);
}

function donutGradient(segments: DonutSegment[]) {
  const total = sum(segments);
  if (total <= 0) return "conic-gradient(rgba(255,255,255,0.08) 0deg 360deg)";

  let cursor = 0;
  const parts = segments.map((segment) => {
    const start = cursor;
    const span = (segment.value / total) * 360;
    cursor += span;
    return `${segment.color} ${start}deg ${cursor}deg`;
  });

  return `conic-gradient(${parts.join(", ")})`;
}

function percent(value: number, total: number) {
  if (total <= 0) return "0%";
  return `${Math.round((value / total) * 100)}%`;
}

function ChartCard({
  title,
  subtitle,
  centerLabel,
  totalLabel,
  segments,
  footer,
}: {
  title: string;
  subtitle: string;
  centerLabel: string;
  totalLabel: string;
  segments: DonutSegment[];
  footer: string[];
}) {
  const total = sum(segments);
  return (
    <section className="chart-card">
      <div className="chart-card-head">
        <div>
          <h3>{title}</h3>
          <p className="muted">{subtitle}</p>
        </div>
      </div>
      <div className="chart-card-body">
        <div className="donut" style={{ background: donutGradient(segments) }}>
          <div className="donut-inner">
            <span className="donut-value">{centerLabel}</span>
            <span className="donut-total">{totalLabel}</span>
          </div>
        </div>
        <div className="chart-legend">
          {segments.map((segment) => (
            <div className="legend-item" key={segment.label}>
              <span className="legend-swatch" style={{ background: segment.color }} />
              <span className="legend-label">{segment.label}</span>
              <span className="legend-value">{segment.value} ({percent(segment.value, total)})</span>
            </div>
          ))}
        </div>
      </div>
      <div className="chart-card-footer">
        {footer.map((line) => (
          <span className="pill" key={line}>{line}</span>
        ))}
      </div>
    </section>
  );
}

export function DashboardCharts({
  runs,
  agents,
  tools,
}: {
  runs: { status: string }[];
  agents: { enable_web_search?: boolean }[];
  tools: { mcp_server_url?: string | null; mcp_server_name?: string | null }[];
}) {
  const completed = runs.filter((run) => run.status === "completed").length;
  const failed = runs.filter((run) => run.status === "failed" || run.status === "rejected").length;
  const other = Math.max(runs.length - completed - failed, 0);

  const mcpTools = tools.filter((tool) => Boolean(tool.mcp_server_url));
  const builtinTools = tools.filter((tool) => !tool.mcp_server_url);
  const mcpServerCount = new Set(
    mcpTools.map((tool) => tool.mcp_server_name ?? tool.mcp_server_url ?? "mcp")
  ).size;

  const webSearchEnabled = agents.filter((agent) => agent.enable_web_search).length;
  const webSearchDisabled = Math.max(agents.length - webSearchEnabled, 0);

  return (
    <div className="chart-grid">
      <ChartCard
        title="Run Outcomes"
        subtitle="Successful vs failed runs across the workspace."
        centerLabel={`${completed}`}
        totalLabel={`of ${runs.length} runs`}
        segments={[
          { label: "Successful", value: completed, color: "var(--success)" },
          { label: "Failed", value: failed, color: "var(--danger)" },
          { label: "Other", value: other, color: "var(--warn)" },
        ]}
        footer={[
          `${completed} successful`,
          `${failed} failed`,
        ]}
      />

      <ChartCard
        title="MCP Coverage"
        subtitle="How many tools are MCP-backed, and how many servers are connected."
        centerLabel={`${mcpServerCount}`}
        totalLabel={`MCP servers`}
        segments={[
          { label: "MCP tools", value: mcpTools.length, color: "var(--accent)" },
          { label: "Built-in", value: builtinTools.length, color: "var(--cyan)" },
        ]}
        footer={[
          `${mcpTools.length} MCP tools`,
          `${mcpServerCount} servers`,
        ]}
      />

      <ChartCard
        title="Agent Pool"
        subtitle="Agents with live web search enabled vs disabled."
        centerLabel={`${agents.length}`}
        totalLabel="agents"
        segments={[
          { label: "Web search on", value: webSearchEnabled, color: "var(--accent-2)" },
          { label: "Web search off", value: webSearchDisabled, color: "var(--muted)" },
        ]}
        footer={[
          `${webSearchEnabled} search-enabled`,
          `${webSearchDisabled} search-off`,
        ]}
      />
    </div>
  );
}
