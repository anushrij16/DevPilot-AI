from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "DevPilot AI API"
    environment: str = "development"
    database_url: str | None = None
    cors_origins: str = "http://localhost:5173,http://localhost:8080,http://127.0.0.1:5173,http://127.0.0.1:8080"
    ai_provider: str = "openai"
    ai_model: str | None = None
    openai_api_key: str | None = None
    openai_model: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    ai_request_timeout_seconds: int = Field(default=60, ge=1, le=300)
    ai_max_retries: int = Field(default=2, ge=0, le=5)
    ai_context_token_budget: int = Field(default=6000, ge=512, le=16000)
    github_token: str | None = None
    github_app_id: str | None = None
    github_app_private_key: str | None = None
    workspace_root: str = "../backend/workspaces"
    max_file_size_bytes: int = 1_048_576

    model_config = SettingsConfigDict(
        env_file="../.env", env_file_encoding="utf-8", extra="ignore"
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
