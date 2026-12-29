from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.services.replay import build_events, score_event


def test_seeded_events_and_rules():
    events = build_events(42)
    assert events == build_events(42)
    assert not ({event.event_id for event in events} & {event.event_id for event in build_events(43)})
    assert [score_event(event)[0] for event in events] == [0, 0, 65, 75, 50, 0, 15, 75]


def test_replay_and_case_review(postgres_client):
    client, engine = postgres_client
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


def test_replay_rolls_back_when_case_creation_fails(postgres_client):
    client, engine = postgres_client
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
