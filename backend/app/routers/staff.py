"""Partner dashboards (EWLA, police). Staff log in; she never does. Owner: see backend/README.md.

Rules: bcrypt passwords, token on every request, EWLA staff see only EWLA reports,
police only police ones, and every view/download goes in the audit table.
"""
from fastapi import APIRouter

from app.models import StaffLogin
from app.stubs import not_built

router = APIRouter(prefix="/api/staff", tags=["Staff"])


@router.post("/login")
def login(body: StaffLogin):
    not_built("staff login")


@router.get("/alerts")
def list_alerts(status: str = "open"):
    not_built("staff alerts")


@router.get("/reports")
def list_reports(receiver: str = "ewla"):
    not_built("staff reports")


@router.get("/reports/{report_id}")
def get_report(report_id: str):
    not_built("staff report")


@router.get("/trips")
def find_trips(phone: str = ""):
    not_built("staff trips")


@router.get("/files/{item_id}")
def get_file(item_id: str):
    not_built("staff files")
