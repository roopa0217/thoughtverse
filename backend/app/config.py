"""Central settings loaded from environment / .env."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://localhost/thoughtverse"

    nebius_api_key: str = ""
    nebius_base_url: str = "https://api.studio.nebius.ai/v1"
    nebius_sort_model: str = "Qwen/Qwen3-235B-A22B-Instruct-2507"
    nebius_chat_model: str = "Qwen/Qwen3-235B-A22B-Instruct-2507"

    elevenlabs_api_key: str = ""
    elevenlabs_stt_model: str = "scribe_v1"

    mem0_enabled: bool = False
    mem0_api_key: str = ""

    thought_encryption_key: str = ""  # Fernet key; generated on first run if empty (dev only)
    jwt_secret: str = ""              # generated on first run if empty (dev only)
    jwt_expires_hours: int = 24

    companion_guardrails_enabled: bool = True

    cors_origins: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    return Settings()
