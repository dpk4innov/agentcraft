from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "sqlite:///./agent_mvp.db"
    openai_api_key: str | None = None
    gemini_api_key: str | None = None
    chat_provider: str = "gemini"
    chat_model: str = "gemini-2.5-flash"
    embedding_model: str = "gemini-embedding-2-preview"
    embedding_dim: int = 3072
    chroma_path: str = "./chroma_db"
    gemini_enable_web_search: bool = False
    mcp_server_urls: str = "{}"

    class Config:
        env_file = ".env"


settings = Settings()
