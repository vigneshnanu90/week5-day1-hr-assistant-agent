"""Role lookup: autocomplete and O*NET role details."""

from fastapi import APIRouter, Depends, HTTPException, Query

from app.api.deps import retriever_dep
from app.config import get_settings
from app.rag.retriever import Retriever

router = APIRouter(prefix="/api", tags=["roles"])


@router.get("/roles")
def search_roles(
    q: str = Query("", max_length=100),
    limit: int = Query(8, ge=1, le=25),
    retriever: Retriever = Depends(retriever_dep),
) -> list[dict]:
    return retriever.search_titles(q, limit)


@router.get("/roles/{code}")
def get_role(code: str, retriever: Retriever = Depends(retriever_dep)) -> dict:
    role = retriever.get_role(code)
    if role is None:
        raise HTTPException(404, "Role not found")
    return role


@router.get("/meta")
def meta(retriever: Retriever = Depends(retriever_dep)) -> dict:
    settings = get_settings()
    return {
        "model": settings.model,
        "roles": len(retriever.roles),
        "data_source": retriever.source_note,
        "vector_search": retriever.vector_enabled,
        "api_key_configured": bool(settings.openai_api_key),
    }
