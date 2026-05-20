import asyncio
import json
from dataclasses import asdict, is_dataclass
from typing import Any


def _load_multi_server_client():
    try:
        from langchain_mcp_adapters.client import MultiServerMCPClient
    except ImportError as exc:
        raise RuntimeError(
            "langchain-mcp-adapters is required for MCP discovery and execution. "
            "Install backend dependencies again after updating requirements."
        ) from exc
    return MultiServerMCPClient


def _to_serializable(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {str(key): _to_serializable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [_to_serializable(item) for item in value]
    if is_dataclass(value):
        return _to_serializable(asdict(value))
    model_dump = getattr(value, "model_dump", None)
    if callable(model_dump):
        return _to_serializable(model_dump())
    dict_method = getattr(value, "dict", None)
    if callable(dict_method):
        return _to_serializable(dict_method())
    content = getattr(value, "content", None)
    artifact = getattr(value, "artifact", None)
    if content is not None or artifact is not None:
        payload: dict[str, Any] = {}
        if content is not None:
            payload["content"] = _to_serializable(content)
        if artifact is not None:
            payload["artifact"] = _to_serializable(artifact)
        if payload:
            return payload
    return {"result": str(value)}


async def _fetch_server_tools_async(
    server_label: str,
    connection: dict[str, Any],
) -> list[dict[str, Any]]:
    MultiServerMCPClient = _load_multi_server_client()
    client = MultiServerMCPClient({server_label: connection})
    tools = await client.get_tools(server_name=server_label)
    serialized: list[dict[str, Any]] = []
    for tool in tools:
        schema = None
        args_schema = getattr(tool, "args_schema", None)
        if args_schema is not None:
            schema_method = getattr(args_schema, "model_json_schema", None)
            if callable(schema_method):
                schema = schema_method()
        if not schema:
            tool_input_schema = getattr(tool, "tool_call_schema", None)
            schema_method = getattr(tool_input_schema, "model_json_schema", None) if tool_input_schema is not None else None
            if callable(schema_method):
                schema = schema_method()
        serialized.append(
            {
                "name": tool.name,
                "description": tool.description or f"MCP tool `{tool.name}` from `{server_label}`.",
                "input_schema": schema or {"type": "object", "properties": {}},
            }
        )
    return serialized


async def _execute_mcp_tool_async(
    server_label: str,
    connection: dict[str, Any],
    remote_tool_name: str,
    args: dict[str, Any],
) -> dict[str, Any]:
    MultiServerMCPClient = _load_multi_server_client()
    client = MultiServerMCPClient({server_label: connection})
    tools = await client.get_tools(server_name=server_label)
    tool = next((item for item in tools if item.name == remote_tool_name), None)
    if tool is None:
        raise ValueError(f"MCP tool `{remote_tool_name}` not found on server `{server_label}`")
    result = await tool.ainvoke(args)
    serialized = _to_serializable(result)
    return serialized if isinstance(serialized, dict) else {"result": serialized}


def _run_async(coro):
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        loop = None
    if loop and loop.is_running():
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            return pool.submit(asyncio.run, coro).result()
    return asyncio.run(coro)


def fetch_server_tools(server_label: str, connection: dict[str, Any]) -> list[dict[str, Any]]:
    return _run_async(_fetch_server_tools_async(server_label, connection))


def execute_mcp_tool(server_label: str, connection: dict[str, Any], remote_tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
    return _run_async(_execute_mcp_tool_async(server_label, connection, remote_tool_name, args))
