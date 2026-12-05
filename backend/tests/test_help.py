"""Help nearby: hospitals, health centres and police near her, through our server. Overpass is faked."""
import pytest

from app.routers import help as helpr

ELEMENTS = [
    {"type": "node", "id": 1, "lat": 9.0105, "lon": 38.7612,
     "tags": {"amenity": "police", "name": "Legehar Police Station", "name:am": "ለገሀር ፖሊስ ጣቢያ", "phone": "+251115546267; +251911000000"}},
    {"type": "way", "id": 2, "center": {"lat": 9.0200, "lon": 38.7500},
     "tags": {"amenity": "hospital", "name": "Demo General Hospital", "addr:suburb": "Arada"}},
    {"type": "node", "id": 3, "lat": 9.0200, "lon": 38.7500,
     "tags": {"amenity": "hospital", "name": "Demo General Hospital"}},  # same place mapped twice
    {"type": "node", "id": 4, "lat": 9.015, "lon": 38.77, "tags": {"amenity": "clinic", "name": "Smile Dental Clinic"}},
    {"type": "node", "id": 5, "lat": 9.016, "lon": 38.77, "tags": {"healthcare": "centre", "name": "Bole Health Center"}},
    {"type": "node", "id": 6, "lat": 9.017, "lon": 38.77, "tags": {"amenity": "police"}},  # no name: skipped
]


@pytest.fixture
def fake(monkeypatch):
    helpr.clear_cache()
    calls = []

    async def overpass(lat, lng):
        calls.append((lat, lng))
        return ELEMENTS

    monkeypatch.setattr(helpr, "_overpass", overpass)
    return calls


def test_nearby_lists_help_places_only(client, fake):
    r = client.get("/api/help/nearby", params={"lat": 9.012345, "lng": 38.763456})
    assert r.status_code == 200
    places = r.json()["places"]
    assert [p["name"] for p in places] == ["Legehar Police Station", "Demo General Hospital", "Bole Health Center"]
    police = places[0]
    assert police["kind"] == "police" and police["phone"] == "+251115546267" and police["at"] == [38.7612, 9.0105]
    assert places[1]["area"] == "Arada" and places[2]["kind"] == "health"
    assert fake == [(9.01, 38.76)]  # rounded to about 1 km before leaving our server


def test_names_in_her_script(client, fake):
    places = client.get("/api/help/nearby", params={"lat": 9.01, "lng": 38.76, "lang": "am"}).json()["places"]
    assert places[0]["name"] == "ለገሀር ፖሊስ ጣቢያ"


def test_same_area_is_cached(client, fake):
    for _ in range(3):
        client.get("/api/help/nearby", params={"lat": 9.0101, "lng": 38.7602})
    assert len(fake) == 1


def test_only_inside_ethiopia(client, fake):
    assert client.get("/api/help/nearby", params={"lat": 51.5, "lng": -0.1}).status_code == 422
    assert fake == []
