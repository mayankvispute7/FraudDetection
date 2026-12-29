from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    APP_NAME: str = "SentinelX 2.0"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str = "postgresql+psycopg://sentinel:sentinel@localhost:5432/sentinelx"
    DEMO_MODE: bool = True  # run without PostgreSQL using sample data

    # Security
    SECRET_KEY: str = "dev-secret-change-me"
    API_KEY: str = "sentinelx-dev-key"
    OPERATOR_TOKEN: SecretStr | None = None
    PUBLIC_PREVIEW: bool = False
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Data
    DATA_DIR: str = str(BACKEND_DIR / "data")
    PAYSIM_CSV: str = str(BACKEND_DIR / "data/raw/paysim.csv")

    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR.parent / ".env", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
