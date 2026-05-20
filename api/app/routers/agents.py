from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..db import get_session
from ..models import Agent, AgentResource, AgentTool, Tool
from ..schemas import AgentCreate, AgentUpdate

router = APIRouter(prefix="/agents", tags=["agents"])


def sync_links(session: Session, agent_id: str, resource_ids: list[str], tool_ids: list[str]) -> None:
    for link in session.exec(select(AgentResource).where(AgentResource.agent_id == agent_id)).all():
        session.delete(link)
    for link in session.exec(select(AgentTool).where(AgentTool.agent_id == agent_id)).all():
        session.delete(link)
    for resource_id in resource_ids:
        session.add(AgentResource(agent_id=agent_id, resource_id=resource_id))
    for tool_id in tool_ids:
        session.add(AgentTool(agent_id=agent_id, tool_id=tool_id))
    session.commit()


def serialize_agent(session: Session, agent: Agent) -> dict:
    resource_ids = [
        link.resource_id
        for link in session.exec(select(AgentResource).where(AgentResource.agent_id == agent.id)).all()
    ]
    tool_ids = [link.tool_id for link in session.exec(select(AgentTool).where(AgentTool.agent_id == agent.id)).all()]
    return agent.model_dump() | {"resource_ids": resource_ids, "tool_ids": tool_ids}


@router.get("")
def list_agents(session: Session = Depends(get_session)):
    return [serialize_agent(session, agent) for agent in session.exec(select(Agent)).all()]


@router.post("")
def create_agent(payload: AgentCreate, session: Session = Depends(get_session)):
    agent = Agent(**payload.model_dump(exclude={"resource_ids", "tool_ids"}))
    session.add(agent)
    session.commit()
    session.refresh(agent)
    sync_links(session, agent.id, payload.resource_ids, payload.tool_ids)
    return serialize_agent(session, agent)


@router.get("/{agent_id}")
def get_agent(agent_id: str, session: Session = Depends(get_session)):
    agent = session.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    return serialize_agent(session, agent)


@router.put("/{agent_id}")
def update_agent(agent_id: str, payload: AgentUpdate, session: Session = Depends(get_session)):
    agent = session.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    for key, value in payload.model_dump(exclude={"resource_ids", "tool_ids"}, exclude_none=True).items():
        setattr(agent, key, value)
    session.add(agent)
    session.commit()
    if payload.resource_ids is not None or payload.tool_ids is not None:
        existing_resource_ids = [
            link.resource_id for link in session.exec(select(AgentResource).where(AgentResource.agent_id == agent_id)).all()
        ]
        existing_tool_ids = [
            link.tool_id for link in session.exec(select(AgentTool).where(AgentTool.agent_id == agent_id)).all()
        ]
        sync_links(
            session,
            agent.id,
            payload.resource_ids if payload.resource_ids is not None else existing_resource_ids,
            payload.tool_ids if payload.tool_ids is not None else existing_tool_ids,
        )
    session.refresh(agent)
    return serialize_agent(session, agent)


@router.delete("/{agent_id}", status_code=204)
def delete_agent(agent_id: str, session: Session = Depends(get_session)):
    agent = session.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    for link in session.exec(select(AgentResource).where(AgentResource.agent_id == agent_id)).all():
        session.delete(link)
    for link in session.exec(select(AgentTool).where(AgentTool.agent_id == agent_id)).all():
        session.delete(link)
    session.delete(agent)
    session.commit()


@router.post("/{agent_id}/tools/{tool_id}")
def attach_tool(agent_id: str, tool_id: str, session: Session = Depends(get_session)):
    agent = session.get(Agent, agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    tool = session.get(Tool, tool_id)
    if not tool:
        raise HTTPException(status_code=404, detail="Tool not found")
    existing = session.exec(
        select(AgentTool).where(AgentTool.agent_id == agent_id).where(AgentTool.tool_id == tool_id)
    ).first()
    if not existing:
        session.add(AgentTool(agent_id=agent_id, tool_id=tool_id))
        session.commit()
    return serialize_agent(session, agent)
