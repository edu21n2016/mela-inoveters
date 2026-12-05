
"""Check-in alert: the SMS text and sending it.         OWNER: Eden      docs/BACKEND.md §3.4

Used by the timer (time ran out) and by /cancel with duress (emergency PIN).
The contacts' text is the same as the preview the app shows her (smsText() in frontend/src/vault/SafeTrip.jsx);
the police get their own version (POLICE_SMS_LANG, Amharic by default).
It never contains her name.
"""
import json
import logging
import sqlite3
from datetime import datetime, timedelta, timezone

from app.config import settings
from app.db import insert_once, now
from app.sms import send_sms

log = logging.getLogger("mela.checkin")
POLICE = "991"
ADDIS = timezone(timedelta(hours=3))  # Ethiopia has no daylight saving: always UTC+3

# Two texts: one for her trusted contacts (who may never have heard of Mela), one for the police.
# Calm and clear: contacts first check on her; the police only if they can't reach her and worry.
# Must match the preview in the app (smsText() in frontend/src/vault/SafeTrip.jsx, strings.js sms*).
# {phone} is filled only if she gave her number; with no name the text stays anonymous ("anon").
TEXTS = {
    "en": {
        "head": "Mela safety check: {name} did not check in by {time} as planned.",
        "head_anon": "Mela safety check: someone who chose you as a trusted contact did not check in by {time} as planned.",
        "was": "She was {details}.", "was_anon": "They were {details}.",
        "where": "Last known place: {where}.",
        "call": "Please check that she is OK: call her{phone} or reach her another way.",
        "call_anon": "Please check that they are OK{phone}.",
        "phone": " on {phone}",
        "police_if": "If you can't reach her and think she may not be safe, call the police on {police}.",
        "police_if_anon": "If you can't reach them and think they may not be safe, call the police on {police}.",
        "tail": "({name} chose you as a trusted contact in Mela, a safety app.)",
        "car": "in this vehicle: {type}, plate {plate}{colour}", "place": "at {place}{person}", "person": ", meeting {person}",
        "sep": ", ", "safe": "Mela update: {name} checked in at {time} and says she is safe. No need to call the police. You can call her{phone} to be sure she is OK. Thank you for checking on her.", "safe_anon": "Mela update: the person who chose you as a trusted contact checked in at {time} and says they are safe. No need to call the police. You can call them{phone} to be sure they are OK. Thank you.", "p_safe": "Mela update for the police: {who} checked in at {time} and says she is safe. The earlier alert can be closed.", "unknown": "not known",
        "types": {"vtTaxi": "Taxi", "vtRide": "Ride app", "vtBajaj": "Bajaj", "vtBus": "Minibus", "vtOther": "Other"},
        "p_head": "Mela alert for the police: {who} did not check in by {time} as planned, and may not be safe.",
        "p_woman": "a woman", "p_phone": "Her phone: {phone}.", "p_tail": "Her trusted contacts got an alert too.",
    },
    "am": {
        "head": "የመላ የደህንነት ማሳወቂያ፦ {name} እንደታቀደው እስከ {time} ድረስ አላረጋገጠችም።",
        "head_anon": "የመላ የደህንነት ማሳወቂያ፦ እርስዎን የታመነ ሰው አድርገው የመረጡ ሰው እንደታቀደው እስከ {time} ድረስ አላረጋገጡም።",
        "was": "የነበረችበት፦ {details}።", "was_anon": "የነበሩበት፦ {details}።",
        "where": "የመጨረሻ የታወቀ ቦታ፦ {where}።",
        "call": "እባክዎ ደህና መሆኗን ያረጋግጡ፦{phone} ይደውሉላት ወይም በሌላ መንገድ ያግኟት።",
        "call_anon": "እባክዎ ደህና መሆናቸውን ያረጋግጡ{phone}።",
        "phone": " በ{phone}",
        "police_if": "ማግኘት ካልቻሉና ደህና ላይሆን ትችላለች ብለው ካሰቡ ለፖሊስ በ{police} ይደውሉ።",
        "police_if_anon": "ማግኘት ካልቻሉና ደህና ላይሆኑ ይችላሉ ብለው ካሰቡ ለፖሊስ በ{police} ይደውሉ።",
        "tail": "({name} በደህንነት መተግበሪያው መላ ላይ እርስዎን የታመነ ሰው አድርጋ መርጣዎታለች።)",
        "car": "{type}፣ ታርጋ {plate}{colour}", "place": "በ{place}{person}", "person": "፣ ከ{person} ጋር",
        "sep": "፣ ", "safe": "የመላ ማሻሻያ፦ {name} በ{time} አረጋግጣለች፤ ደህና መሆኗን ገልጻለች። ለፖሊስ መደወል አያስፈልግም። ደህና መሆኗን ለማረጋገጥ{phone} ሊደውሉላት ይችላሉ። ስላጣሩላት እናመሰግናለን።", "safe_anon": "የመላ ማሻሻያ፦ እርስዎን የታመነ ሰው አድርገው የመረጡት ሰው በ{time} አረጋግጠዋል፤ ደህና መሆናቸውን ገልጸዋል። ለፖሊስ መደወል አያስፈልግም። ደህና መሆናቸውን ለማረጋገጥ{phone} ሊደውሉላቸው ይችላሉ። እናመሰግናለን።", "p_safe": "የመላ ማሻሻያ ለፖሊስ፦ {who} በ{time} አረጋግጣለች፤ ደህና መሆኗን ገልጻለች። ቀደም ያለው ማሳወቂያ ሊዘጋ ይችላል።", "unknown": "አይታወቅም",
        "types": {"vtTaxi": "ታክሲ", "vtRide": "የራይድ መኪና", "vtBajaj": "ባጃጅ", "vtBus": "ሚኒባስ", "vtOther": "ሌላ መኪና"},
        "p_head": "የመላ ማሳወቂያ ለፖሊስ፦ {who} እንደታቀደው እስከ {time} ድረስ አላረጋገጠችም፤ ደህና ላትሆን ትችላለች።",
        "p_woman": "አንዲት ሴት", "p_phone": "ስልኳ፦ {phone}።", "p_tail": "ለታመኑ ሰዎቿም ማሳወቂያ ተልኳል።",
    },
    "om": {
        "head": "Hubachiisa nageenyaa Mela: {name} akka karoorfametti hanga {time} hin mirkaneessine.",
        "head_anon": "Hubachiisa nageenyaa Mela: namni isin akka nama amanamaatti filate tokko akka karoorfametti hanga {time} hin mirkaneessine.",
        "was": "Bakka turte: {details}.", "was_anon": "Bakka ture: {details}.",
        "where": "Bakka dhumaa beekamu: {where}.",
        "call": "Maaloo nagaa ishee mirkaneessaa: isheef bilbilaa{phone} ykn karaa biraan qunnamaa.",
        "call_anon": "Maaloo nagaa isaanii mirkaneessaa{phone}.",
        "phone": " ({phone})",
        "police_if": "Yoo ishee argachuu dadhabdanii nagaa dhiisuu ishee shakkitan, poolisii {police} bilbilaa.",
        "police_if_anon": "Yoo isaan argachuu dadhabdanii nagaa dhiisuu isaanii shakkitan, poolisii {police} bilbilaa.",
        "tail": "({name} appii nageenyaa Mela irratti isin akka nama amanamaatti filatteetti.)",
        "car": "{type} keessa, taargaa {plate}{colour}", "place": "{place} irra{person}", "person": ", {person} waliin",
        "sep": ", ", "safe": "Haaromsa Mela: {name} sa'aatii {time} mirkaneessiteetti, nagaa akka jirtu himteetti. Poolisiif bilbiluun hin barbaachisu. Nagaa ishee mirkaneeffachuuf isheef bilbiluu dandeessu{phone}. Waan ishee gaafattaniif galatoomaa.", "safe_anon": "Haaromsa Mela: namni isin akka nama amanamaatti filate sa'aatii {time} mirkaneesseera, nagaa akka jiru himeera. Poolisiif bilbiluun hin barbaachisu. Nagaa isaanii mirkaneeffachuuf bilbiluu dandeessu{phone}. Galatoomaa.", "p_safe": "Haaromsa Mela poolisiif: {who} sa'aatii {time} mirkaneessiteetti, nagaa akka jirtu himteetti. Hubachiisni duraa cufamuu danda'a.", "unknown": "hin beekamu",
        "types": {"vtTaxi": "Taaksii", "vtRide": "Appii raayidii", "vtBajaj": "Baajaajii", "vtBus": "Miinibaasii", "vtOther": "Konkolaataa biraa"},
        "p_head": "Hubachiisa Mela poolisiif: {who} akka karoorfametti hanga {time} hin mirkaneessine; nagaa dhiisuu dandeessi.",
        "p_woman": "dubartii tokko", "p_phone": "Bilbila ishee: {phone}.", "p_tail": "Namoonni ishee amanamoon hubachiisa argataniiru.",
    },
    "ti": {
        "head": "መጠንቀቕታ ድሕንነት መላ፦ {name} ከም ዝተመደበ ክሳብ {time} ኣየረጋገጸትን።",
        "head_anon": "መጠንቀቕታ ድሕንነት መላ፦ ንስኹም ከም እሙን ሰብ ዝመረጸኩም ሰብ ከም ዝተመደበ ክሳብ {time} ኣየረጋገጸን።",
        "was": "ዝነበረቶ፦ {details}።", "was_anon": "ዝነበሮ፦ {details}።",
        "where": "ናይ መወዳእታ ዝፍለጥ ቦታ፦ {where}።",
        "call": "በጃኹም ደሓን ምዃና ኣረጋግጹ፦{phone} ደውሉላ ወይ ብኻልእ መንገዲ ተራኸብዋ።",
        "call_anon": "በጃኹም ደሓን ምዃኖም ኣረጋግጹ{phone}።",
        "phone": " ናብ {phone}",
        "police_if": "ክትረኽብዋ እንተዘይኪኢልኩምን ደሓን ዘይትኸውን ኮይኑ እንተተሰሚዑኩምን፣ ናብ ፖሊስ {police} ደውሉ።",
        "police_if_anon": "ክትረኽብዎም እንተዘይኪኢልኩምን ደሓን ዘይኮኑ ኮይኑ እንተተሰሚዑኩምን፣ ናብ ፖሊስ {police} ደውሉ።",
        "tail": "({name} ኣብ መላ፣ ናይ ድሕንነት ኣፕ፣ ከም እሙን ሰብ መሪጻትኩም።)",
        "car": "ኣብ {type}፣ ሰሌዳ {plate}{colour}", "place": "ኣብ {place}{person}", "person": "፣ ምስ {person}",
        "sep": "፣ ", "safe": "ሓድሽ ሓበሬታ መላ፦ {name} ኣብ {time} ኣረጋጊጻ፤ ደሓን ምዃና ገሊጻ። ናብ ፖሊስ ምድዋል ኣየድልን። ደሓን ምዃና ንምርግጋጽ{phone} ክትድውሉላ ትኽእሉ ኢኹም። ስለ ዝተሓተትኩምላ የቐንየልና።", "safe_anon": "ሓድሽ ሓበሬታ መላ፦ ንስኹም ከም እሙን ሰብ ዝመረጸኩም ሰብ ኣብ {time} ኣረጋጊጹ፤ ደሓን ምዃኑ ገሊጹ። ናብ ፖሊስ ምድዋል ኣየድልን። ደሓን ምዃኑ ንምርግጋጽ{phone} ክትድውሉሉ ትኽእሉ ኢኹም። የቐንየልና።", "p_safe": "ሓድሽ ሓበሬታ መላ ንፖሊስ፦ {who} ኣብ {time} ኣረጋጊጻ፤ ደሓን ምዃና ገሊጻ። እቲ ቅድሚኡ ዝነበረ መጠንቀቕታ ክዕጾ ይኽእል።", "unknown": "ኣይፍለጥን",
        "types": {"vtTaxi": "ታክሲ", "vtRide": "ራይድ", "vtBajaj": "ባጃጅ", "vtBus": "ሚኒባስ", "vtOther": "ካልእ መኪና"},
        "p_head": "መጠንቀቕታ መላ ንፖሊስ፦ {who} ከም ዝተመደበ ክሳብ {time} ኣየረጋገጸትን፤ ደሓን ዘይትኸውን ትኽእል።",
        "p_woman": "ሓንቲ ጓል ኣንስተይቲ", "p_phone": "ስልካ፦ {phone}።", "p_tail": "እሙናት ሰባታ'ውን መጠንቀቕታ በጺሕዎም።",
    },
}


