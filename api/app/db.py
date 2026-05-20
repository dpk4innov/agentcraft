from sqlalchemy import delete, inspect, or_, select, text, update
from sqlmodel import Session, SQLModel, create_engine, select as sqlmodel_select

from .config import settings
from .models import AppMigration


connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args)


def create_db_and_tables() -> None:
    SQLModel.metadata.create_all(engine)
    _apply_lightweight_migrations()


def _cleanup_legacy_mcp_records() -> None:
    from .models import AgentTool, AppMigration, Approval, Run, Tool

    migration_name = "cleanup_legacy_mcp_records_v1"
    with Session(engine) as session:
        if session.get(AppMigration, migration_name):
            return

        legacy_tools = session.exec(
            sqlmodel_select(Tool).where(
                or_(
                    Tool.name.like("mcp__%"),
                    Tool.mcp_server_url.is_not(None),
                )
            )
        ).all()
        legacy_tool_ids = [tool.id for tool in legacy_tools]
        if legacy_tool_ids:
            session.exec(delete(AgentTool).where(AgentTool.tool_id.in_(legacy_tool_ids)))
            session.exec(update(Approval).where(Approval.tool_id.in_(legacy_tool_ids)).values(tool_id=None))
            session.exec(update(Run).where(Run.proposed_tool_id.in_(legacy_tool_ids)).values(proposed_tool_id=None))
            session.exec(delete(Tool).where(Tool.id.in_(legacy_tool_ids)))

        session.add(AppMigration(name=migration_name))
        session.commit()


def _apply_lightweight_migrations() -> None:
    inspector = inspect(engine)
    columns = {column["name"] for column in inspector.get_columns("agent")} if inspector.has_table("agent") else set()
    if "enable_web_search" not in columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE agent ADD COLUMN enable_web_search BOOLEAN DEFAULT 0"))
    if inspector.has_table("tool"):
        tool_columns = {column["name"] for column in inspector.get_columns("tool")}
        tool_alterations = [
            ("mcp_server_name", "TEXT"),
            ("mcp_server_url", "TEXT"),
            ("mcp_transport", "TEXT"),
            ("mcp_remote_name", "TEXT"),
            ("mcp_headers", "JSON"),
        ]
        with engine.begin() as connection:
            for column_name, column_type in tool_alterations:
                if column_name not in tool_columns:
                    connection.execute(text(f"ALTER TABLE tool ADD COLUMN {column_name} {column_type}"))
    if inspector.has_table("run"):
        run_columns = {column["name"] for column in inspector.get_columns("run")}
        with engine.begin() as connection:
            if "proposed_tool_id" not in run_columns:
                connection.execute(text("ALTER TABLE run ADD COLUMN proposed_tool_id TEXT"))
    if inspector.has_table("approval"):
        approval_columns = {column["name"] for column in inspector.get_columns("approval")}
        with engine.begin() as connection:
            if "tool_id" not in approval_columns:
                connection.execute(text("ALTER TABLE approval ADD COLUMN tool_id TEXT"))
    _cleanup_legacy_mcp_records()


def get_session():
    with Session(engine) as session:
        yield session
