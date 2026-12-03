"""Saved interview prep sheets."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, col, select

from app.db.models import SavedPrep
from app.db.session import get_session

router = APIRouter(prefix="/api/prep", tags=["prep"])


class PrepIn(BaseModel):
    role_title: str = Field(min_length=1, max_length=200)
    role_profile: dict | None = None
    interview_prep: dict | None = None
    notes: str = Field("", max_length=5000)


@router.post("", status_code=201)
def save_prep(body: PrepIn, db: Session = Depends(get_session)) -> SavedPrep:
    if not body.role_profile and not body.interview_prep:
        raise HTTPException(422, "Nothing to save")
    prep = SavedPrep(**body.model_dump())
    db.add(prep)
    db.commit()
    db.refresh(prep)
    return prep


@router.get("")
def list_preps(db: Session = Depends(get_session)) -> list[dict]:
    rows = db.exec(select(SavedPrep).order_by(col(SavedPrep.created_at).desc())).all()
    return [
        {
            "id": p.id,
            "role_title": p.role_title,
            "created_at": p.created_at,
            "questions": len((p.interview_prep or {}).get("questions", [])),
        }
        for p in rows
    ]


@router.get("/{prep_id}")
def get_prep(prep_id: str, db: Session = Depends(get_session)) -> SavedPrep:
    prep = db.get(SavedPrep, prep_id)
    if prep is None:
        raise HTTPException(404, "Prep sheet not found")
    return prep


@router.delete("/{prep_id}", status_code=204)
def delete_prep(prep_id: str, db: Session = Depends(get_session)) -> None:
    prep = db.get(SavedPrep, prep_id)
    if prep is None:
        raise HTTPException(404, "Prep sheet not found")
    db.delete(prep)
    db.commit()
