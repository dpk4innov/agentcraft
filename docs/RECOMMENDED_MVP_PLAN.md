# Agent Builder + Workflow Automation MVP Plan

## Goal

Build one polished demo loop:

```text
Create agent -> attach knowledge -> run task -> retrieve context -> generate answer
-> propose ticket -> require approval -> create mock ticket -> show persisted run timeline
```

The MVP keeps LangGraph as the internal runtime boundary while avoiding durable graph resume/checkpointing until the workflow proves itself.

## Product Sections

- Dashboard: counts, recent runs, pending approvals.
- Agents: create, configure, attach resources/tools, and run tasks.
- Resources: paste knowledge and seed sample knowledge.
- Tools: view available tools such as `create_ticket` and optional `web_search`.
- Runs: inspect persisted execution timelines.
- Approvals: approve or reject pending tool actions.
- Tool-call example: `create_ticket` creates a local mock record as an execution result, not as a top-level product section.

## 3-Day MVP Scope

### Keep

- Next.js frontend.
- FastAPI backend.
- Postgres-ready persistence, with SQLite allowed for local smoke testing.
- pgvector-ready retrieval abstraction.
- OpenAI chat and embeddings via configuration.
- LangGraph-style run orchestration.
- One local `create_ticket` tool.
- Optional `web_search` research capability as a visible tool, disabled by default.
- Approval before any action tool execution.
- Persisted runs and run steps.
- Simple streaming step events after the non-streaming path works.

### Cut For Now

- Full visual workflow canvas.
- PDF, XLSX, and URL ingestion.
- Real Jira, Linear, Zendesk, or GitHub integrations.
- Multi-agent orchestration.
- Scheduling.
- RBAC.
- Billing or marketplace.
- Durable graph resume/checkpointing.
- Full token streaming if it slows the first reliable demo.

## Recommended Runtime Flow

```text
start
-> retrieve_context
-> optional_web_search
-> generate_response
-> prepare_tool_proposal
-> approval_gate
-> stop
```

Approval continues through normal API endpoints:

```text
POST /approvals/{id}/approve
-> validate tool args
-> execute create_ticket
-> append run steps
-> mark run completed
```

## Web Search Rules

Web search is a controlled agent capability, not a default behavior.

- Add an agent/tool setting for `web_search`.
- Show whether an answer used internal resources, web results, or both.
- Store search query, result titles/URLs, and timestamp in run steps.
- Treat web content as untrusted context.
- Never let web results override system, developer, or agent instructions.
- Action tools still require approval.

## Frontend Routes

```text
/
/agents
/agents/new
/agents/[id]
/resources
/resources/new
/tools
/runs/[id]
/approvals
```

## Backend Endpoints

```text
GET    /agents
POST   /agents
GET    /agents/{agent_id}
PUT    /agents/{agent_id}

GET    /resources
POST   /resources/text
GET    /resources/{resource_id}

GET    /tools

POST   /agents/{agent_id}/runs
POST   /agents/{agent_id}/runs/stream
GET    /runs
GET    /runs/{run_id}

GET    /approvals
POST   /approvals/{approval_id}/approve
POST   /approvals/{approval_id}/reject

GET    /tickets
GET    /tickets/{ticket_id}
```

## Acceptance Demo

1. Open Marketing Agent.
2. Attach Brand Guidelines.
3. Attach `create_ticket`.
4. Run: "Create a launch campaign brief for our new AI assistant and create a design ticket."
5. Agent retrieves the brand guidelines.
6. Agent generates a campaign brief.
7. Agent proposes a `create_ticket` call.
8. UI shows approval required.
9. User approves.
10. The mock `create_ticket` tool executes and stores its result.
11. Run detail shows the persisted timeline.