def to_utc(value: str) -> str:
    """Any ISO time the phone sends ("…T10:30:00.000Z", "+03:00") → "2026-12-05T10:30:00Z".
    Stored in one format, so the timer can compare it with now() as text. Raises ValueError if not a time."""
    t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if t.tzinfo is None:
        t = t.replace(tzinfo=timezone.utc)
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sms_text(trip: sqlite3.Row, location: dict | None = None, police: bool = False) -> str:
    """The SMS for her trusted contacts, or (police=True) the police version."""
    d = json.loads(trip["details_json"] or "{}")
    t = TEXTS.get(settings.police_sms_lang if police else d.get("lang"), TEXTS["en"])
    time = datetime.fromisoformat(trip["deadline_at"].replace("Z", "+00:00")).astimezone(ADDIS).strftime("%H:%M")
    if trip["mode"] == "car":
        details = t["car"].format(type=t["types"].get(d.get("vehicleType"), t["types"]["vtOther"]),
                                  plate=(d.get("plate") or "").strip(), colour=t["sep"] + d["colour"] if d.get("colour") else "")
    else:
        details = t["place"].format(place=d.get("place") or "",
                                    person=t["person"].format(person=d["person"]) if d.get("person") else "")
    lat, lng = (location["lat"], location["lng"]) if location else (trip["last_lat"], trip["last_lng"])
    where = f"osm.org/?mlat={lat:.5f}&mlon={lng:.5f}" if lat is not None and lng is not None else t["unknown"]
    # Cut, never refuse: a trip must not fail because a name is long.
    name, phone = (d.get("myName") or "").strip()[:40], (d.get("myPhone") or "").strip()[:20]

    if police:
        parts = [t["p_head"].format(who=name or t["p_woman"], time=time), t["was"].format(details=details),
                 t["where"].format(where=where), t["p_phone"].format(phone=phone) if phone else "", t["p_tail"]]
    else:
        anon = "" if name else "_anon"
        parts = [t["head" + anon].format(name=name, time=time), t["was" + anon].format(details=details),
                 t["where"].format(where=where),
                 t["call" + anon].format(phone=t["phone"].format(phone=phone) if phone else ""),
                 t["police_if" + anon].format(police=POLICE),
                 t["tail"].format(name=name) if name else ""]
    return " ".join(p for p in parts if p)


