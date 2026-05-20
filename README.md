# Agent Builder MVP

Clean MVP for an agent builder with resources, tools, approvals, mock tickets, and a LangGraph-style runtime boundary.

See [docs/RECOMMENDED_MVP_PLAN.md](docs/RECOMMENDED_MVP_PLAN.md) for the implementation plan.

## Local Development

Backend:

```bash
cd api
python3 -m pip install --target .deps -r requirements.txt
PYTHONPATH=.deps:. uvicorn app.main:app --reload --port 8000
```

Frontend:

```bash
cd apps/web
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` if your backend runs elsewhere.

## Gemini

LLM-driven runs use Gemini and now require `GEMINI_API_KEY`:

```bash
export GEMINI_API_KEY=your_key_here
export CHAT_PROVIDER=gemini
export CHAT_MODEL=gemini-2.5-flash
export GEMINI_ENABLE_WEB_SEARCH=false
```

## Agent Tools + MCP Servers

Agents use the tools attached to them at runtime. Attached tools are sent as function declarations so the model can choose when to call one.

For third-party MCP-style tools, use this naming convention in the `tools` table:

- `mcp__{server_name}__{tool_name}`

Then configure server connections. The simplest form is a map of server name to MCP HTTP endpoint:

```bash
export MCP_SERVER_URLS='{"acme":"http://localhost:8081"}'
```

You can also provide explicit LangChain MCP connection configs when needed:

```bash
export MCP_SERVER_URLS='{"acme":{"transport":"http","url":"http://localhost:8081/mcp"}}'
```

At runtime, MCP discovery and execution use LangChain's `MultiServerMCPClient`:

- `POST /tools/sync-mcp/{server_name}` loads tool metadata from the configured MCP server via the LangChain MCP adapter.
- MCP tool execution goes back through the adapter client, not through the old custom `POST /tools/{tool}` shortcut.

You can manage tools via API:

- `POST /tools` to create a tool directly.
- `POST /tools/sync-mcp/{server_name}` to import/update tools from `GET {server_url}/tools`.

During sync, remote tool names are prefixed as `mcp__{server_name}__{tool_name}`.

## Notes

- SQLite is the default local database so the MVP can run quickly.
- `DATABASE_URL` can be pointed at Postgres later.
- `GEMINI_API_KEY` is required for agent runs because tool-calling is now always LLM-driven.
