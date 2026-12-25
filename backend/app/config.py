from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://dolmong:dolmong@localhost:5432/dolmong"

    # 키가 비어 있으면 상담은 규칙과 데이터로만 답한다.
    anthropic_api_key: str = ""
    claude_model: str = "claude-haiku-5-5"
    agent_max_turns: int = 6
    agent_max_tokens: int = 1500
    agent_timeout_seconds: float = 25

    # 비용 통제: 하루 LLM 지출이 이 금액에 닿으면 규칙으로 답한다.
    daily_budget_usd: float = 1.0
    questions_per_minute: int = 8
    client_hash_salt: str = "change-me"

    @property
    def agent_enabled(self) -> bool:
        return bool(self.anthropic_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
