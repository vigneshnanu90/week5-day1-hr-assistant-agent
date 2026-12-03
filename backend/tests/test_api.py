"""API tests: the chat stream, session history, roles and saved prep sheets."""

import json

import pytest
from fastapi.testclient import TestClient

from app.agents.team import Event
from app.api.deps import get_team
from app.main import app


class FakeTeam:
    async def stream(self, message, history, already_asked=None):
        yield Event("status", {"stage": "routing", "label": "Understanding your question"})
        yield Event("say", {"text": "Sure."})
        yield Event("role_profile", {"title": "Tester"})
        yield Event("done", {"reply": "Sure.", "role_title": "Tester", "intent": "role_info",
                             "role_profile": {"title": "Tester"}})


@pytest.fixture
def client():
    app.dependency_overrides[get_team] = lambda: FakeTeam()
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def parse_sse(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.replace("\r\n", "\n").strip().split("\n\n"):
        name = next(line[6:].strip() for line in block.splitlines() if line.startswith("event:"))
        data = "\n".join(line[5:].strip() for line in block.splitlines() if line.startswith("data:"))
        events.append((name, json.loads(data)))
    return events


def test_chat_streams_events_and_saves_history(client):
    res = client.post("/api/chat", json={"message": "What does a tester do?"})
    assert res.status_code == 200
    events = parse_sse(res.text)
    assert [e for e, _ in events] == ["session", "status", "say", "role_profile", "done"]
    session_id = events[0][1]["session_id"]

    history = client.get(f"/api/sessions/{session_id}").json()
    assert [m["role"] for m in history["messages"]] == ["user", "assistant"]
    assert history["messages"][1]["payload"]["role_profile"]["title"] == "Tester"

    # A follow-up in the same session keeps the session id.
    res = client.post("/api/chat", json={"message": "harder questions", "session_id": session_id})
    assert parse_sse(res.text)[0][1]["session_id"] == session_id


def test_chat_rejects_empty_message(client):
    assert client.post("/api/chat", json={"message": ""}).status_code == 422


def test_roles_autocomplete_and_detail(client):
    hits = client.get("/api/roles", params={"q": "devops"}).json()
    assert hits and hits[0]["title"] == "Software Developers"
    role = client.get(f"/api/roles/{hits[0]['code']}").json()
    assert role["tasks"]
    assert client.get("/api/roles/99-9999.99").status_code == 404


def test_prep_sheet_crud(client):
    body = {"role_title": "Tester", "role_profile": {"title": "Tester"},
            "interview_prep": {"questions": [{"question": "Why testing?"}]}}
    created = client.post("/api/prep", json=body).json()
    listing = client.get("/api/prep").json()
    assert any(p["id"] == created["id"] and p["questions"] == 1 for p in listing)
    assert client.get(f"/api/prep/{created['id']}").json()["role_title"] == "Tester"
    assert client.delete(f"/api/prep/{created['id']}").status_code == 204
    assert client.get(f"/api/prep/{created['id']}").status_code == 404


def test_meta(client):
    meta = client.get("/api/meta").json()
    assert meta["roles"] > 800 and meta["vector_search"] is False
