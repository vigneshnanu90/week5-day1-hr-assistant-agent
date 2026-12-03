"""Matcher agent: picks the O*NET occupation that grounds the requested role.

Retrieval returns a shortlist (title matches plus semantic neighbours); this
small LLM call chooses the right one, or none, so the analyst is never
grounded in an unrelated occupation.
"""

from autogen_core.models import ChatCompletionClient

from app.agents.base import run_structured
from app.agents.schemas import OccupationMatch

SYSTEM = """You map job titles to O*NET occupations.
Pick the candidate whose real-world work is closest to the requested role. A broader
occupation is fine (a "DevOps Engineer" fits "Software Developers"). Answer 'none' if
every candidate does different work (a "Prompt Engineer" is not an "Industrial Engineer")."""


async def match_occupation(client: ChatCompletionClient, role_title: str, candidates: list[dict]) -> dict | None:
    if not candidates:
        return None
    lines = "\n".join(f"- {c['code']}: {c['title']} - {c['description'][:160]}" for c in candidates)
    task = f"Requested role: {role_title}\n\nCandidates:\n{lines}"
    result = await run_structured(
        client, name="matcher", system_message=SYSTEM, task=task, output_type=OccupationMatch
    )
    return next((c for c in candidates if c["code"] == result.code.strip()), None)
