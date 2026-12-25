from uuid import uuid4

from fastapi.testclient import TestClient

from main import Profile, Store, create


def test_service(tmp_path):
    path = tmp_path / "data"
    store = Store(path, lambda: 123)
    c = TestClient(create(store, "test", "testserver"))
    route = "/v1/profile"
    assert c.get(route).status_code == 401
    c.headers["authorization"] = "Bearer bad"
    assert c.get("/v1/health").status_code == 401
    c.headers["authorization"] = "Bearer test"
    assert c.get(route, headers={"host": "invalid"}).status_code == 401
    assert c.get(route, headers={"origin": "null"}).status_code == 401
    assert c.get("/docs").status_code == 404
    data = c.get(route).json()
    assert data == Profile().model_dump()
    assert c.put(route, json={**data, "secret": "no"}).status_code == 422
    assert (
        c.put(
            route,
            json={
                **data,
                "tasks": [
                    {"id": str(uuid4()), "title": "Test", "project": str(uuid4())}
                ],
            },
        ).status_code
        == 422
    )
    data["settings"]["name"] = "Fixture"
    data["tasks"] = [{"id": str(uuid4()), "title": "Test"}]
    saved = c.put(route, json=data)
    assert saved.status_code == 200
    assert c.put(route, json=data).status_code == 409
    assert Store(path).read().model_dump(mode="json") == saved.json()
    with store.open() as db:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert db.execute("SELECT count(*) FROM outbox_events").fetchone()[0] == 1
        assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
