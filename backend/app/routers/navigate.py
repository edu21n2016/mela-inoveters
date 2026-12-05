"""Place search and walking routes, passed through our server so outside services never see her.
Owner: Edi (docs/BACKEND.md §3.7).

GET /api/places/search?q=Piassa&lat=9.01&lng=38.76&lang=am  → [{name, detail, at: [lng, lat]}]
GET /api/routes/walk?from=38.76,9.01&to=38.75,9.03          → {routes: [{distance, geometry, legs}]}

Nominatim (search) and the OSRM foot router see only our server: not her phone, not her IP.
Never log q, from or to: together they say where she lives and goes.
Nominatim's rule for free use: at most 1 request a second, with a User-Agent that names the app.
Answers are kept in memory for 10 minutes, so the same search is not sent twice.
"""
import asyncio
import time

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(tags=["Navigate"])

SEARCH_URL = "https://nominatim.openstreetmap.org/search"
ROUTE_URL = "https://routing.openstreetmap.de/routed-foot/route/v1/foot"
HEADERS = {"User-Agent": "Mela-safety-app/0.1 (hackathon demo)"}
TIMEOUT = httpx.Timeout(12.0)
CACHE_SECONDS = 600
CACHE_MAX = 500

_cache: dict[str, tuple[float, object]] = {}
_search_lock = asyncio.Lock()
_last_search = 0.0


def _cached(key: str):
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
        return hit[1]
    return None


def _remember(key: str, value):
    if len(_cache) >= CACHE_MAX:  # small and simple: drop the oldest entry
        _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
    _cache[key] = (time.monotonic(), value)


def clear_cache():
    """For tests."""
    global _last_search
    _cache.clear()
    _last_search = 0.0


async def _get(url: str, params: dict | None = None):
    res = None
    for attempt in range(2):  # one quick retry: a dropped connection or DNS blip is common on mobile networks
        try:
            async with httpx.AsyncClient(timeout=TIMEOUT, headers=HEADERS) as c:
                res = await c.get(url, params=params)
            break
        except httpx.TransportError:
            if attempt:
                raise HTTPException(503, "Map service not reachable") from None  # no URL here: it holds her places
            await asyncio.sleep(0.5)
    if res.status_code >= 400:
        raise HTTPException(503, f"Map service answered {res.status_code}")
    return res.json()


def _point(text: str, name: str) -> tuple[float, float]:
    """'lng,lat' → (lng, lat), only inside the world's limits."""
    try:
        lng, lat = (float(v) for v in text.split(","))
    except ValueError:
        raise HTTPException(422, f"{name} must be lng,lat") from None
    if not (-180 <= lng <= 180 and -90 <= lat <= 90):
        raise HTTPException(422, f"{name} is outside the map")
    return lng, lat


@router.get("/api/places/search")
async def search_places(
    q: str = Query(min_length=2, max_length=120),
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    lang: str = Query("en", pattern="^[a-z]{2}$"),
):
    """Places in Ethiopia, closest to her first when the phone sends a (rough) position."""
    params = {"q": q.strip(), "format": "jsonv2", "limit": "6", "countrycodes": "et", "accept-language": f"{lang},en"}
    if lat is not None and lng is not None:
        x, y = round(lng, 2), round(lat, 2)  # about 1 km: enough to rank nearby places first
        params["viewbox"] = ",".join(f"{v:.2f}" for v in (x - 0.25, y + 0.25, x + 0.25, y - 0.25))
    key = "s|" + "|".join(f"{k}={v}" for k, v in sorted(params.items()))
    if (hit := _cached(key)) is not None:
        return hit

    global _last_search
    async with _search_lock:  # Nominatim: one request a second for the whole server
        wait = 1.0 - (time.monotonic() - _last_search)
        if wait > 0:
            await asyncio.sleep(wait)
        _last_search = time.monotonic()
        raw = await _get(SEARCH_URL, params)

    seen, places = set(), []
    for x in raw if isinstance(raw, list) else []:
        parts = [t.strip() for t in str(x.get("display_name", "")).split(",")]
        place = {"name": parts[0], "detail": ", ".join(parts[1:3]), "at": [float(x["lon"]), float(x["lat"])]}
        k = f"{place['name']}|{place['detail']}"
        if parts[0] and k not in seen:
            seen.add(k)
            places.append(place)
    result = {"places": places}
    _remember(key, result)
    return result


@router.get("/api/routes/walk")
async def walk_route(from_: str = Query(alias="from", max_length=60), to: str = Query(max_length=60)):
    """Up to 3 walking routes, as the OSRM foot router gives them (only the parts the app uses)."""
    a, b = _point(from_, "from"), _point(to, "to")
    path = f"{a[0]:.5f},{a[1]:.5f};{b[0]:.5f},{b[1]:.5f}"
    key = "r|" + path
    if (hit := _cached(key)) is not None:
        return hit
    data = await _get(f"{ROUTE_URL}/{path}", {"alternatives": "3", "overview": "full", "geometries": "geojson", "steps": "true"})
    if data.get("code") != "Ok":
        raise HTTPException(404, "No walking route found")
    routes = [
        {
            "distance": r["distance"],
            "geometry": {"coordinates": r["geometry"]["coordinates"]},
            "legs": [
                {"steps": [{"name": s.get("name", ""), "distance": s.get("distance", 0),
                            "maneuver": {k: s["maneuver"].get(k) for k in ("type", "modifier", "location")}}
                           for s in leg.get("steps", [])]}
                for leg in r.get("legs", [])
            ],
        }
        for r in data.get("routes", [])
    ]
    result = {"code": "Ok", "routes": routes}
    _remember(key, result)
    return result


@router.get("/api/safety")
def safety(bbox: str):
    """Later: street lights, busy places, police near a route. Not built yet."""
    from app.stubs import not_built

    not_built("safety data")
