from datetime import datetime, timezone
from typing import Literal, TypedDict

from langgraph.graph import END, StateGraph
from sqlalchemy import func
from sqlmodel import Session, select

from ..models import Agent, AgentResource, AgentTool, Approval, Run, RunStep, Tool
from .llm import generate_agent_decision
from .retrieval import retrieve_context
from .tool_executor import execute_tool

MAX_TOOL_CALLS_PER_RUN = 8


def add_step(session: Session, run_id: str, step_type: str, output: dict, input_data: dict | None = None) -> None:
    count = session.exec(select(func.count()).where(RunStep.run_id == run_id)).one()
    session.add(
        RunStep(
            run_id=run_id,
            step_index=count + 1,
            step_type=step_type,
            input=input_data or {},
            output=output,
        )
    )
    session.commit()


class AgentRunState(TypedDict, total=False):
    run_id: str
    agent_id: str
    user_input: str
    resource_ids: list[str]
    tool_ids: list[str]
    retrieved_context: list[dict]
    tool_history: list[dict]
    should_call_tool: bool
    proposed_tool_id: str | None
    proposed_tool_name: str | None
    proposed_tool_args: dict | None
    route: Literal["continue", "awaiting_approval", "completed"]
    status: str


def _load_resource_ids(session: Session, agent_id: str) -> list[str]:
    return [
        link.resource_id for link in session.exec(select(AgentResource).where(AgentResource.agent_id == agent_id)).all()
    ]


def _load_tools(session: Session, agent_id: str) -> tuple[list[str], list[Tool]]:
    tool_ids = [link.tool_id for link in session.exec(select(AgentTool).where(AgentTool.agent_id == agent_id)).all()]
    tools = session.exec(select(Tool).where(Tool.id.in_(tool_ids))).all() if tool_ids else []
    return tool_ids, tools


def _tool_history_for_run(session: Session, run_id: str) -> list[dict]:
    steps = session.exec(
        select(RunStep).where(RunStep.run_id == run_id).where(RunStep.step_type == "tool_executed").order_by(RunStep.step_index)
    ).all()
    return [
        {
            "tool_id": step.output.get("tool_id"),
            "tool_name": step.output.get("tool_name"),
            "tool_args": step.output.get("tool_args", {}),
            "result": step.output.get("result", {}),
            "tool_source": step.output.get("tool_source"),
            "mcp_server_name": step.output.get("mcp_server_name"),
            "mcp_remote_name": step.output.get("mcp_remote_name"),
            "mcp_server_url": step.output.get("mcp_server_url"),
        }
        for step in steps
    ]


def _retrieved_context_for_run(session: Session, run_id: str) -> list[dict]:
    step = session.exec(
        select(RunStep)
        .where(RunStep.run_id == run_id)
        .where(RunStep.step_type == "context_retrieved")
        .order_by(RunStep.step_index.desc())
    ).first()
    if not step:
        return []
    chunks = step.output.get("chunks", [])
    return chunks if isinstance(chunks, list) else []


