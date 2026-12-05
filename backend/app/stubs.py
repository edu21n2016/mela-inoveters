"""Placeholder for endpoints not built yet.

501 tells the phone "not now": it keeps the data and tries again later, so nothing is lost.
"""
from fastapi import HTTPException


def not_built(what: str):
    raise HTTPException(status_code=501, detail=f"Not built yet: {what}")
