"""SQLite tables: chat sessions, their messages, and saved prep sheets."""

import uuid
from datetime import datetime, timezone

from sqlmodel import JSON, Column, Field, SQLModel


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return uuid.uuid4().hex


class ChatSession(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    title: str = ""
    created_at: datetime = Field(default_factory=now)


class Message(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    session_id: str = Field(foreign_key="chatsession.id", index=True)
    role: str  # "user" | "assistant"
    content: str
    payload: dict | None = Field(default=None, sa_column=Column(JSON))
    created_at: datetime = Field(default_factory=now)


class SavedPrep(SQLModel, table=True):
    id: str = Field(default_factory=new_id, primary_key=True)
    role_title: str
    role_profile: dict | None = Field(default=None, sa_column=Column(JSON))
    interview_prep: dict | None = Field(default=None, sa_column=Column(JSON))
    notes: str = ""
    created_at: datetime = Field(default_factory=now)
