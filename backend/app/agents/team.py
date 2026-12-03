"""Orchestrates one chat turn: route -> retrieve -> role analyst + interview coach.

`HRTeam.stream` yields `Event`s that the API forwards to the browser over SSE.
The browser uses `status` events to animate the avatar and renders the
`role_profile` / `interview_prep` payloads as cards.
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

from autogen_core.models import ChatCompletionClient

from app.agents.interview_coach import coach_interview
from app.agents.matcher import match_occupation
from app.agents.role_analyst import analyse_role
from app.agents.router import route
from app.rag.retriever import RoleContext, Retriever

log = logging.getLogger(__name__)


@dataclass
class Event:
    event: str
    data: Any


STAGE_LABELS = {
    "routing": "Understanding your question",
    "retrieving": "Matching the role in the O*NET database",
    "analysing": "Role analyst is writing the role profile",
    "coaching": "Interview coach is preparing questions",
}


def status(stage: str) -> Event:
    return Event("status", {"stage": stage, "label": STAGE_LABELS[stage]})


def summarise_turn(role: str, content: str, payload: dict | None) -> str:
    """One compact line of history per message, so agents can follow up."""
    if role == "user":
        return f"User: {content}"
    parts = [f"Assistant: {content}"]
    if payload:
        if payload.get("role_title"):
            parts.append(f"(role discussed: {payload['role_title']})")
        prep = payload.get("interview_prep")
        if prep:
            questions = "; ".join(
                f"Q{i}. {q['question']}" for i, q in enumerate(prep.get("questions", []), start=1)
            )
            parts.append(f"(questions shown: {questions})")
    return " ".join(parts)


class HRTeam:
    def __init__(self, model_client: ChatCompletionClient, retriever: Retriever):
        self.model_client = model_client
        self.retriever = retriever

    async def ground(self, role_title: str) -> RoleContext:
        """Shortlist O*NET occupations, let the matcher pick one, and build the context."""
        candidates = await asyncio.to_thread(self.retriever.candidates, role_title)
        try:
            role = await match_occupation(self.model_client, role_title, candidates)
        except Exception:  # noqa: BLE001 - fall back to the closest title match
            log.warning("matcher failed; using closest match", exc_info=True)
            role = candidates[0] if candidates else None
        others = [c for c in candidates if role is None or c["code"] != role["code"]]
        return await asyncio.to_thread(self.retriever.context_for_role, role_title, role, others)

    async def stream(
        self, message: str, history: str, already_asked: list[str] | None = None
    ) -> AsyncIterator[Event]:
        result: dict[str, Any] = {"reply": "", "role_title": "", "intent": None}
        try:
            yield status("routing")
            decision = await route(self.model_client, message, history)
            result.update(intent=decision.intent, role_title=decision.role_title, reply=decision.reply)
            yield Event("intent", decision.model_dump(exclude={"reply"}))
            yield Event("say", {"text": decision.reply})

            wants_role = decision.wants_role_profile
            wants_prep = decision.wants_interview_prep
            if decision.intent in ("off_topic", "greeting") or not decision.role_title or not (wants_role or wants_prep):
                yield Event("done", result)
                return

            yield status("retrieving")
            ctx = await self.ground(decision.role_title)
            result["sources"] = [s.to_dict() for s in ctx.sources]
            result["reference_title"] = ctx.role["title"] if ctx.role else None
            yield Event(
                "sources",
                {"sources": result["sources"], "reference_title": result["reference_title"]},
            )
            reference = ctx.as_prompt()

            jobs: dict[asyncio.Task, str] = {}
            if wants_role:
                yield status("analysing")
                jobs[asyncio.create_task(analyse_role(
                    self.model_client, role_title=decision.role_title, focus=decision.focus,
                    reference=reference, history=history,
                ))] = "role_profile"
            if wants_prep:
                yield status("coaching")
                jobs[asyncio.create_task(coach_interview(
                    self.model_client, role_title=decision.role_title, difficulty=decision.difficulty,
                    focus=decision.focus, reference=reference, history=history,
                    already_asked=already_asked if decision.intent == "follow_up" else None,
                ))] = "interview_prep"

            pending = set(jobs)
            while pending:
                done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    kind = jobs[task]
                    try:
                        output = task.result()
                    except Exception as exc:  # noqa: BLE001 - report and keep the other agent going
                        log.exception("%s failed", kind)
                        yield Event("error", {"stage": kind, "message": friendly_error(exc)})
                        continue
                    data = output.model_dump()
                    result[kind] = data
                    yield Event(kind, data)
                    yield Event("say", {"text": output.spoken_intro})
        except Exception as exc:  # noqa: BLE001 - surface any failure to the browser
            log.exception("chat turn failed")
            yield Event("error", {"stage": "turn", "message": friendly_error(exc)})
        yield Event("done", result)


def friendly_error(exc: Exception) -> str:
    text = str(exc)
    if "api_key" in text.lower() or "authentication" in text.lower() or "401" in text:
        return "The OpenAI API key is missing or invalid. Check OPENAI_API_KEY in the .env file."
    if "rate limit" in text.lower() or "429" in text:
        return "The AI service is busy (rate limit). Please try again in a moment."
    return "Something went wrong while preparing the answer. Please try again."
