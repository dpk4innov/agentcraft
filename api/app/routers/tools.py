import re
from urllib.parse import urlparse

try:
    BaseExceptionGroup  # type: ignore[used-before-def]  # noqa: B018 — Python 3.11+
except NameError:
    from exceptiongroup import BaseExceptionGroup  # type: ignore[assignment]

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..db import get_session
from ..models import Tool
from ..schemas import McpSyncRequest, ToolCreate, ToolSyncResponse
from ..services.mcp_client import fetch_server_tools
from ..services.seed import seed_demo

router = APIRouter(prefix="/tools", tags=["tools"])


@router.get("")
def list_tools(session: Session = Depends(get_session)):
    return session.exec(select(Tool)).all()


@router.post("", response_model=Tool)
def create_tool(payload: ToolCreate, session: Session = Depends(get_session)):
    existing = session.exec(select(Tool).where(Tool.name == payload.name)).first()
    if existing:
        raise HTTPException(status_code=409, detail="Tool already exists")
    tool = Tool(
        name=payload.name,
        description=payload.description,
        input_schema=payload.input_schema,
        approval_required=payload.approval_required,
    )
    session.add(tool)
    session.commit()
    session.refresh(tool)
    return tool


def _derive_server_name(url: str) -> str:
    parsed = urlparse(url)
    raw = (parsed.hostname or "") + (parsed.path or "")
    return re.sub(r"[^a-z0-9]+", "_", raw.lower()).strip("_") or "mcp_server"


def _unwrap_exception(exc: BaseException) -> str:
    if isinstance(exc, BaseExceptionGroup):
        sub = exc.exceptions[0] if exc.exceptions else exc
        return _unwrap_exception(sub)
    return str(exc) or type(exc).__name__


@router.post("/sync-mcp", response_model=ToolSyncResponse)
def sync_mcp_tools(payload: McpSyncRequest, session: Session = Depends(get_session)):
    server_name = payload.server_name.strip() if payload.server_name else _derive_server_name(payload.url)
    connection: dict = {"transport": payload.transport, "url": payload.url}
    if payload.headers:
        connection["headers"] = payload.headers
    try:
        remote_tools = fetch_server_tools(server_name, connection)
    except (RuntimeError, ValueError, Exception) as exc:
        detail = _unwrap_exception(exc)
        status_code = 500 if isinstance(exc, RuntimeError) else 502
        raise HTTPException(status_code=status_code, detail=detail) from exc

    created = 0
    updated = 0
    for remote in remote_tools:
        remote_name = remote.get("name")
        remote_desc = remote.get("description")
        if not remote_name or not remote_desc:
            continue
        local_name = f"mcp__{server_name}__{remote_name}"
        input_schema = remote.get("input_schema") or {"type": "object", "properties": {}}
        approval_required = bool(remote.get("approval_required", True))
        existing = session.exec(select(Tool).where(Tool.name == local_name)).first()
        if existing:
            existing.description = str(remote_desc)
            existing.input_schema = input_schema
            existing.approval_required = approval_required
            existing.mcp_server_name = server_name
            existing.mcp_server_url = payload.url
            existing.mcp_transport = payload.transport
            existing.mcp_remote_name = remote_name
            existing.mcp_headers = payload.headers or {}
            session.add(existing)
            updated += 1
        else:
            session.add(
                Tool(
                    name=local_name,
                    description=str(remote_desc),
                    input_schema=input_schema,
                    approval_required=approval_required,
                    mcp_server_name=server_name,
                    mcp_server_url=payload.url,
                    mcp_transport=payload.transport,
                    mcp_remote_name=remote_name,
                    mcp_headers=payload.headers or {},
                )
            )
            created += 1
    session.commit()

    return ToolSyncResponse(
        server=server_name,
        total_received=len(remote_tools),
        created=created,
        updated=updated,
    )


@router.delete("/{tool_id}", status_code=204)
def delete_tool(tool_id: str, session: Session = Depends(get_session)):
    tool = session.get(Tool, tool_id)
    if not tool:
        raise HTTPException(status_code=404, detail="Tool not found")
    session.delete(tool)
    session.commit()


@router.post("/seed")
def seed_tools(session: Session = Depends(get_session)):
    seed_demo(session)
    return {"status": "seeded"}
