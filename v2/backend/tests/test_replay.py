import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.services.replay import build_events, score_event


def test_seeded_events_and_rules():
    events = build_events(42)
    assert events == build_events(42)
    assert not ({event.event_id for event in events} & {event.event_id for event in build_events(43)})
    assert [score_event(event)[0] for event in events] == [0, 0, 65, 75, 50, 0, 15, 75]


@pytest.fixture
def replay_client(monkeypatch):
    dsn = os.getenv("REPLAY_TEST_DATABASE_URL")
    if not dsn:
        pytest.skip("Set REPLAY_TEST_DATABASE_URL to run the PostgreSQL replay integration tests.")
    schema = f"replay_test_{uuid4().hex}"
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


def test_replay_and_case_review(replay_client):
    client, engine = replay_client
    headers = {"X-Operator-Token": "integration-test-token"}
    run = "/api/replay/runs"
    payments = "/api/replay/payments"
    assert client.post(run, json={"seed": 42}).status_code == 401
    assert client.post("/api/model/train").status_code == 401
    assert client.post(run, json={"seed": -1}, headers=headers).status_code == 422
    assert client.get(payments).json() == []

    def submit():
        return client.post(run, json={"seed": 42}, headers=headers)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: submit(), range(2)))
    assert all(response.status_code == 200 for response in results)
    assert sorted(response.json()["created"] for response in results) == [0, 8]
    assert submit().json() == {"created": 0, "duplicates": 8}
    rows = client.get(payments).json()
    assert len(rows) == 8
    cases = [row for row in rows if row["review_case"]]
    assert len(cases) == 3
    assert all(row["rules_version"] == "rules-v1" and row["rule_hits"] for row in cases)
    event_id = cases[0]["event_id"]
    path = f"/api/replay/cases/{event_id}/review"
    body = {"decision": "escalated", "notes": "Synthetic review evidence"}
    assert client.put(path, json=body).status_code == 401
    assert client.put(path, headers=headers, json={**body, "notes": "  "}).status_code == 422
    result = client.put(path, headers=headers, json=body)
    assert result.status_code == 200
    assert result.json()["reviewed_at"]
    assert client.put(path, headers=headers, json=body).json() == result.json()
    assert client.put(path, headers=headers, json={**body, "decision": "dismissed"}).status_code == 409
    assert client.put("/api/replay/cases/missing/review", headers=headers, json=body).status_code == 404

    engine.dispose()
    reloaded = next(row for row in client.get(payments).json() if row["event_id"] == event_id)
    assert reloaded["review_case"] == result.json()


def test_replay_rolls_back_when_case_creation_fails(replay_client):
    client, engine = replay_client
    headers = {"X-Operator-Token": "integration-test-token"}
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE replay_cases ADD CONSTRAINT reject_case CHECK (false)"))
    with pytest.raises(IntegrityError, match="reject_case"):
        client.post("/api/replay/runs", headers=headers, json={"seed": 84})
    assert client.get("/api/replay/payments").json() == []
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE replay_cases DROP CONSTRAINT reject_case"))
    assert client.post("/api/replay/runs", headers=headers, json={"seed": 84}).json() == {
        "created": 8, "duplicates": 0,
    }
