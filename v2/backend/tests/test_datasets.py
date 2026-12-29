import pytest

from app.services.dataset import parse_dataset

HEADER = "step,type,amount,nameOrig,nameDest,oldbalanceOrg,newbalanceOrig,oldbalanceDest,newbalanceDest,isFraud"
TOKEN = {"X-Operator-Token": "integration-test-token"}


def csv_file(origin, destination, amount="250"):
    return f"{HEADER}\n1,TRANSFER,{amount},{origin},{destination},1000,750,500,750,0\n".encode()


def test_parse_dataset_preserves_ids_and_rejects_invalid_input():
    rows, _ = parse_dataset(csv_file("00001", "NA"))
    assert rows.iloc[0]["name_orig"] == "00001"
    assert rows.iloc[0]["name_dest"] == "NA"
    with pytest.raises(ValueError, match="amount must contain finite numbers"):
        parse_dataset(csv_file("001", "002", "infinity"))
    with pytest.raises(ValueError, match="without slashes"):
        parse_dataset(csv_file("A/1", "002"))
    with pytest.raises(ValueError, match="Missing required CSV columns"):
        parse_dataset(b"amount\n10\n")


def test_upload_activate_and_inspect_dataset(postgres_client):
    client, engine = postgres_client

    def upload(filename, rows, headers=TOKEN):
        return client.post("/api/ingest", headers=headers, files={"file": (filename, rows, "text/csv")})

    assert upload("first.csv", csv_file("00001", "ACC-002"), headers={}).status_code == 401
    assert upload("invalid.csv", b"amount\n10\n").status_code == 400
    first = upload("first.csv", csv_file("00001", "ACC-002"))
    assert first.status_code == 200, first.text
    first_id = first.json()["dataset_id"]
    second = upload("second.csv", csv_file("ACC-003", "ACC-004"))
    assert second.status_code == 200, second.text
    second_id = second.json()["dataset_id"]

    engine.dispose()
    listing = client.get("/api/datasets").json()
    assert listing["active_dataset_id"] == second_id
    assert [row["dataset_id"] for row in listing["datasets"] if row["is_active"]] == [second_id]
    assert [row["name_orig"] for row in client.get("/api/transactions").json()["items"]] == ["ACC-003"]
    assert client.get("/api/accounts/00001").status_code == 404

    assert client.post(f"/api/datasets/{first_id}/activate", headers=TOKEN).status_code == 200
    assert client.get("/api/transactions", params={"search": "00001"}).json()["total"] == 1
    graph = client.get("/api/graph/subgraph", params={"account": "00001", "hops": 1}).json()
    assert {node["id"] for node in graph["nodes"]} == {"00001", "ACC-002"}
    assert client.get("/api/accounts/00001").json()["account_id"] == "00001"
    assert client.get("/api/accounts/00001/transactions").json()["total"] == 1

    assert client.delete(f"/api/datasets/{second_id}", headers=TOKEN).status_code == 200
    assert client.get("/api/datasets").json()["active_dataset_id"] == first_id
    assert client.delete(f"/api/datasets/{first_id}", headers=TOKEN).status_code == 200
    assert client.get("/api/datasets").json() == {"datasets": [], "active_dataset_id": None}
