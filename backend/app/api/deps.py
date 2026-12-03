from fastapi import Request

from app.agents.team import HRTeam
from app.rag.retriever import Retriever, get_retriever


def get_team(request: Request) -> HRTeam:
    return request.app.state.team


def retriever_dep() -> Retriever:
    return get_retriever()
