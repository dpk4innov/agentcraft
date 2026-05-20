# Current Design

## Overview

This project is an Agent Builder MVP with:

- a FastAPI backend in `api/`
- a Next.js frontend in `apps/web/`
- SQLite by default for local persistence
- a lightweight LangGraph runtime boundary for agent runs
- a local tool catalog that can include both built-in tools and imported MCP-backed tools

The current design is a hybrid MVP:

- model-side tool calling can use provider/library support
- product workflow, approvals, tool catalog, and MCP wiring are owned by this app

## Main Runtime Shape

An agent run currently follows this sequence:

```text
retrieve_context
-> generate_response
-> approval_gate
```

This flow is defined in [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:89).

The graph is linear today. It does not yet implement a full iterative agent loop such as:

```text
model -> tool -> model -> tool -> finish
```

## What LangGraph Is Doing

LangGraph is used as a simple orchestration skeleton, not yet as a full agent framework runtime.

Today it is responsible for:

- defining explicit run nodes
- passing state between nodes
- compiling and invoking the run graph

It is not currently providing:

- built-in approval management
- MCP discovery or execution
- native agent-to-tool attachment logic
- durable resume/checkpoint workflows in active use
- multi-step planner/executor loops

In short:

- LangGraph owns the run structure
- the application owns the product behavior inside each step

## Current Run Flow

### 1. Retrieve Context

The runtime loads resources attached to the agent and retrieves relevant context for the user input.

Relevant code:

- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:37)
- [api/app/services/retrieval.py](/home/dj/ZenAgent/api/app/services/retrieval.py)

The run timeline is persisted through `RunStep` records.

### 2. Generate Response

The runtime loads tools attached to the agent, builds the prompt, and asks the model to either:

- answer normally, or
- propose one tool call

Relevant code:

- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:47)
- [api/app/services/llm.py](/home/dj/ZenAgent/api/app/services/llm.py)

### 3. Approval Gate And Tool Loop

If the model proposes a tool call, the run either:

- pauses for approval when the tool requires approval, or
- executes the tool immediately when approval is not required

For approved or auto-run tools, the result is written into the run history and the LangGraph flow returns to another model turn. This allows one run to use multiple tools sequentially.

When approval is needed, the app:

- creates an `Approval` record
- marks the run as `approval_pending`
- persists an `approval_required` step

If no tool is proposed in the current turn, the run is marked completed.

Relevant code:

- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:68)

## How Tool Calling Works

### Tool Catalog

Tools are stored as local database records in the `Tool` table.

Relevant code:

- [api/app/models.py](/home/dj/ZenAgent/api/app/models.py:56)
- [api/app/routers/tools.py](/home/dj/ZenAgent/api/app/routers/tools.py:14)

This means the app has a local catalog regardless of whether a tool is:

- built in, like `create_ticket`
- manually added
- imported from an MCP server

### Agent Attachments

Agents do not see all tools automatically. They only use tools attached through the `AgentTool` link table.

Relevant code:

- [api/app/models.py](/home/dj/ZenAgent/api/app/models.py:15)
- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:48)

### Model-Side Tool Selection

When Gemini is enabled, tool definitions are passed to the provider SDK as function declarations.

Relevant code:

- [api/app/services/llm.py](/home/dj/ZenAgent/api/app/services/llm.py:31)
- [api/app/services/llm.py](/home/dj/ZenAgent/api/app/services/llm.py:85)

This is the most native part of the current design. The provider can choose a tool call based on the declared schema.

The current loop allows:

- at most one tool proposal per model turn
- multiple sequential tool calls across the full run
- repeated turns of `model -> tool -> model`

It does not support parallel tool calls in a single turn.

### LLM Requirement

Tool-calling runs are now always LLM-driven.

Current behavior:

- `CHAT_PROVIDER` must be `gemini`
- `GEMINI_API_KEY` must be configured
- there is no deterministic local tool-decision fallback anymore

If the LLM is not configured, agent runs fail instead of silently switching to app-owned tool selection logic.

## How MCP Works Today

MCP support in this repo is implemented as app-owned integration glue around a simplified HTTP convention.

### Server Registry

MCP servers are configured through `MCP_SERVER_URLS`.

Relevant code:

- [api/app/config.py](/home/dj/ZenAgent/api/app/config.py:11)
- [api/app/services/mcp_client.py](/home/dj/ZenAgent/api/app/services/mcp_client.py:17)

