import json

import threading
import time

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlmodel import Session, select

from ..db import engine, get_session
from ..models import Agent, Run, RunStep
from ..schemas import RunCreate
from ..services.agent_runtime import execute_run, run_agent
from ..services.run_audit_graph import build_run_audit_graph

router = APIRouter(tags=["runs"])


@router.get("/runs")
def list_runs(session: Session = Depends(get_session)):
    return session.exec(select(Run).order_by(Run.created_at.desc())).all()


@router.post("/agents/{agent_id}/runs")
def create_run(agent_id: str, payload: RunCreate, session: Session = Depends(get_session)):
    try:
        return run_agent(session, agent_id, payload.input)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/agents/{agent_id}/runs/stream")
def create_run_stream(agent_id: str, payload: RunCreate, session: Session = Depends(get_session)):
    agent = session.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    run = Run(agent_id=agent_id, input=payload.input)
    session.add(run)
    session.commit()
    session.refresh(run)
    run_id = run.id
    from ..services.agent_runtime import add_step as _add_step
    _add_step(session, run_id, "run_started", {"agent_id": agent_id})

    worker_error: dict[str, Exception | None] = {"error": None}

    def worker() -> None:
        try:
            with Session(engine) as thread_session:
                execute_run(thread_session, run.id)
        except Exception as exc:
            worker_error["error"] = exc
            with Session(engine) as error_session:
                failed_run = error_session.get(Run, run.id)
                if failed_run:
                    failed_run.status = "failed"
                    error_session.add(failed_run)
                    error_session.commit()

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()

    def event_generator():
        sent_step_ids: set[str] = set()
        last_status: str | None = None
        yield f"data: {json.dumps({'type': 'run_started', 'run_id': run_id})}\n\n"
        while True:
            with Session(engine) as poll_session:
                current_run = poll_session.get(Run, run_id)
                if not current_run:
                    break
                if current_run.status != last_status:
                    last_status = current_run.status
                    yield f"data: {json.dumps({'type': 'status', 'status': current_run.status})}\n\n"
                steps = poll_session.exec(select(RunStep).where(RunStep.run_id == run_id).order_by(RunStep.step_index)).all()
            for step in steps:
                if step.id in sent_step_ids:
                    continue
                sent_step_ids.add(step.id)
                yield f"data: {json.dumps({'type': 'step', 'step_type': step.step_type, 'status': step.status, 'data': step.output, 'step_index': step.step_index})}\n\n"
            if worker_error["error"] and not thread.is_alive():
                yield f"data: {json.dumps({'type': 'error', 'message': str(worker_error['error'])})}\n\n"
                break
            if not thread.is_alive() and current_run.status in {"completed", "failed", "approval_pending", "rejected"}:
                yield f"data: {json.dumps({'type': 'done', 'run_id': run_id, 'status': current_run.status})}\n\n"
                break
            time.sleep(0.5)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/runs/{run_id}")
def get_run(run_id: str, session: Session = Depends(get_session)):
    run = session.get(Run, run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    steps = session.exec(select(RunStep).where(RunStep.run_id == run_id).order_by(RunStep.step_index)).all()
    return run.model_dump() | {"steps": steps, "audit_graph": build_run_audit_graph(run, steps)}
