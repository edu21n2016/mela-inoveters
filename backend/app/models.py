"""The JSON bodies the app sends. Field names match the front end exactly (camelCase)."""
from typing import Literal, Optional

from pydantic import BaseModel, Field


class Location(BaseModel):
    lat: float
    lng: float
    accuracy: Optional[float] = None


# ----- Alerts (SOS, emergency PIN) -----
class AlertIn(BaseModel):
    id: Optional[str] = None
    source: str = "sos"  # sos | duress_pin | ...
    deviceId: Optional[str] = None
    location: Optional[Location] = None
    at: Optional[str] = None


class AlertCancel(BaseModel):
    id: str
    at: Optional[str] = None


# ----- Reports to EWLA -----
class Item(BaseModel):
    id: str
    type: Literal["photo", "audio", "video", "note"]
    mime: str = ""
    note: str = ""
    capturedAt: Optional[str] = None
    timeZone: Optional[str] = None
    location: Optional[Location] = None
    sha256: str = ""
    size: int = 0


class Contact(BaseModel):
    method: Literal["app", "call", "sms", "visit"] = "app"
    phone: str = ""
    safeTime: str = "anytime"
    visitDate: str = ""
    codeWord: str = ""


class ReportIn(BaseModel):
    id: str
    createdAt: Optional[str] = None
    receivers: list[str] = Field(default_factory=lambda: ["ewla"])
    description: str = ""
    items: list[Item] = Field(default_factory=list)
    contact: Optional[Contact] = None
    alertId: Optional[str] = None
    deviceId: Optional[str] = None


class ContactUpdate(BaseModel):
    contact: Contact


# ----- Check-in (trips) -----
class TripContact(BaseModel):
    name: str = ""
    phone: str


class TripIn(BaseModel):
    id: str
    mode: Literal["car", "place"]
    plate: str = ""
    colour: str = ""
    vehicleType: str = ""
    place: str = ""
    person: str = ""
    note: str = ""
    myName: str = ""
    myPhone: str = ""
    contacts: list[TripContact] = Field(default_factory=list, max_length=5)
    minutes: int
    startedAt: Optional[str] = None
    deadlineAt: str
    location: Optional[Location] = None
    lang: str = "en"
    deviceId: Optional[str] = None


class TripExtend(BaseModel):
    deadlineAt: str
    minutes: Optional[int] = None


class TripLocation(BaseModel):
    location: Location


class TripCancel(BaseModel):
    duress: bool = False
    location: Optional[Location] = None
    at: Optional[str] = None


# ----- Staff -----
class StaffLogin(BaseModel):
    username: str
    password: str