def send_trip_alert(db: sqlite3.Connection, trip_id: str, location: dict | None = None) -> bool:
    """Mark the trip 'alerted' and SMS every contact and the police number. Only once per trip.

    Returns False if the trip is not active (cancelled, already alerted, unknown).
    If sending fails, the trip goes back to 'active' so the timer tries again in 30 s:
    for a safety alert, a late SMS is better than none.
    """
    claimed = db.execute("UPDATE trips SET status = 'alerted', alerted_at = ? WHERE id = ? AND status = 'active'",
                         (now(), trip_id)).rowcount == 1
    if not claimed:
        return False
    trip = db.execute("SELECT * FROM trips WHERE id = ?", (trip_id,)).fetchone()
    if location:  # the place she was when she typed the emergency PIN is the newest one
        db.execute("UPDATE trips SET last_lat = ?, last_lng = ?, last_at = ? WHERE id = ?",
                   (location["lat"], location["lng"], now(), trip_id))
    db.commit()  # let go of the write lock before the slow SMS calls (other requests and the SMS counter need it)
    text = sms_text(trip, location)
    contacts = [c.get("phone") for c in json.loads(trip["contacts_json"] or "[]")]
    to = [(phone, text) for phone in dict.fromkeys(p for p in contacts if p)]  # each number once, in order
    if settings.police_alert_phone and settings.police_alert_phone not in contacts:
        to.append((settings.police_alert_phone, sms_text(trip, location, police=True)))
    try:
        _send_once(db, trip_id, "alert", to)
    except Exception:
        db.execute("UPDATE trips SET status = 'active', alerted_at = NULL WHERE id = ?", (trip_id,))
        log.exception("trip alert SMS failed, will retry the missing ones (trip %s)", trip_id)  # the id only
        return False
    # Also on the police/EWLA alert list, like an SOS (source 'trip').
    lat = location["lat"] if location else trip["last_lat"]
    lng = location["lng"] if location else trip["last_lng"]
    insert_once(db, "alerts", {"id": f"trip-{trip_id}", "source": "trip", "device_id": trip["device_id"],
                               "lat": lat, "lng": lng, "at": now(), "created_at": now()})
    return True


