export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

export type Agent = {
  id: string;
  name: string;
  type: string;
  instructions: string;
  model_provider: string;
  model_name: string;
  temperature: number;
  approval_required: boolean;
  enable_web_search: boolean;
  resource_ids: string[];
  tool_ids: string[];
};

export type Resource = {
  id: string;
  name: string;
  raw_text: string;
  status: string;
};

export type Tool = {
  id: string;
  name: string;
  description: string;
  input_schema?: Record<string, unknown>;
  approval_required: boolean;
  mcp_server_name?: string | null;
  mcp_server_url?: string | null;
  mcp_transport?: string | null;
  mcp_remote_name?: string | null;
  mcp_headers?: Record<string, string> | null;
};

export type RunAuditNode = {
  id: string;
  kind: string;
  title: string;
  subtitle?: string | null;
  status: string;
  step_index: number;
  data: Record<string, unknown>;
};

export type RunAuditEdge = {
  id: string;
  from: string;
  to: string;
  label?: string | null;
};

export type RunAuditGraph = {
  nodes: RunAuditNode[];
  edges: RunAuditEdge[];
};

export type Run = {
  id: string;
  agent_id: string;
  input: string;
  output?: string;
  status: string;
  created_at?: string;
  proposed_tool_id?: string | null;
  proposed_tool_name?: string;
  proposed_tool_args?: Record<string, unknown>;
  created_ticket_id?: string;
  steps?: RunStep[];
  audit_graph?: RunAuditGraph;
};

export type RunStep = {
  id: string;
  step_index: number;
  step_type: string;
  status: string;
  output: Record<string, unknown>;
};

export type Approval = {
  id: string;
  run_id: string;
  tool_id?: string | null;
  tool_name: string;
  tool_args: Record<string, unknown>;
  status: string;
};

export type Ticket = {
  id: string;
  title: string;
  description: string;
  priority: string;
  labels: string[];
  status: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
}

export type AppConfig = {
  chat_provider: string;
  chat_model: string;
  models: Record<string, { id: string; label: string }[]>;
  available_providers: Record<string, boolean>;
};

export const api = {
  config: () => request<AppConfig>("/config"),
  agents: () => request<Agent[]>("/agents"),
  agent: (id: string) => request<Agent>(`/agents/${id}`),
  createAgent: (payload: Partial<Agent>) =>
    request<Agent>("/agents", { method: "POST", body: JSON.stringify(payload) }),
  updateAgent: (agentId: string, payload: Partial<Agent>) =>
    request<Agent>(`/agents/${agentId}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteAgent: (agentId: string) =>
    fetch(`${API_BASE_URL}/agents/${agentId}`, { method: "DELETE", cache: "no-store" }),
  attachToolToAgent: (agentId: string, toolId: string) =>
    request<Agent>(`/agents/${agentId}/tools/${toolId}`, { method: "POST" }),
  resources: () => request<Resource[]>("/resources"),
  createResource: (payload: { name: string; raw_text: string }) =>
    request<Resource>("/resources/text", { method: "POST", body: JSON.stringify(payload) }),
  deleteResource: (resourceId: string) =>
    fetch(`${API_BASE_URL}/resources/${resourceId}`, { method: "DELETE", cache: "no-store" }),
  uploadResource: async (name: string, file: File): Promise<Resource> => {
    const form = new FormData();
    form.append("name", name);
    form.append("file", file);
    const response = await fetch(`${API_BASE_URL}/resources/upload`, { method: "POST", body: form, cache: "no-store" });
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  },
  tools: () => request<Tool[]>("/tools"),
  createTool: (payload: {
    name: string;
    description: string;
    input_schema?: Record<string, unknown>;
    approval_required?: boolean;
  }) => request<Tool>("/tools", { method: "POST", body: JSON.stringify(payload) }),
  syncMcpTools: (payload: { url: string; server_name?: string; transport?: string; headers?: Record<string, string> }) =>
    request<{ server: string; total_received: number; created: number; updated: number }>(
      "/tools/sync-mcp",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  runs: () => request<Run[]>("/runs"),
  run: (id: string) => request<Run>(`/runs/${id}`),
  createRun: (agentId: string, input: string) =>
    request<Run>(`/agents/${agentId}/runs`, { method: "POST", body: JSON.stringify({ input }) }),
  createRunStream: async (
    agentId: string,
    input: string,
    onEvent: (event: { type: string; [key: string]: any }) => void,
    signal?: AbortSignal
  ) => {
    const response = await fetch(`${API_BASE_URL}/agents/${agentId}/runs/stream`, {
      method: "POST",
      body: JSON.stringify({ input }),
      headers: { "Content-Type": "application/json" },
      signal,
    });
    if (!response.ok) {
      throw new Error(await response.text());
    }
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Streaming not supported by this browser");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundaryIndex: number;
      while ((boundaryIndex = buffer.indexOf("\n\n")) !== -1) {
        const chunk = buffer.slice(0, boundaryIndex).trim();
        buffer = buffer.slice(boundaryIndex + 2);
        if (!chunk) continue;
        const lines = chunk.split(/\r?\n/);
        const dataLines = lines.filter((line) => line.startsWith("data:"));
        if (dataLines.length === 0) continue;
        const data = dataLines.map((line) => line.slice(5)).join("\n");
        try {
          onEvent(JSON.parse(data));
        } catch (error) {
          console.error("Failed to parse stream event", error, data);
        }
      }
    }
  },
  approvals: () => request<Approval[]>("/approvals"),
  approve: (id: string) => request(`/approvals/${id}/approve`, { method: "POST" }),
  reject: (id: string) => request(`/approvals/${id}/reject`, { method: "POST" }),
  tickets: () => request<Ticket[]>("/tickets"),
};
