from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from .db import create_db_and_tables, engine
from .routers import agents, approvals, resources, runs, tickets, tools
from .services.seed import seed_demo


@asynccontextmanager
async def lifespan(app: FastAPI):
    create_db_and_tables()
    with Session(engine) as session:
        seed_demo(session)
    yield


app = FastAPI(title="Agent Builder MVP API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:3001", "http://127.0.0.1:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/config")
def config():
    from .config import settings

    models: dict[str, list[dict]] = {
        "gemini": [
            {"id": "gemini-2.5-flash",       "label": "Gemini 2.5 Flash"},
            {"id": "gemini-2.5-pro",          "label": "Gemini 2.5 Pro"},
            {"id": "gemma-4-26b-a4b-it",      "label": "Gemma 4 27B"},
            {"id": "gemini-2.0-flash",        "label": "Gemini 2.0 Flash"},
            {"id": "gemini-1.5-flash",        "label": "Gemini 1.5 Flash"},
            {"id": "gemini-1.5-pro",          "label": "Gemini 1.5 Pro"},
        ],
        "openai": [
            {"id": "gpt-4o",       "label": "GPT-4o"},
            {"id": "gpt-4o-mini",  "label": "GPT-4o Mini"},
            {"id": "gpt-4-turbo",  "label": "GPT-4 Turbo"},
            {"id": "gpt-3.5-turbo","label": "GPT-3.5 Turbo"},
        ],
    }
    available_providers = {
        "gemini": bool(settings.gemini_api_key),
        "openai": bool(settings.openai_api_key),
    }

    return {
        "chat_provider": settings.chat_provider,
        "chat_model": settings.chat_model,
        "models": models,
        "available_providers": available_providers,
    }


app.include_router(agents.router)
app.include_router(resources.router)
app.include_router(tools.router)
app.include_router(runs.router)
app.include_router(approvals.router)
app.include_router(tickets.router)
