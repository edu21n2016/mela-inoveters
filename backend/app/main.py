"""Mela server: creates the tables, serves every /api endpoint and runs the Check-in timer.

Run (from backend/):  uvicorn app.main:app --reload --port 8000 --no-access-log
Try every endpoint:   http://localhost:8000/docs

--no-access-log: the access log would write URLs like /api/places/search?q=<where she goes>.
"""
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import timer
from app.db import init_db
from app.demo_data import seed_demo
from app.staff_seed import seed_staff
from app.security import LimitMiddleware
from app.routers import alerts, guide, help, navigate, reports, staff, trips, voice


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_staff()  # partner-portal logins from STAFF_ACCOUNTS (Render has no shell)
    seed_demo()  # fictional cases for the judges, only when DEMO_DATA=1
    task = asyncio.create_task(timer.run_forever())  # Check-in: SMS when a trip is overdue
    yield
    task.cancel()


app = FastAPI(title="Mela server", version="0.1.0", lifespan=lifespan)
# Apply staff-login throttling and API request-size limits before routing requests.
app.add_middleware(LimitMiddleware)

for r in (alerts, reports, trips, staff, voice, help, guide, navigate):
    app.include_router(r.router)


@app.get("/api/health", tags=["Server"])
def health():
    """Is the server up?"""
    return {"ok": True}
