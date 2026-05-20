from sqlmodel import Session, select

from ..models import Agent, AgentResource, AgentTool, Resource, Tool
from .ingestion import index_resource


CREATE_TICKET_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "priority": {"type": "string", "enum": ["low", "medium", "high"]},
        "labels": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["title", "description", "priority"],
}


def seed_demo(session: Session) -> None:
    create_ticket = session.exec(select(Tool).where(Tool.name == "create_ticket")).first()
    if not create_ticket:
        create_ticket = Tool(
            name="create_ticket",
            description="Create a ticket in the local mock ticket system.",
            input_schema=CREATE_TICKET_SCHEMA,
            approval_required=True,
        )
        session.add(create_ticket)
        session.commit()
        session.refresh(create_ticket)

    web_search = session.exec(select(Tool).where(Tool.name == "web_search")).first()
    if not web_search:
        session.add(
            Tool(
                name="web_search",
                description="Optional research capability for public web context. Disabled unless attached to an agent.",
                input_schema={"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]},
                approval_required=False,
            )
        )
        session.commit()

    resource = session.exec(select(Resource).where(Resource.name == "Brand Guidelines")).first()
    if not resource:
        resource = Resource(
            name="Brand Guidelines",
            raw_text=(
                "Our tone is clear, practical, and confident. Avoid hype. Use short headlines. "
                "Campaign briefs should include audience, message, channels, deliverables, and owner."
            ),
        )
        session.add(resource)
        session.commit()
        session.refresh(resource)
        index_resource(session, resource)

    agent = session.exec(select(Agent).where(Agent.name == "Marketing Agent")).first()
    if not agent:
        agent = Agent(
            name="Marketing Agent",
            type="marketing",
            instructions=(
                "You are a marketing operations agent. Use attached resources to create campaign briefs, "
                "summarize launch requirements, and prepare tickets for creative/design work when requested."
            ),
            model_name="gemini-2.5-flash",
        )
        session.add(agent)
        session.commit()
        session.refresh(agent)
        session.add(AgentResource(agent_id=agent.id, resource_id=resource.id))
        session.add(AgentTool(agent_id=agent.id, tool_id=create_ticket.id))
        session.commit()
