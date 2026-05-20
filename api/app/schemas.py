from pydantic import BaseModel, Field
from .config import settings


class AgentCreate(BaseModel):
    name: str
    type: str = "custom"
    instructions: str
    model_provider: str = Field(default_factory=lambda: settings.chat_provider)
    model_name: str = Field(default_factory=lambda: settings.chat_model)
    temperature: float = 0.2
    approval_required: bool = True
    enable_web_search: bool = False
    resource_ids: list[str] = []
    tool_ids: list[str] = []


class AgentUpdate(BaseModel):
    name: str | None = None
    type: str | None = None
    instructions: str | None = None
    model_provider: str | None = None
    model_name: str | None = None
    temperature: float | None = None
    approval_required: bool | None = None
    enable_web_search: bool | None = None
    resource_ids: list[str] | None = None
    tool_ids: list[str] | None = None


class ResourceTextCreate(BaseModel):
    name: str
    raw_text: str


class ToolCreate(BaseModel):
    name: str
    description: str
    input_schema: dict = Field(default_factory=dict)
    approval_required: bool = True


class RunCreate(BaseModel):
    input: str


class ToolDecision(BaseModel):
    response: str
    should_call_tool: bool = False
    tool_name: str | None = None
    tool_args: dict | None = None


class ApprovalActionResponse(BaseModel):
    approval_id: str
    run_id: str
    status: str
    ticket_id: str | None = None


class McpSyncRequest(BaseModel):
    url: str
    server_name: str | None = None
    transport: str = "streamable_http"
    headers: dict | None = None


class ToolSyncResponse(BaseModel):
    server: str
    total_received: int
    created: int
    updated: int