The current registry accepts either:

- a simple URL string, which is treated as an HTTP MCP endpoint
- a connection object compatible with LangChain MCP client configuration, such as `{ "transport": "http", "url": "http://localhost:3000/mcp" }`

### Tool Sync

The app can sync tools from a configured server by calling:

```text
POST /tools/sync-mcp/{server_name}
```

That endpoint:

- builds a LangChain `MultiServerMCPClient` connection for that server
- calls the adapter's tool discovery path
- reads tool metadata from the MCP server through the client
- stores or updates local `Tool` records
- prefixes names using `mcp__{server_name}__{tool_name}`

Relevant code:

- [api/app/routers/tools.py](/home/dj/ZenAgent/api/app/routers/tools.py:35)
- [api/app/services/mcp_client.py](/home/dj/ZenAgent/api/app/services/mcp_client.py:63)

Important behavior:

- MCP tools appear in the app only after sync
- simply configuring a server does not automatically populate the catalog

### Tool Execution

When a synced MCP tool is executed, the app detects the `mcp__` prefix, rebuilds the matching LangChain MCP client connection, loads the remote tools for that server, finds the requested tool, and invokes it through the adapter.

Relevant code:

- [api/app/services/tool_executor.py](/home/dj/ZenAgent/api/app/services/tool_executor.py:8)
- [api/app/services/mcp_client.py](/home/dj/ZenAgent/api/app/services/mcp_client.py:85)

This means the app now uses a real MCP client layer for both discovery and execution, while still keeping the local catalog, approvals, and attachment model in app code.

## Approvals

Approvals are owned entirely by the application.

The current approval model is:

- model proposes a tool
- runtime creates an `Approval` row
- run status becomes `approval_pending`
- user approves or rejects through approval endpoints/UI
- tool execution happens only after approval
- after approval, the run resumes and LangGraph continues orchestrating the next turn

Relevant code:

- [api/app/models.py](/home/dj/ZenAgent/api/app/models.py:89)
- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:68)
- [api/app/routers/approvals.py](/home/dj/ZenAgent/api/app/routers/approvals.py)

This means approvals are not a LangGraph feature in this project. LangGraph only runs the step that creates the approval state.

## Audit And History

The project keeps a persisted run timeline using:

- `Run`
- `RunStep`
- `Approval`

Relevant code:

- [api/app/models.py](/home/dj/ZenAgent/api/app/models.py:68)
- [api/app/services/agent_runtime.py](/home/dj/ZenAgent/api/app/services/agent_runtime.py:11)

This gives the app a lightweight audit trail of:

- run start
- retrieved context
- generated response
- proposed tool
- approval requirement
- completion

## Frontend Model

The frontend reflects the backend's local catalog and workflow state.

### Tools Page

The tools page displays all local tools from the API catalog.

Relevant code:

- [apps/web/app/tools/page.tsx](/home/dj/ZenAgent/apps/web/app/tools/page.tsx:3)

This includes:

- built-in tools
- manually added tools
- synced MCP tools

### MCP Integrations Page

The MCP integrations page is a workflow UI on top of the same catalog. It:

- syncs tools from configured MCP servers
- filters tools whose names start with `mcp__`
- allows attaching imported tools to agents

Relevant code:

- [apps/web/components/tools-config-panel.tsx](/home/dj/ZenAgent/apps/web/components/tools-config-panel.tsx)
- [apps/web/components/mcp-integrations-workspace.tsx](/home/dj/ZenAgent/apps/web/components/mcp-integrations-workspace.tsx:21)

## What Is Custom vs Library-Managed

### Library-Managed Today

- FastAPI request handling
- SQLModel persistence layer
- LangGraph node graph orchestration
- Gemini function/tool declaration support through the provider SDK

### Custom App Logic Today

- tool catalog design
- agent-to-tool attachment model
- MCP server registry and sync flow
- `mcp__{server}__{tool}` naming convention
- local persistence of discovered MCP tools
- approval creation and lifecycle
- run timeline persistence
- frontend pages for tools, approvals, and MCP management

## Architectural Characterization

The current system is best described as:

- LangGraph-inspired runtime orchestration
- provider-native tool selection when Gemini is enabled
- app-owned approval workflow
- app-owned MCP catalog and execution glue

This is a practical MVP architecture because it keeps product behavior explicit and easy to control, while still leaving room to replace parts of the MCP plumbing with a more native client/runtime later.
