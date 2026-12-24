from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    app_name: str = "CityTwin AI API"
    app_env: str = "development"
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # PostgreSQL is the default target database.
    # For local testing without PostgreSQL installed, explicitly override
    # DATABASE_URL=sqlite:///./citytwin_dev.db in your local environment.
    database_url: str = (
        "postgresql+psycopg://citytwin:change_me_in_local_env@localhost:5432/citytwin_db"
    )

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
