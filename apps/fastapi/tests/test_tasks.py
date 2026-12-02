from fastapi.testclient import TestClient


def make(client: TestClient, **fields) -> dict:
    res = client.post("/api/tasks", json={"title": "t", **fields})
    assert res.status_code == 201, res.text
    return res.json()


class TestCreate:
    def test_defaults_and_camel_case(self, client: TestClient):
        task = make(client, title="  Write the AWS demo  ")
        assert task["title"] == "Write the AWS demo"
        assert task["done"] is False
        assert task["priority"] == "medium"
        assert task["dueDate"] is None
        assert task["tags"] == []
        assert task["createdAt"] == task["updatedAt"]

    def test_naive_due_date_is_treated_as_utc(self, client: TestClient):
        task = make(client, dueDate="2026-08-01T00:00:00")
        assert task["dueDate"] == "2026-08-01T00:00:00Z"

    def test_validation_errors_are_422(self, client: TestClient):
        assert client.post("/api/tasks", json={}).status_code == 422
        assert client.post("/api/tasks", json={"title": "  "}).status_code == 422
        assert (
            client.post("/api/tasks", json={"title": "x", "priority": "urgent"}).status_code == 422
        )

    def test_unknown_and_server_owned_fields_are_rejected(self, client: TestClient):
        assert client.post("/api/tasks", json={"title": "x", "id": "mine"}).status_code == 422
        assert (
            client.post("/api/tasks", json={"title": "x", "createdAt": "2020-01-01"}).status_code
            == 422
        )


class TestGetUpdateDelete:
    def test_get(self, client: TestClient, task: dict):
        assert client.get(f"/api/tasks/{task['id']}").json() == task

    def test_get_missing_is_404(self, client: TestClient):
        res = client.get("/api/tasks/nope")
        assert res.status_code == 404
        assert res.json() == {"detail": "No task found for id nope"}

    def test_patch_changes_only_sent_fields(self, client: TestClient):
        task = make(client, title="old", tags=["a"], dueDate="2026-08-01T00:00:00Z")
        res = client.patch(f"/api/tasks/{task['id']}", json={"done": True})
        updated = res.json()
        assert res.status_code == 200
        assert updated["done"] is True
        assert updated["title"] == "old"
        assert updated["tags"] == ["a"]
        assert updated["updatedAt"] > task["updatedAt"]
        assert client.get(f"/api/tasks/{task['id']}").json() == updated

    def test_patch_null_due_date_clears_it(self, client: TestClient):
        task = make(client, dueDate="2026-08-01T00:00:00Z")
        res = client.patch(f"/api/tasks/{task['id']}", json={"dueDate": None})
        assert res.json()["dueDate"] is None

    def test_patch_rejects_empty_and_null_fields(self, client: TestClient, task: dict):
        assert client.patch(f"/api/tasks/{task['id']}", json={}).status_code == 422
        assert client.patch(f"/api/tasks/{task['id']}", json={"title": None}).status_code == 422

    def test_patch_missing_is_404(self, client: TestClient):
        assert client.patch("/api/tasks/nope", json={"done": True}).status_code == 404

    def test_delete(self, client: TestClient, task: dict):
        assert client.delete(f"/api/tasks/{task['id']}").status_code == 204
        assert client.get(f"/api/tasks/{task['id']}").status_code == 404
        assert client.delete(f"/api/tasks/{task['id']}").status_code == 404


class TestList:
    def test_filters(self, client: TestClient):
        a = make(client, title="Deploy demo", priority="high", tags=["aws"])
        b = make(client, title="Read book", done=True, dueDate="2026-01-10T00:00:00Z")
        c = make(client, title="Other", description="a DEMO in the description")

        def ids(**params) -> set[str]:
            res = client.get("/api/tasks", params=params)
            assert res.status_code == 200, res.text
            body = res.json()
            assert body["count"] == len(body["items"])
            return {t["id"] for t in body["items"]}

        assert ids() == {a["id"], b["id"], c["id"]}
        assert ids(done="true") == {b["id"]}
        assert ids(done="false") == {a["id"], c["id"]}
        assert ids(priority="high") == {a["id"]}
        assert ids(q="demo") == {a["id"], c["id"]}
        assert ids(tag="aws") == {a["id"]}
        assert ids(dueBefore="2026-02-01T00:00:00Z") == {b["id"]}
        assert ids(dueAfter="2026-02-01T00:00:00Z") == set()

    def test_sort_order_and_limit(self, client: TestClient):
        make(client, title="b", priority="low")
        make(client, title="a", priority="high")
        make(client, title="c", priority="medium", dueDate="2026-03-01T00:00:00Z")

        def titles(**params) -> list[str]:
            return [t["title"] for t in client.get("/api/tasks", params=params).json()["items"]]

        assert titles(sort="title") == ["a", "b", "c"]
        assert titles(sort="priority", order="desc") == ["a", "c", "b"]
        assert titles(sort="title", order="desc", limit=2) == ["c", "b"]
        # Tasks without a dueDate go last in either direction.
        assert titles(sort="dueDate")[0] == "c"
        assert titles(sort="dueDate", order="desc")[0] == "c"

    def test_bad_query_params_are_422(self, client: TestClient):
        assert client.get("/api/tasks", params={"limit": 0}).status_code == 422
        assert client.get("/api/tasks", params={"sort": "nope"}).status_code == 422


def test_health(client: TestClient):
    assert client.get("/health").json()["status"] == "ok"
