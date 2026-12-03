"""Chat endpoint (streams Server-Sent Events) and session history."""

import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, col, select
from sse_starlette.sse import EventSourceResponse

from app.agents.team import HRTeam, summarise_turn
from app.api.deps import get_team
from app.config import get_settings
from app.db.models import ChatSession, Message
from app.db.session import get_engine, get_session

router = APIRouter(prefix="/api", tags=["chat"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None


def load_history(db: Session, session_id: str, turns: int) -> tuple[str, list[str]]:
    """Return (recent conversation as text, interview questions already shown)."""
    rows = db.exec(
        select(Message)
        .where(Message.session_id == session_id)
        .order_by(col(Message.id).desc())
        .limit(turns * 2)
    ).all()
    rows = list(reversed(rows))
    history = "\n".join(summarise_turn(m.role, m.content, m.payload) for m in rows)
    asked = [
        q["question"]
        for m in rows
        if m.payload and m.payload.get("interview_prep")
        for q in m.payload["interview_prep"].get("questions", [])
    ]
    return history, asked


@router.post("/chat")
async def chat(req: ChatRequest, team: HRTeam = Depends(get_team)) -> EventSourceResponse:
    message = req.message.strip()
    # The session is opened here rather than as a dependency because the
    # response keeps streaming after the endpoint function returns.
    with Session(get_engine()) as db:
        chat_session = db.get(ChatSession, req.session_id) if req.session_id else None
        if chat_session is None:
            chat_session = ChatSession(title=message[:60])
            db.add(chat_session)
            db.commit()
        session_id = chat_session.id
        history, already_asked = load_history(db, session_id, get_settings().history_turns)
        db.add(Message(session_id=session_id, role="user", content=message))
        db.commit()

    async def events():
        yield {"event": "session", "data": json.dumps({"session_id": session_id})}
        async for event in team.stream(message, history, already_asked):
            if event.event == "done":
                with Session(get_engine()) as db:
                    db.add(Message(
                        session_id=session_id, role="assistant",
                        content=event.data.get("reply", ""), payload=event.data,
                    ))
                    db.commit()
            yield {"event": event.event, "data": json.dumps(event.data)}

    return EventSourceResponse(events())


@router.get("/sessions")
def list_sessions(db: Session = Depends(get_session)) -> list[dict]:
    rows = db.exec(select(ChatSession).order_by(col(ChatSession.created_at).desc()).limit(30)).all()
    return [{"id": s.id, "title": s.title, "created_at": s.created_at} for s in rows]


@router.get("/sessions/{session_id}")
def get_chat_session(session_id: str, db: Session = Depends(get_session)) -> dict:
    chat_session = db.get(ChatSession, session_id)
    if chat_session is None:
        raise HTTPException(404, "Session not found")
    messages = db.exec(
        select(Message).where(Message.session_id == session_id).order_by(col(Message.id))
    ).all()
    return {
        "id": chat_session.id,
        "title": chat_session.title,
        "messages": [
            {"role": m.role, "content": m.content, "payload": m.payload, "created_at": m.created_at}
            for m in messages
        ],
    }
