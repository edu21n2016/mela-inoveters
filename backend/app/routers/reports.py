"""Reports to EWLA (and police for SOS). Owner: see backend/README.md.

POST /api/reports                         body ReportIn → save once, make a case code like MEL-4821
                                          → {"caseCode": "MEL-4821"}  (the app then shows "Sent")
POST /api/reports/{id}/contact            body ContactUpdate → update how staff may reach her → {}
POST /api/reports/{id}/files/{item_id}    raw file bytes → check sha256 matches the item, save → {}
"""
from fastapi import APIRouter, Request

from app.models import ContactUpdate, ReportIn
from app.stubs import not_built

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.post("")
def create_report(body: ReportIn):
    not_built("reports")


@router.post("/{report_id}/contact")
def update_contact(report_id: str, body: ContactUpdate):
    not_built("report contact")


@router.post("/{report_id}/files/{item_id}")
async def upload_file(report_id: str, item_id: str, request: Request):
    not_built("report files")
