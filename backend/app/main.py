"""FastAPI application.

Run from the backend folder:
    uvicorn app.main:app --reload
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.agents.base import create_model_client
from app.agents.team import HRTeam
from app.api import chat, prep, roles
from app.config import REPO_DIR, get_settings
from app.db.session import init_db
from app.rag.retriever import get_retriever

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    init_db()
    model_client = create_model_client(settings)
    app.state.team = HRTeam(model_client, get_retriever())
    try:
        yield
    finally:
        await model_client.close()


app = FastAPI(title="HR Interview Prep Assistant", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(chat.router)
app.include_router(roles.router)
app.include_router(prep.router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}


# Serve the built frontend (npm run build) from the same server, if present.
FRONTEND_DIST = REPO_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
