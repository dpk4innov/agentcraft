from datetime import datetime, timezone
import threading

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..db import engine, get_session
from ..models import Approval, Run, Tool
from ..schemas import ApprovalActionResponse
from ..services.agent_runtime import add_step, continue_run_after_approval
from ..services.tool_executor import execute_tool

router = APIRouter(prefix="/approvals", tags=["approvals"])


def _approve_and_continue_in_background(run_id: str, approval_id: str, tool_id: str, tool_name: str, tool_args: dict) -> None:
    with Session(engine) as bg_session:
        try:
            run = bg_session.get(Run, run_id)
            tool = bg_session.get(Tool, tool_id)
            if not run:
                return
            if not tool:
                raise ValueError(f"Tool `{tool_id}` not found")

            result = execute_tool(bg_session, tool_name, tool_args)
            if result.get("ticket_id"):
                run.created_ticket_id = result.get("ticket_id")
                bg_session.add(run)
                bg_session.commit()
            add_step(
                bg_session,
                run.id,
                "tool_executed",
                {
                    "tool_id": tool_id,
                    "tool_name": tool_name,
                    "tool_args": tool_args,
                    "result": result,
                    "tool_source": "mcp" if tool.mcp_server_url else "local",
                    "mcp_server_name": tool.mcp_server_name,
                    "mcp_server_url": tool.mcp_server_url,
                    "mcp_remote_name": tool.mcp_remote_name,
                },
            )
            continue_run_after_approval(bg_session, run_id)
        except Exception as exc:
            failed_run = bg_session.get(Run, run_id)
            if failed_run:
                failed_run.status = "failed"
                failed_run.completed_at = datetime.now(timezone.utc)
                bg_session.add(failed_run)
                bg_session.commit()
            add_step(bg_session, run_id, "run_failed", {"approval_id": approval_id, "error": str(exc)})


@router.get("")
def list_approvals(session: Session = Depends(get_session)):
    return session.exec(select(Approval).order_by(Approval.created_at.desc())).all()


@router.post("/{approval_id}/approve", response_model=ApprovalActionResponse)
def approve(approval_id: str, session: Session = Depends(get_session)):
    approval = session.get(Approval, approval_id)
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")
    if approval.status != "pending":
        raise HTTPException(status_code=409, detail="Approval already resolved")
    run = session.get(Run, approval.run_id)
    if not run or run.status != "approval_pending":
        raise HTTPException(status_code=409, detail="Run is not waiting for approval")
    if not approval.tool_id:
        raise HTTPException(status_code=409, detail="Approval is missing tool identity")

    approval.status = "approved"
    approval.resolved_at = datetime.now(timezone.utc)
    run.status = "running"
    run.proposed_tool_name = None
    run.proposed_tool_args = None
    session.add(approval)
    session.add(run)
    session.commit()

    thread = threading.Thread(
        target=_approve_and_continue_in_background,
        args=(run.id, approval.id, approval.tool_id, approval.tool_name, approval.tool_args),
        daemon=True,
    )
    thread.start()
    return ApprovalActionResponse(
        approval_id=approval.id,
        run_id=run.id,
        status="running",
        ticket_id=run.created_ticket_id,
    )


@router.post("/{approval_id}/reject", response_model=ApprovalActionResponse)
def reject(approval_id: str, session: Session = Depends(get_session)):
    approval = session.get(Approval, approval_id)
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")
    if approval.status != "pending":
        raise HTTPException(status_code=409, detail="Approval already resolved")
    run = session.get(Run, approval.run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    approval.status = "rejected"
    approval.resolved_at = datetime.now(timezone.utc)
    run.status = "rejected"
    run.completed_at = datetime.now(timezone.utc)
    session.add(approval)
    session.add(run)
    session.commit()
    add_step(session, run.id, "approval_rejected", {"approval_id": approval.id})
    return ApprovalActionResponse(approval_id=approval.id, run_id=run.id, status=approval.status)