def _send_once(db: sqlite3.Connection, trip_id: str, kind: str, to: list[tuple[str, str]]) -> None:
    """SMS each (phone, text) that has not had this trip's `kind` SMS yet, and remember each one at once.
    Raises on the first failure; a retry then texts only the people still missing."""
    for phone, text in to:
        if db.execute("SELECT 1 FROM sms_sent WHERE trip_id = ? AND kind = ? AND phone = ?",
                      (trip_id, kind, phone)).fetchone():
            continue
        send_sms(phone, text)
        db.execute("INSERT OR IGNORE INTO sms_sent (trip_id, kind, phone, at) VALUES (?, ?, ?, ?)",
                   (trip_id, kind, phone, now()))
        db.commit()


def send_all_clear(db: sqlite3.Connection, trip_id: str) -> bool:
    """She checked in with her PIN AFTER the alert went out: tell the same people she is safe. Only once.

    Returns False if the trip was not in 'alerted' state. If sending fails, the trip stays 'alerted' and
    the error makes the phone resend its cancel later (its offline queue), so the all-clear is not lost.
    """
    if db.execute("UPDATE trips SET status = 'safe' WHERE id = ? AND status = 'alerted'", (trip_id,)).rowcount != 1:
        return False
    trip = db.execute("SELECT * FROM trips WHERE id = ?", (trip_id,)).fetchone()
    d = json.loads(trip["details_json"] or "{}")
    name = (d.get("myName") or "").strip()[:40]
    her_phone = (d.get("myPhone") or "").strip()[:20]
    time = datetime.now(ADDIS).strftime("%H:%M")
    t = TEXTS.get(d.get("lang"), TEXTS["en"])
    p = TEXTS.get(settings.police_sms_lang, TEXTS["en"])
    contacts = [c.get("phone") for c in json.loads(trip["contacts_json"] or "[]")]
    to = [(phone, (t["safe"] if name else t["safe_anon"]).format(
        name=name, time=time, phone=t["phone"].format(phone=her_phone) if her_phone else ""))
        for phone in dict.fromkeys(x for x in contacts if x)]
    if settings.police_alert_phone and settings.police_alert_phone not in contacts:
        to.append((settings.police_alert_phone, p["p_safe"].format(who=name or p["p_woman"], time=time)))
    db.commit()  # no write lock held during the SMS calls
    try:
        _send_once(db, trip_id, "safe", to)
    except Exception:
        db.execute("UPDATE trips SET status = 'alerted' WHERE id = ?", (trip_id,))
        db.commit()  # keep 'alerted' even though the request fails below
        raise
    db.execute("UPDATE alerts SET status = 'cancelled' WHERE id = ?", (f"trip-{trip_id}",))
    return True
