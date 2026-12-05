"""Places near her: hospitals, health centres, clinics and police stations, nearest first.

GET /api/help/nearby?lat=9.01&lng=38.76&lang=am → {"places": [{id, kind, name, area, subcity, at, phone}]}

Asked through our server, so OpenStreetMap's services never see her phone. The phone sends only a
rounded position (about 1 km) and works out distances itself with her exact one. We round again
here, and never log lat/lng. Data: OpenStreetMap through the Overpass API (one request for all
kinds), kept 10 minutes per area so the same area is not asked again.
"""
import re
import time

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api/help", tags=["Help"])

# Public Overpass servers are often busy: try the next one when one is full or answers with an error page.
OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
HEADERS = {"User-Agent": "Mela-safety-app/0.1 (hackathon demo)"}
RADIUS_M = 5000
CACHE_SECONDS = 600
KINDS = {"hospital": "hospital", "clinic": "health", "doctors": "health", "centre": "health",
         "midwife": "midwife", "police": "police"}
# Not where she goes for help after violence.
NOT_FOR_HER = re.compile(r"dental|dentist|aesthetic|beauty|cosmetic|veterinar|animal|optic|\beye\b|laborator|"
                         r"diagnos|imaging|vaccin|pharmac|physiotherap|\bspa\b", re.I)

_cache: dict[str, tuple[float, list]] = {}


def clear_cache():
    """For tests."""
    _cache.clear()


def _query(lat: float, lng: float) -> str:
    around = f"around:{RADIUS_M},{lat},{lng}"
    return (f'[out:json][timeout:20];('
            f'nwr["amenity"~"^(hospital|clinic|doctors|police)$"]({around});'
            f'nwr["healthcare"~"^(hospital|clinic|centre|midwife)$"]({around}););out center tags 120;')


async def _overpass(lat: float, lng: float) -> list[dict]:
    q = _query(lat, lng)
    for url in OVERPASS:
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(25.0), headers=HEADERS) as c:
                res = await c.post(url, data={"data": q})
            if res.status_code == 200:
                return res.json().get("elements", [])
        except (httpx.HTTPError, ValueError):
            continue
    raise HTTPException(503, "Places service not reachable")


def _phone(t: dict) -> str | None:
    raw = t.get("phone") or t.get("contact:phone") or t.get("phone:mobile") or t.get("contact:mobile") or ""
    first = re.split(r"[;,/]", raw)[0].strip()
    return first if len(re.sub(r"[^\d+]", "", first)) >= 3 else None


def _name(t: dict, lang: str) -> str:
    if lang in ("am", "ti") and t.get("name:am"):
        return t["name:am"]
    if lang in ("en", "om") and t.get("name:en"):
        return t["name:en"]
    return t.get("name") or t.get("name:en") or t.get("name:am") or ""


def places_from(elements: list[dict], lang: str) -> list[dict]:
    out, seen = [], set()
    for e in elements:
        t = e.get("tags", {})
        kind = KINDS.get(t.get("amenity")) or KINDS.get(t.get("healthcare"))
        name = _name(t, lang)
        if not kind or not name or NOT_FOR_HER.search(name):
            continue
        lat, lng = (e.get("lat"), e.get("lon")) if "lat" in e else (e.get("center", {}).get("lat"), e.get("center", {}).get("lon"))
        if lat is None or lng is None:
            continue
        # The same place is often mapped twice (a point and a building): keep one, with any phone.
        key = (name.lower(), round(lat, 3), round(lng, 3))
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "id": f"{e.get('type', 'n')[0]}{e.get('id')}", "kind": kind, "name": name, "at": [lng, lat],
            "phone": _phone(t),
            "area": t.get("addr:suburb") or t.get("addr:neighbourhood") or t.get("addr:street") or "",
            "subcity": t.get("addr:district") or t.get("addr:city") or "",
        })
    return out


@router.get("/nearby")
async def nearby(lat: float = Query(ge=3, le=15), lng: float = Query(ge=32, le=48),
                 lang: str = Query("en", pattern="^[a-z]{2}$")):
    """Only inside Ethiopia's box. Rounded to about 1 km before anything leaves our server."""
    lat, lng = round(lat, 2), round(lng, 2)
    key = f"{lat},{lng},{lang}"
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
        return {"places": hit[1]}
    places = places_from(await _overpass(lat, lng), lang)
    _cache[key] = (time.monotonic(), places)
    if len(_cache) > 300:
        _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
    return {"places": places}
