"""Application settings, read from the repository-root .env file and the environment."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
DATA_DIR = BACKEND_DIR / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(REPO_DIR / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openai_api_key: str = ""
    model: str = "gpt-4o-mini"
    temperature: float = 0.3
    max_tokens: int = 5000
    embed_model: str = "text-embedding-3-small"

    database_url: str = f"sqlite:///{(DATA_DIR / 'hr_assistant.db').as_posix()}"
    chroma_dir: Path = DATA_DIR / "chroma"
    roles_file: Path = DATA_DIR / "onet" / "roles.json"
    interview_bank_dir: Path = DATA_DIR / "interview_bank"

    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    history_turns: int = 6


@lru_cache
def get_settings() -> Settings:
    return Settings()
