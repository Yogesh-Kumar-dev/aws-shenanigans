from fastapi.testclient import TestClient

from app.schemas import MAX_COMMENT_LENGTH


def comments_url(task: dict) -> str:
    return f"/api/tasks/{task['id']}/comments"


def add(client: TestClient, task: dict, **fields) -> dict:
    res = client.post(comments_url(task), json={"body": "hi", **fields})
    assert res.status_code == 201, res.text
    return res.json()


class TestParentCheck:
    def test_every_route_404s_for_a_missing_task(self, client: TestClient):
        base = "/api/tasks/missing/comments"
        responses = [
            client.post(base, json={"body": "hi"}),
            client.get(base),
            client.get(f"{base}/c1"),
            client.patch(f"{base}/c1", json={"body": "x"}),
            client.delete(f"{base}/c1"),
        ]
        for res in responses:
            assert res.status_code == 404
            assert res.json() == {"detail": "No task found for id missing"}

    def test_comment_under_the_wrong_task_is_404(self, client: TestClient, task: dict):
        other = client.post("/api/tasks", json={"title": "other"}).json()
        comment = add(client, task)
        res = client.get(f"{comments_url(other)}/{comment['commentId']}")
        assert res.status_code == 404


class TestCrud:
    def test_create(self, client: TestClient, task: dict):
        comment = add(client, task, body="  hello  ", author="yogesh")
        assert comment["taskId"] == task["id"]
        assert comment["body"] == "hello"
        assert comment["author"] == "yogesh"
        assert comment["createdAt"] == comment["updatedAt"]

    def test_author_defaults_to_anonymous(self, client: TestClient, task: dict):
        assert add(client, task)["author"] == "anonymous"

    def test_create_validation(self, client: TestClient, task: dict):
        url = comments_url(task)
        assert client.post(url, json={}).status_code == 422
        assert client.post(url, json={"body": "   "}).status_code == 422
        assert client.post(url, json={"body": "x" * (MAX_COMMENT_LENGTH + 1)}).status_code == 422
        assert client.post(url, json={"body": "x", "author": " "}).status_code == 422
        assert client.post(url, json={"body": "x", "taskId": "other"}).status_code == 422

    def test_list_oldest_first(self, client: TestClient, task: dict):
        first = add(client, task, body="first")
        second = add(client, task, body="second")
        body = client.get(comments_url(task)).json()
        assert body["count"] == 2
        assert [c["commentId"] for c in body["items"]] == [first["commentId"], second["commentId"]]

    def test_list_empty(self, client: TestClient, task: dict):
        assert client.get(comments_url(task)).json() == {"count": 0, "items": []}

    def test_get(self, client: TestClient, task: dict):
        comment = add(client, task)
        assert client.get(f"{comments_url(task)}/{comment['commentId']}").json() == comment

    def test_get_missing(self, client: TestClient, task: dict):
        res = client.get(f"{comments_url(task)}/nope")
        assert res.status_code == 404
        assert res.json() == {"detail": f"No comment nope found on task {task['id']}"}

    def test_patch(self, client: TestClient, task: dict):
        comment = add(client, task)
        url = f"{comments_url(task)}/{comment['commentId']}"
        res = client.patch(url, json={"body": "edited"})
        assert res.status_code == 200
        assert res.json()["body"] == "edited"
        assert res.json()["updatedAt"] > comment["updatedAt"]
        assert client.get(url).json()["body"] == "edited"

    def test_patch_validation_and_404(self, client: TestClient, task: dict):
        comment = add(client, task)
        assert (
            client.patch(f"{comments_url(task)}/{comment['commentId']}", json={}).status_code == 422
        )
        assert client.patch(f"{comments_url(task)}/nope", json={"body": "x"}).status_code == 404

    def test_delete(self, client: TestClient, task: dict):
        comment = add(client, task)
        url = f"{comments_url(task)}/{comment['commentId']}"
        assert client.delete(url).status_code == 204
        assert client.get(url).status_code == 404
        assert client.delete(url).status_code == 404


class TestCascade:
    def test_deleting_a_task_deletes_its_comments(self, client: TestClient, repo, task: dict):
        other = client.post("/api/tasks", json={"title": "other"}).json()
        for _ in range(30):  # more than one 25-item DynamoDB batch
            add(client, task)
        kept = add(client, other)

        assert client.delete(f"/api/tasks/{task['id']}").status_code == 204
        assert repo.list_comments(task["id"]) == []
        assert [c.comment_id for c in repo.list_comments(other["id"])] == [kept["commentId"]]

    def test_task_delete_succeeds_even_if_cleanup_fails(
        self, client: TestClient, repo, task: dict, monkeypatch
    ):
        def boom(_task_id: str) -> int:
            raise RuntimeError("throttled")

        monkeypatch.setattr(repo, "delete_comments_for_task", boom)
        assert client.delete(f"/api/tasks/{task['id']}").status_code == 204
        assert client.get(f"/api/tasks/{task['id']}").status_code == 404
