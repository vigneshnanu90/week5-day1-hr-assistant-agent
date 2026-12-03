"""Orchestration tests with the three agents replaced by fakes (no network)."""

import asyncio

import pytest

from app.agents import team as team_module
from app.agents.base import AgentError
from app.agents.schemas import InterviewPrep, InterviewQA, RoleProfile, RouterDecision
from app.agents.team import HRTeam, summarise_turn
from app.rag.retriever import get_retriever

PROFILE = RoleProfile(
    title="Junior Python Developer", summary="Builds Python services.", responsibilities=["Write code"],
    must_have_skills=["Python"], nice_to_have_skills=["Docker"], tools=["Git"],
    experience_level="0-2 years", career_path=["Junior", "Mid", "Senior"],
    related_roles=["Data Engineer"], spoken_intro="Here is the role.",
)
PREP = InterviewPrep(
    role_title="Junior Python Developer",
    questions=[InterviewQA(category="technical", difficulty="easy", question="What is a list?",
                           model_answer="An ordered, mutable sequence.", what_they_look_for="Basics")],
    prep_checklist=["Practise coding"], spoken_intro="And your questions.",
)


def decision(**overrides) -> RouterDecision:
    base = dict(intent="both", role_title="Junior Python Developer", wants_role_profile=True,
                wants_interview_prep=True, difficulty="mixed", focus="", reply="Let me look into that.")
    return RouterDecision(**(base | overrides))


async def collect(team: HRTeam, message: str = "python dev") -> list:
    return [e async for e in team.stream(message, "")]


@pytest.fixture
def fakes(monkeypatch):
    calls = {}

    def install(router_decision, role=PROFILE, prep=PREP):
        async def fake_route(client, message, history):
            return router_decision

        async def fake_analyse(client, **kw):
            calls["analyst"] = kw
            await asyncio.sleep(0.01)
            if isinstance(role, Exception):
                raise role
            return role

        async def fake_coach(client, **kw):
            calls["coach"] = kw
            return prep

        async def fake_match(client, role_title, candidates):
            calls["matcher"] = [c["title"] for c in candidates]
            return candidates[0] if candidates else None

        monkeypatch.setattr(team_module, "match_occupation", fake_match)
        monkeypatch.setattr(team_module, "route", fake_route)
        monkeypatch.setattr(team_module, "analyse_role", fake_analyse)
        monkeypatch.setattr(team_module, "coach_interview", fake_coach)
        return calls

    return install


def test_full_turn_event_order(fakes):
    # Tests run without the vector index, so use a title O*NET knows by name.
    calls = fakes(decision(role_title="Software Engineer"))
    events = asyncio.run(collect(HRTeam(None, get_retriever())))
    names = [e.event for e in events]
    assert names[:5] == ["status", "intent", "say", "status", "sources"]
    assert {"role_profile", "interview_prep"} <= set(names)
    assert names[-1] == "done"
    done = events[-1].data
    assert done["role_profile"]["title"] == "Junior Python Developer"
    assert done["interview_prep"]["questions"][0]["question"] == "What is a list?"
    # Retrieved O*NET reference data reaches the agents.
    assert calls["matcher"][0] == "Software Developers"
    assert "O*NET occupation" in calls["analyst"]["reference"]


def test_matcher_choosing_none_means_no_grounding(fakes, monkeypatch):
    calls = fakes(decision(role_title="Software Engineer"))

    async def match_none(client, role_title, candidates):
        return None

    monkeypatch.setattr(team_module, "match_occupation", match_none)
    events = asyncio.run(collect(HRTeam(None, get_retriever())))
    sources = next(e.data for e in events if e.event == "sources")
    assert sources["reference_title"] is None and sources["sources"] == []
    assert "No reference data" in calls["analyst"]["reference"]


def test_off_topic_skips_agents(fakes):
    calls = fakes(decision(intent="off_topic", role_title="", wants_role_profile=False, wants_interview_prep=False))
    names = [e.event for e in asyncio.run(collect(HRTeam(None, get_retriever())))]
    assert names == ["status", "intent", "say", "done"]
    assert not calls


def test_one_agent_failing_keeps_the_other(fakes):
    fakes(decision(), role=AgentError("boom"))
    events = asyncio.run(collect(HRTeam(None, get_retriever())))
    names = [e.event for e in events]
    assert "error" in names and "interview_prep" in names and names[-1] == "done"


def test_history_summary_lists_questions():
    line = summarise_turn("assistant", "Here you go", {"role_title": "QA", "interview_prep": PREP.model_dump()})
    assert "role discussed: QA" in line and "Q1. What is a list?" in line