def _run_graph(session: Session, run: Run, agent: Agent, user_input: str, *, initial_context: list[dict] | None = None) -> Run:
    def ensure_context_node(state: AgentRunState) -> AgentRunState:
        if state.get("retrieved_context"):
            return {}
        resource_ids = state.get("resource_ids") or _load_resource_ids(session, agent.id)
        context = retrieve_context(session, resource_ids, user_input)
        add_step(session, run.id, "context_retrieved", {"chunks": context})
        return {"resource_ids": resource_ids, "retrieved_context": context}

    def generate_node(state: AgentRunState) -> AgentRunState:
        tool_ids, tools = _load_tools(session, agent.id)
        tool_history = state.get("tool_history") or _tool_history_for_run(session, run.id)
        if len(tool_history) >= MAX_TOOL_CALLS_PER_RUN:
            final_response = "Stopped after reaching the maximum number of tool calls for a single run."
            run.output = final_response
            run.proposed_tool_id = None
            run.proposed_tool_name = None
            run.proposed_tool_args = None
            session.add(run)
            session.commit()
            add_step(session, run.id, "response_generated", {"response": final_response, "should_call_tool": False})
            return {
                "tool_ids": tool_ids,
                "tool_history": tool_history,
                "should_call_tool": False,
                "proposed_tool_name": None,
                "proposed_tool_args": None,
            }

        decision = generate_agent_decision(
            agent,
            user_input,
            state.get("retrieved_context", []),
            tools,
            tool_history,
        )
        run.output = decision.response
        add_step(
            session,
            run.id,
            "response_generated",
            {"response": decision.response, "should_call_tool": decision.should_call_tool},
        )
        proposed_tool = session.exec(select(Tool).where(Tool.name == decision.tool_name)).first() if decision.tool_name else None
        run.proposed_tool_id = proposed_tool.id if decision.should_call_tool and proposed_tool else None
        run.proposed_tool_name = decision.tool_name if decision.should_call_tool else None
        run.proposed_tool_args = decision.tool_args if decision.should_call_tool else None
        if decision.should_call_tool and decision.tool_name and decision.tool_args is not None:
            add_step(
                session,
                run.id,
                "tool_proposed",
                {"tool_id": run.proposed_tool_id, "tool_name": decision.tool_name, "tool_args": decision.tool_args},
            )
        session.add(run)
        session.commit()
        return {
            "tool_ids": tool_ids,
            "tool_history": tool_history,
            "should_call_tool": decision.should_call_tool,
            "proposed_tool_id": run.proposed_tool_id,
            "proposed_tool_name": decision.tool_name,
            "proposed_tool_args": decision.tool_args,
        }

    def route_after_generate(state: AgentRunState) -> str:
        proposed_tool_id = state.get("proposed_tool_id")
        proposed_tool_name = state.get("proposed_tool_name")
        proposed_tool_args = state.get("proposed_tool_args")
        if not state.get("should_call_tool") or not proposed_tool_id or not proposed_tool_name or proposed_tool_args is None:
            return "complete_run"
        tool = session.get(Tool, proposed_tool_id)
        if not tool:
            raise ValueError(f"Unknown tool proposed: {proposed_tool_name}")
        needs_approval = agent.approval_required or tool.approval_required
        return "await_approval" if needs_approval else "execute_tool"

    def approval_gate_node(state: AgentRunState) -> AgentRunState:
        proposed_tool_id = state.get("proposed_tool_id")
        proposed_tool_name = state.get("proposed_tool_name")
        proposed_tool_args = state.get("proposed_tool_args")
        if not proposed_tool_id or not proposed_tool_name or proposed_tool_args is None:
            return {"route": "completed", "status": "completed"}

        existing = session.exec(
            select(Approval)
            .where(Approval.run_id == run.id)
            .where(Approval.status == "pending")
            .where(Approval.tool_id == proposed_tool_id)
        ).first()
        if existing is None:
            approval = Approval(run_id=run.id, tool_id=proposed_tool_id, tool_name=proposed_tool_name, tool_args=proposed_tool_args)
            session.add(approval)
            session.commit()
            add_step(
                session,
                run.id,
                "approval_required",
                {"approval_id": approval.id, "tool_id": proposed_tool_id, "tool_name": proposed_tool_name},
            )
        run.status = "approval_pending"
        session.add(run)
        session.commit()
        return {"route": "awaiting_approval", "status": "approval_pending"}

    def execute_tool_node(state: AgentRunState) -> AgentRunState:
        proposed_tool_id = state.get("proposed_tool_id")
        proposed_tool_name = state.get("proposed_tool_name")
        proposed_tool_args = state.get("proposed_tool_args")
        if not proposed_tool_id or not proposed_tool_name or proposed_tool_args is None:
            return {"route": "completed"}
        result = execute_tool(session, proposed_tool_name, proposed_tool_args)
        tool = session.get(Tool, proposed_tool_id)
        add_step(
            session,
            run.id,
            "tool_executed",
            {
                "tool_id": proposed_tool_id,
                "tool_name": proposed_tool_name,
                "tool_args": proposed_tool_args,
                "result": result,
                "tool_source": "mcp" if tool and tool.mcp_server_url else "local",
                "mcp_server_name": tool.mcp_server_name if tool else None,
                "mcp_server_url": tool.mcp_server_url if tool else None,
                "mcp_remote_name": tool.mcp_remote_name if tool else None,
            },
        )
        tool_history = [*(state.get("tool_history") or []), {"tool_id": proposed_tool_id, "tool_name": proposed_tool_name, "tool_args": proposed_tool_args, "result": result}]
        if result.get("ticket_id"):
            run.created_ticket_id = result.get("ticket_id")
        run.proposed_tool_name = None
        run.proposed_tool_id = None
        run.proposed_tool_args = None
        run.status = "running"
        session.add(run)
        session.commit()
        return {
            "tool_history": tool_history,
            "proposed_tool_id": None,
            "proposed_tool_name": None,
            "proposed_tool_args": None,
            "route": "continue",
            "status": "running",
        }

    def complete_run_node(state: AgentRunState) -> AgentRunState:
        run.status = "completed"
        run.completed_at = datetime.now(timezone.utc)
        run.proposed_tool_id = None
        run.proposed_tool_name = None
        run.proposed_tool_args = None
        session.add(run)
        session.commit()
        add_step(session, run.id, "run_completed", {"status": run.status})
        return {"route": "completed", "status": "completed"}

    graph = StateGraph(AgentRunState)
    graph.add_node("ensure_context", ensure_context_node)
    graph.add_node("generate_response", generate_node)
    graph.add_node("approval_gate", approval_gate_node)
    graph.add_node("execute_tool", execute_tool_node)
    graph.add_node("complete_run", complete_run_node)
    graph.set_entry_point("ensure_context")
    graph.add_edge("ensure_context", "generate_response")
    graph.add_conditional_edges(
        "generate_response",
        route_after_generate,
        {
            "await_approval": "approval_gate",
            "execute_tool": "execute_tool",
            "complete_run": "complete_run",
        },
    )
    graph.add_conditional_edges(
        "execute_tool",
        lambda state: "generate_response" if state.get("route") == "continue" else END,
        {
            "generate_response": "generate_response",
            END: END,
        },
    )
    graph.add_edge("approval_gate", END)
    graph.add_edge("complete_run", END)
    initial_state: AgentRunState = {
        "run_id": run.id,
        "agent_id": agent.id,
        "user_input": user_input,
        "resource_ids": _load_resource_ids(session, agent.id),
        "retrieved_context": initial_context or [],
        "tool_history": _tool_history_for_run(session, run.id),
        "status": run.status,
        "proposed_tool_id": run.proposed_tool_id,
    }
    graph.compile().invoke(initial_state)
    session.refresh(run)
    return run


def run_agent(session: Session, agent_id: str, user_input: str) -> Run:
    agent = session.get(Agent, agent_id)
    if not agent:
        raise ValueError("Agent not found")
    run = Run(agent_id=agent_id, input=user_input)
    session.add(run)
    session.commit()
    session.refresh(run)
    add_step(session, run.id, "run_started", {"agent_id": agent_id})
    return _run_graph(session, run, agent, user_input)


def execute_run(session: Session, run_id: str) -> Run:
    run = session.get(Run, run_id)
    if not run:
        raise ValueError("Run not found")
    agent = session.get(Agent, run.agent_id)
    if not agent:
        raise ValueError("Agent not found")
    return _run_graph(session, run, agent, run.input)


def continue_run_after_approval(session: Session, run_id: str) -> Run:
    run = session.get(Run, run_id)
    if not run:
        raise ValueError("Run not found")
    agent = session.get(Agent, run.agent_id)
    if not agent:
        raise ValueError("Agent not found")
    run.status = "running"
    session.add(run)
    session.commit()
    return _run_graph(session, run, agent, run.input, initial_context=_retrieved_context_for_run(session, run.id))
