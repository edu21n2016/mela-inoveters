"""The "Ask" guide: answers how-do-I questions. Owner: see backend/README.md."""
from fastapi import APIRouter
from pydantic import BaseModel

from app.stubs import not_built

router = APIRouter(prefix="/api/guide", tags=["Guide"])


class Question(BaseModel):
    question: str
    lang: str = "en"


@router.post("/ask")
def ask(body: Question):
    not_built("guide")
