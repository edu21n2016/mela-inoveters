"""Navigate pass-through: the app gets places and routes; outside services are faked here."""
import pytest

from app.routers import navigate

NOMINATIM = [
    {"display_name": "Piassa, Arada, Addis Ababa, Ethiopia", "lon": "38.7525", "lat": "9.0350"},
    {"display_name": "Piassa, Arada, Addis Ababa, Ethiopia", "lon": "38.7526", "lat": "9.0351"},  # same place twice
    {"display_name": "Piassa Bus Stop, Gulele, Addis Ababa", "lon": "38.7500", "lat": "9.0400"},
]
PHOTON = {"features": [
    {"properties": {"name": "Piassa", "street": "Haile Selassie Street", "city": "Addis Ababa", "countrycode": "ET"},
     "geometry": {"coordinates": [38.7549, 9.0346]}},
    {"properties": {"name": "Piassa", "street": "Haile Selassie Street", "city": "Addis Ababa", "countrycode": "ET"},
     "geometry": {"coordinates": [38.7550, 9.0347]}},  # same place twice
    {"properties": {"name": "Piassa Hotel", "city": "Nairobi", "countrycode": "KE"},
     "geometry": {"coordinates": [36.8, -1.3]}},  # not in Ethiopia: dropped
]}
OSRM = {
    "code": "Ok",
    "routes": [{
        "distance": 1200.5,
        "geometry": {"coordinates": [[38.76, 9.01], [38.755, 9.02], [38.75, 9.03]]},
        "legs": [{"steps": [
            {"name": "Churchill Avenue", "distance": 900, "maneuver": {"type": "depart", "location": [38.76, 9.01]}},
            {"name": "Adwa Street", "distance": 300, "maneuver": {"type": "turn", "modifier": "left", "location": [38.755, 9.02]}},
        ]}],
        "weight": 1, "duration": 900,
    }],
}


@pytest.fixture
def fake(monkeypatch):
    navigate.clear_cache()
    calls = []

    async def _get(url, params=None):
        calls.append((url, params))
        if "routed-foot" in url:
            return OSRM
        return PHOTON if "photon" in url else NOMINATIM

    monkeypatch.setattr(navigate, "_get", _get)
    monkeypatch.setattr(navigate, "_last_search", 0.0)
    return calls


def test_search_uses_photon_and_keeps_only_ethiopia(client, fake):
    r = client.get("/api/places/search", params={"q": "Piassa", "lat": 9.0123, "lng": 38.7634, "lang": "am"})
    assert r.status_code == 200
    assert r.json()["places"] == [{"name": "Piassa", "detail": "Haile Selassie Street, Addis Ababa", "at": [38.7549, 9.0346]}]
    url, params = fake[0]
    assert "photon" in url
    assert (params["lat"], params["lon"]) == ("9.01", "38.76")  # her position rounded to about 1 km


def test_search_falls_back_to_nominatim(client, fake, monkeypatch):
    async def no_photon(*a):
        return []
    monkeypatch.setattr(navigate, "_photon", no_photon)
    r = client.get("/api/places/search", params={"q": "Piassa", "lat": 9.0123, "lng": 38.7634, "lang": "am"})
    places = r.json()["places"]
    assert places[0] == {"name": "Piassa", "detail": "Arada, Addis Ababa", "at": [38.7525, 9.035]}
    assert len(places) == 2
    params = fake[0][1]
    assert params["countrycodes"] == "et" and params["accept-language"] == "am,en"
    assert params["viewbox"] == "38.51,9.26,39.01,8.76"


def test_same_search_is_cached(client, fake):
    for _ in range(2):
        assert client.get("/api/places/search", params={"q": "Bole"}).status_code == 200
    assert len(fake) == 1


def test_search_needs_a_real_question(client, fake):
    assert client.get("/api/places/search", params={"q": "a"}).status_code == 422
    assert client.get("/api/places/search", params={"q": "Bole", "lang": "<script>"}).status_code == 422
    assert fake == []


def test_walk_route_keeps_only_what_the_app_uses(client, fake):
    r = client.get("/api/routes/walk", params={"from": "38.76,9.01", "to": "38.75,9.03"})
    assert r.status_code == 200
    route = r.json()["routes"][0]
    assert route["distance"] == 1200.5
    assert route["geometry"]["coordinates"][-1] == [38.75, 9.03]
    assert route["legs"][0]["steps"][1]["maneuver"] == {"type": "turn", "modifier": "left", "location": [38.755, 9.02]}
    assert "weight" not in route and "duration" not in route
    assert fake[0][0].endswith("/38.76000,9.01000;38.75000,9.03000")


def test_walk_route_refuses_bad_points(client, fake):
    assert client.get("/api/routes/walk", params={"from": "abc", "to": "38.75,9.03"}).status_code == 422
    assert client.get("/api/routes/walk", params={"from": "200,9", "to": "38.75,9.03"}).status_code == 422
    assert fake == []


def test_map_service_down_is_503_without_her_places(client, monkeypatch):
    import httpx
    navigate.clear_cache()

    class Down:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, *a, **k): raise httpx.ConnectError("no network")

    monkeypatch.setattr(navigate.httpx, "AsyncClient", Down)
    r = client.get("/api/routes/walk", params={"from": "38.76,9.01", "to": "38.75,9.03"})
    assert r.status_code == 503
    assert "38.7" not in r.text
