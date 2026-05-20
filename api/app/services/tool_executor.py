from typing import Callable

from jsonschema import validate
from sqlmodel import Session, select

from ..models import Ticket, Tool
from .mcp_client import execute_mcp_tool

ToolHandler = Callable[[Session, dict], dict]

_REGISTRY: dict[str, ToolHandler] = {}


def register_tool(name: str) -> Callable[[ToolHandler], ToolHandler]:
    def decorator(fn: ToolHandler) -> ToolHandler:
        _REGISTRY[name] = fn
        return fn
    return decorator


@register_tool("create_ticket")
def _create_ticket(session: Session, args: dict) -> dict:
    ticket = Ticket(
        title=args["title"],
        description=args["description"],
        priority=args.get("priority", "medium"),
        labels=args.get("labels", []),
    )
    session.add(ticket)
    session.commit()
    session.refresh(ticket)
    return {
        "ticket_id": ticket.id,
        "title": ticket.title,
        "priority": ticket.priority,
        "labels": ticket.labels,
    }


def _execute_mcp(tool: Tool, args: dict) -> dict:
    if not tool.mcp_server_url or not tool.mcp_remote_name:
        raise ValueError(f"MCP metadata missing for tool: {tool.name!r}")
    connection = {
        "transport": tool.mcp_transport or "streamable_http",
        "url": tool.mcp_server_url,
    }
    if tool.mcp_headers:
        connection["headers"] = tool.mcp_headers
    try:
        return execute_mcp_tool(tool.mcp_server_name or "mcp_server", connection, tool.mcp_remote_name, args)
    except RuntimeError as exc:
        raise ValueError(str(exc)) from exc


def execute_tool(session: Session, tool_name: str, args: dict) -> dict:
    tool = session.exec(select(Tool).where(Tool.name == tool_name)).first()
    if not tool:
        raise ValueError(f"Unknown tool: {tool_name!r}")
    validate(instance=args, schema=tool.input_schema)

    if tool_name in _REGISTRY:
        return _REGISTRY[tool_name](session, args)

    if tool.mcp_server_url and tool.mcp_remote_name:
        return _execute_mcp(tool, args)

    raise ValueError(f"No handler registered for tool: {tool_name!r}")
