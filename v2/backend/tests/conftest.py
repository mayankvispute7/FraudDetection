import os
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.main import app


@pytest.fixture
def postgres_client(monkeypatch):
    dsn = os.getenv("REPLAY_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("Set REPLAY_TEST_DATABASE_URL to run the PostgreSQL integration tests.")
    schema = f"sentinel_test_{uuid4().hex}"
    admin = create_engine(dsn)
    with admin.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    test_engine = create_engine(dsn, connect_args={"options": f"-c search_path={schema}"})

    def test_db():
        with Session(test_engine) as session:
            yield session

    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    try:
        with test_engine.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            command.upgrade(config, "head")
        app.dependency_overrides[get_db] = test_db
        monkeypatch.setattr(settings, "OPERATOR_TOKEN", SecretStr("integration-test-token"))
        monkeypatch.setattr(settings, "PUBLIC_PREVIEW", True)
        with TestClient(app) as client:
            yield client, test_engine
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin.dispose()
