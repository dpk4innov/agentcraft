from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import Column, JSON
from sqlmodel import Field, Relationship, SQLModel


def new_id() -> str:
    return str(uuid4())


class AgentResource(SQLModel, table=True):
    agent_id: str = Field(foreign_key="agent.id", primary_key=True)
    resource_id: str = Field(foreign_key="resource.id", primary_key=True)


class AgentTool(SQLModel, table=True):
    agent_id: str = Field(foreign_key="agent.id", primary_key=True)
    tool_id: str = Field(foreign_key="tool.id", primary_key=True)


class Agent(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    name: str
    type: str = "custom"
    instructions: str
    model_provider: str = "gemini"
    model_name: str = "gemini-2.5-flash"
    temperature: float = 0.2
    approval_required: bool = True
    enable_web_search: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    resources: list["Resource"] = Relationship(back_populates="agents", link_model=AgentResource)
    tools: list["Tool"] = Relationship(back_populates="agents", link_model=AgentTool)


class Resource(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    name: str
    type: str = "manual_text"
    raw_text: str
    status: str = "indexed"
    meta: dict = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    agents: list[Agent] = Relationship(back_populates="resources", link_model=AgentResource)


class Tool(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    name: str = Field(index=True, unique=True)
    description: str
    input_schema: dict = Field(default_factory=dict, sa_column=Column(JSON))
    approval_required: bool = True
    mcp_server_name: str | None = None
    mcp_server_url: str | None = None
    mcp_transport: str | None = None
    mcp_remote_name: str | None = None
    mcp_headers: dict | None = Field(default=None, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    agents: list[Agent] = Relationship(back_populates="tools", link_model=AgentTool)


class Run(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    agent_id: str = Field(foreign_key="agent.id")
    input: str
    output: str | None = None
    status: str = "running"
    proposed_tool_id: str | None = Field(default=None, foreign_key="tool.id")
    proposed_tool_name: str | None = None
    proposed_tool_args: dict | None = Field(default=None, sa_column=Column(JSON))
    created_ticket_id: str | None = Field(default=None, foreign_key="ticket.id")
    streamed: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: datetime | None = None


class RunStep(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    run_id: str = Field(foreign_key="run.id")
    step_index: int
    step_type: str
    status: str = "completed"
    input: dict = Field(default_factory=dict, sa_column=Column(JSON))
    output: dict = Field(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class Approval(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    run_id: str = Field(foreign_key="run.id", index=True)
    tool_id: str | None = Field(default=None, foreign_key="tool.id")
    tool_name: str
    tool_args: dict = Field(default_factory=dict, sa_column=Column(JSON))
    status: str = "pending"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    resolved_at: datetime | None = None


class Ticket(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    title: str
    description: str
    priority: str = "medium"
    labels: list[str] = Field(default_factory=list, sa_column=Column(JSON))
    status: str = "open"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class AppMigration(SQLModel, table=True):
    name: str = Field(primary_key=True)
    applied_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
