import { useEffect, useState } from 'react';
import { getContacts, saveContacts, getMe, saveMe, getTrip, startTrip, syncTrip, extendTrip, pingLocation, endTrip, tripDuressAlert } from '../lib/trips.js';
import { checkPin } from '../lib/pin.js';
import Icon from '../ui/Icon.jsx';
import { POLICE } from '../lib/numbers.js';

const BASE_DURATIONS = [30, 60, 120, 180];
const PING_MS = 2 * 60_000;
const RETRY_MS = 30_000;
const PHONE_RE = /^\+?\d{9,13}$/;
const cleanPhone = (p) => p.replace(/\s/g, '');

// Check-in tab (FR-8): before a ride or a meeting, set a time. If she does not check in
// with her PIN in time, the SERVER alerts her contacts and the police with her last location.
let decoyTrip = null; // memory only, gone when the page reloads (nothing written in emergency-PIN mode)

export default function SafeTrip({ s, lang, cryptoKey, decoy, flash }) {
  const [trip, setTripState] = useState(decoy ? decoyTrip : null);
  // Emergency-PIN Mela: the trip lives in memory only, but must survive a tab switch like a real one.
  const setTrip = (t) => { if (decoy) decoyTrip = t; setTripState(t); };
  const [contacts, setContacts] = useState([]);
  const [me, setMe] = useState({ myName: '', myPhone: '' }); // optional, for the SMS only

  useEffect(() => {
    if (!cryptoKey) return;
    getTrip(cryptoKey).then(setTrip);
    getContacts(cryptoKey).then(setContacts);
    getMe(cryptoKey).then(setMe);
  }, [cryptoKey]);

  async function updateContacts(list) {
    setContacts(list);
    await saveContacts(cryptoKey, list); // writes nothing in the decoy (no key)
  }

  async function start(details) {
    if (decoy) {
      const now = Date.now();
      return setTrip({ ...details, startedAt: new Date(now).toISOString(), deadlineAt: new Date(now + details.minutes * 60_000).toISOString(), serverOk: true });
    }
    setTrip(await startTrip(cryptoKey, details, lang));
  }

  // late = after the alert went out: her PIN makes the server send an all-clear SMS.
  async function finish(mode, late = false) {
    if (!decoy) await endTrip(cryptoKey, trip, { duress: mode === 'duress' });
    setTrip(null);
    flash(late ? s.allClearSent : s.tripEnded); // the emergency PIN shows exactly the same message
  }

  if (trip) {
    return (
      <ActiveTrip
        s={s}
        trip={trip}
        onExtend={async (duress) => {
          if (duress && !decoy) await tripDuressAlert(trip); // looks like +30; the alert goes out now
          setTrip(decoy ? { ...trip, deadlineAt: new Date(new Date(trip.deadlineAt).getTime() + 30 * 60_000).toISOString() } : await extendTrip(cryptoKey, trip, 30));
        }}
        onSync={async () => {
          if (decoy) return;
          try {
            const now = await syncTrip(cryptoKey, trip);
            setTrip(now ? { ...now } : null);
          } catch (e) {
            if (e?.code !== 'sms_limit') throw e;
            setTrip(null);
            flash(s.smsLimit);
          }
        }}
        onFinish={finish}
      />
    );
  }
  return (
    <TripForm
      s={s} contacts={contacts} onContacts={updateContacts} onStart={start} flash={flash}
      me={me} onMe={async (m) => { setMe(m); if (cryptoKey) await saveMe(cryptoKey, m); }}
    />
  );
}

// Custom time: up to 3 days in hours, or up to 14 days (a long trip, a stay somewhere).
const CUSTOM_MAX = { minutes: 59, hours: 72, days: 14 };
// Minutes only for testing: while developing (npm run dev) and on the demo site for judges (VITE_DEMO=1
// in netlify.toml). A real release builds without VITE_DEMO, so she can't set a 1-minute check-in by mistake.
const TEST_MINUTES = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1';
// Demo site and dev: a 5-minute button so judges can see the SMS arrive quickly.
const DURATIONS = TEST_MINUTES ? [5, ...BASE_DURATIONS] : BASE_DURATIONS;
const UNITS = TEST_MINUTES ? ['minutes', 'hours', 'days'] : ['hours', 'days'];
const UNIT_MIN = { minutes: 1, hours: 60, days: 24 * 60 };

function TripForm({ s, contacts, onContacts, onStart, flash, me, onMe }) {
  const [mode, setMode] = useState('car');
  const [f, setF] = useState({ plate: '', colour: '', vehicleType: 'vtTaxi', place: '', person: '', note: '' });
  const [chosen, setChosen] = useState(() => contacts.map((c) => c.phone)); // contact phones
  const [minutes, setMinutes] = useState(60); // or 'custom'
  const [customN, setCustomN] = useState('');
  const [customUnit, setCustomUnit] = useState('hours');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false); // one trip per tap: GPS + server can take ~15 s on 2G
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  // Contacts load after the form opens: select them all by default.
  useEffect(() => { setChosen(contacts.map((c) => c.phone)); }, [contacts]);

  // Adds the typed contact. Returns it, or null (with a clear message) if it is not complete.
  function addContact() {
    const c = { name: newName.trim(), phone: cleanPhone(newPhone) };
    if (!c.name || !PHONE_RE.test(c.phone)) {
      setError(!c.name ? s.needName : s.checkPhone);
      return null;
    }
    if (!contacts.some((x) => x.phone === c.phone)) onContacts([...contacts, c]);
    setChosen((x) => (x.includes(c.phone) ? x : [...x, c.phone]));
    setNewName('');
    setNewPhone('');
    setError('');
    flash(s.contactAdded);
    return c;
  }

  async function submit(e) {
    e.preventDefault();
    const hasDetails = mode === 'car' ? f.plate.trim() : f.place.trim();
    if (!hasDetails) return setError(s.needDetails);
    let selected = contacts.filter((c) => chosen.includes(c.phone));
    // She typed a name and number but did not tap "Add contact": add it for her.
    if (newName.trim() || newPhone.trim()) {
      const added = addContact();
      if (!added) return undefined;
      if (!selected.some((c) => c.phone === added.phone)) selected = [...selected, added];
    }
    if (selected.length === 0) return setError(s.needContact);
    const myPhone = cleanPhone(me.myPhone || '');
    if (myPhone && !PHONE_RE.test(myPhone)) return setError(s.checkPhone);
    const mine = { myName: (me.myName || '').trim(), myPhone };
    let mins = minutes;
    if (minutes === 'custom') {
      const n = Number(customN);
      if (!Number.isInteger(n) || n < 1 || n > CUSTOM_MAX[customUnit]) return setError(s.needCustom);
      mins = n * UNIT_MIN[customUnit];
    }
    setError('');
    const details = mode === 'car'
      ? { mode, plate: f.plate.trim(), colour: f.colour.trim(), vehicleType: f.vehicleType, note: f.note.trim() }
      : { mode, place: f.place.trim(), person: f.person.trim(), note: f.note.trim() };
    if (starting) return undefined;
    setStarting(true);
    try {
      await onMe(mine); // remember for next time
      await onStart({ ...details, ...mine, contacts: selected, minutes: mins });
    } catch (e) {
      if (e?.code !== 'sms_limit') throw e;
      setError(s.smsLimit);
    } finally {
      setStarting(false);
    }
    return undefined;
  }

  // Enter in the name or phone box adds the contact (it must not send the whole form).
  const enterAdds = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addContact(); }
  };

  return (
    <>
      {/* How it works, in three steps: the alert goes out by SMS from Mela's server. */}
      <section className="ci-hero">
        <div className="ci-hero-head">
          <span className="ci-hero-ico"><Icon name="shield" size={28} /></span>
          <h2>{s.ciHowTitle}</h2>
        </div>
        <ol className="ci-steps">
          <li><span>1</span>{s.ciStep1}</li>
          <li><span>2</span>{s.ciStep2}</li>
          <li><span>3</span>{s.ciStep3}</li>
        </ol>
      </section>

      <form className="form cols" onSubmit={submit}>
        <div className="form-col">
          <fieldset className="card">
            <legend className="ci-legend"><Icon name="pin" size={20} /> {s.ciWhere}</legend>
            <div className="segmented" role="group">
              {[['car', s.tripCar], ['place', s.tripPlace]].map(([m, label]) => (
                <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{label}</button>
              ))}
            </div>
            {mode === 'car' ? (
              <>
                <label htmlFor="plate">{s.plate}<input id="plate" autoComplete="off" autoCapitalize="characters" value={f.plate} onChange={set('plate')} /></label>
                <div className="two">
                  <label htmlFor="colour">{s.colour}<input id="colour" autoComplete="off" value={f.colour} onChange={set('colour')} /></label>
                  <label htmlFor="vtype">
                    {s.vehicleType}
                    <select id="vtype" value={f.vehicleType} onChange={set('vehicleType')}>
                      {['vtTaxi', 'vtRide', 'vtBajaj', 'vtBus', 'vtOther'].map((v) => <option key={v} value={v}>{s[v]}</option>)}
                    </select>
                  </label>
                </div>
              </>
            ) : (
              <>
                <label htmlFor="place">{s.place}<input id="place" autoComplete="off" value={f.place} onChange={set('place')} /></label>
                <label htmlFor="person">{s.person}<input id="person" autoComplete="off" value={f.person} onChange={set('person')} /></label>
              </>
            )}
            <label htmlFor="tnote">{s.tripNote}<input id="tnote" autoComplete="off" value={f.note} onChange={set('note')} /></label>
          </fieldset>
        </div>

        <div className="form-col">
          <fieldset className="card">
            <legend className="ci-legend"><Icon name="user" size={20} /> {s.ciWho}</legend>
            {contacts.length === 0 && <p className="hint">{s.noContacts}</p>}
            {contacts.length > 0 && (
              <ul className="people">
                {contacts.map((c) => {
                  const on = chosen.includes(c.phone);
                  return (
                    <li key={c.phone}>
                      <button
                        type="button"
                        className={on ? 'person on' : 'person'}
                        aria-pressed={on}
                        onClick={() => setChosen((x) => (on ? x.filter((p) => p !== c.phone) : [...x, c.phone]))}
                      >
                        <span className="avatar" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
                        <span className="row-text"><strong>{c.name}</strong><span>{c.phone}</span></span>
                        <span className="tick" aria-hidden="true">{on && <Icon name="check" size={18} />}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${s.remove}: ${c.name}`}
                        onClick={() => { onContacts(contacts.filter((x) => x.phone !== c.phone)); setChosen((x) => x.filter((p) => p !== c.phone)); }}
                      >
                        <Icon name="trash" size={18} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {contacts.length < 5 && (
              <div className="add-person">
                <div className="two">
                  <label htmlFor="cname">{s.name}<input id="cname" autoComplete="off" enterKeyHint="next" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={enterAdds} /></label>
                  <label htmlFor="cphone">{s.contactPhone}<input id="cphone" type="tel" inputMode="tel" autoComplete="off" enterKeyHint="done" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} onKeyDown={enterAdds} /></label>
                </div>
                <button type="button" className="with-icon" disabled={!newName.trim() || !newPhone.trim()} onClick={addContact}>
                  <Icon name="plus" size={18} /> {s.addContact}
                </button>
              </div>
            )}
          </fieldset>

          {/* Optional: so her contacts know the SMS is about her. Empty = the SMS stays unnamed. */}
          <fieldset className="card">
            <legend className="ci-legend"><Icon name="user" size={20} /> {s.ciMe}</legend>
            <p className="hint">{s.myHint}</p>
            <div className="two">
              <label htmlFor="myname">{s.myName}<input id="myname" autoComplete="off" maxLength={40} value={me.myName} onChange={(e) => onMe({ ...me, myName: e.target.value })} /></label>
              <label htmlFor="myphone">{s.myPhone}<input id="myphone" type="tel" inputMode="tel" autoComplete="off" maxLength={20} value={me.myPhone} onChange={(e) => onMe({ ...me, myPhone: e.target.value })} /></label>
            </div>
          </fieldset>

          <fieldset className="card">
            <legend className="ci-legend"><Icon name="clock" size={20} /> {s.ciWhen}</legend>
            <div className="durations" role="group" aria-label={s.ciWhen}>
              {DURATIONS.map((m) => (
                <button key={m} type="button" aria-pressed={minutes === m} className={minutes === m ? 'dur on' : 'dur'} onClick={() => setMinutes(m)}>
                  {{ 5: s.m5, 30: s.m30, 60: s.h1, 120: s.h2, 180: s.h3 }[m]}
                </button>
              ))}
              <button type="button" aria-pressed={minutes === 'custom'} className={minutes === 'custom' ? 'dur on' : 'dur'} onClick={() => setMinutes('custom')}>
                {s.customDur}
              </button>
            </div>
            {minutes === 'custom' && (
              <div className="custom-time">
                <input
                  aria-label={s.customDur}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={CUSTOM_MAX[customUnit]}
                  value={customN}
                  onChange={(e) => setCustomN(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                />
                <div className="segmented" role="group">
                  {UNITS.map((u) => [u, s[`${u}Unit`]]).map(([u, label]) => (
                    <button key={u} type="button" aria-pressed={customUnit === u} className={customUnit === u ? 'on' : ''} onClick={() => setCustomUnit(u)}>{label}</button>
                  ))}
                </div>
              </div>
            )}
          </fieldset>

          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="primary wide-btn with-icon" disabled={starting}><Icon name="shield" size={20} /> {starting ? s.starting : s.startTrip}</button>
        </div>
      </form>
    </>
  );
}

function ActiveTrip({ s, trip, onExtend, onSync, onFinish }) {
  const [now, setNow] = useState(Date.now());
  const [askPin, setAskPin] = useState(null); // null | 'end' | 'extend': both need her PIN

  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    pingLocation(trip); // at once too: Mela often locks before the first 2 minutes are up
    const ping = setInterval(() => pingLocation(trip), PING_MS);
    return () => { clearInterval(tick); clearInterval(ping); };
  }, [trip]);

  // Not registered with the server yet (offline)? Keep retrying.
  useEffect(() => {
    if (trip.serverOk) return undefined;
    const retry = setInterval(onSync, RETRY_MS);
    window.addEventListener('online', onSync);
    return () => { clearInterval(retry); window.removeEventListener('online', onSync); };
  }, [trip.serverOk, onSync]);

  const end = new Date(trip.deadlineAt).getTime();
  const total = Math.max(1, end - new Date(trip.startedAt ?? Date.now()).getTime());
  const left = end - now;
  const overdue = left <= 0;
  // Time ran out and the server had the trip: the alert went out. Then the only action is "I'm safe now".
  const alerted = overdue && trip.serverOk;
  const endTime = new Date(trip.deadlineAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const hh = Math.floor(Math.max(left, 0) / 3_600_000);
  const mm = String(Math.floor((Math.max(left, 0) % 3_600_000) / 60_000)).padStart(2, '0');
  const ss = String(Math.floor((Math.max(left, 0) % 60_000) / 1000)).padStart(2, '0');
  const share = Math.max(0, Math.min(100, (left / total) * 100));

  async function confirmPin(e) {
    e.preventDefault();
    const res = await checkPin(pin);
    setPin('');
    const extend = askPin === 'extend';
    if (res.mode === 'vault' || res.mode === 'duress') {
      setAskPin(null);
      setError('');
      // Emergency PIN looks exactly the same on screen; the server alerts at once.
      return extend ? onExtend(res.mode === 'duress') : onFinish(res.mode === 'duress' ? 'duress' : 'normal', alerted);
    }
    setError(s.wrongPin);
    return undefined;
  }

  return (
    <section className={overdue ? 'card trip narrow overdue' : 'card trip narrow'} aria-live="polite">
      <p className="trip-title">{s.tripActive}</p>
      <div className={overdue ? 'timer-ring late' : 'timer-ring'} style={{ '--p': share }}>
        <div>
          <p className="countdown" aria-label={s.timeLeft}>
            {overdue ? '00:00' : hh >= 24 ? `${Math.floor(hh / 24)} d ${String(hh % 24).padStart(2, '0')}:${mm}` : `${hh ? `${hh}:` : ''}${mm}:${ss}`}
          </p>
          <p className="hint">{s.timeLeft}</p>
        </div>
      </div>
      {/* Only say "being alerted" when the server really has the trip. */}
      {overdue && <p className="error">{alerted ? s.alertSentAt.replace('{time}', endTime) : s.overdueNotSent}</p>}
      <p className={trip.serverOk ? 'status ok' : 'status error'}>
        <Icon name={trip.serverOk ? 'shield' : 'wait'} size={18} />
        {/* Online but no answer = Mela's server is not reachable (not "no internet"). */}
        {trip.serverOk ? s.protectedOk : navigator.onLine ? s.serverUnreachable : s.notProtected}
      </p>

      <div className="sms-box">
        <p className="sms-to-label">{s.smsGoesTo}</p>
        <div className="sms-to">
          {trip.contacts?.map((c) => (
            <span key={c.phone} className="sms-chip"><span className="mini-avatar" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>{c.name}</span>
          ))}
          <span className="sms-chip police"><Icon name="police" size={16} /> {s.policeShort} {POLICE}</span>
        </div>
        <p className="sms-to-label">{s.smsPreviewTitle}</p>
        <p className="sms-bubble">{smsText(s, trip)}</p>
      </div>

      {askPin ? (
        <form className="form" onSubmit={confirmPin}>
          <label htmlFor="endpin">
            {askPin === 'extend' ? s.enterPinToExtend : s.enterPinToEnd}
            <input id="endpin" className="pin-input" type="text" autoCorrect="off" autoCapitalize="off" spellCheck={false} inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoFocus />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button type="button" onClick={() => { setAskPin(null); setError(''); }}>{s.cancel}</button>
            <button type="submit" className="primary">{askPin === 'extend' ? s.addTime : alerted ? s.imSafeTell : s.imSafe}</button>
          </div>
        </form>
      ) : (
        <div className="row">
          {/* +30 needs the PIN too: otherwise anyone holding her phone could keep pushing the alert back. */}
          {!alerted && <button type="button" onClick={() => setAskPin('extend')}>{s.addTime}</button>}
          <button type="button" className="primary" onClick={() => setAskPin('end')}>{alerted ? s.imSafeTell : s.imSafe}</button>
        </div>
      )}
    </section>
  );
}

// The SMS Mela's server sends if she does not check in in time (shown to her as a preview).
// It never names her: her contacts know who she is, and anyone else reading it learns little.
function smsText(s, trip) {
  // Same text as the server sends (backend/app/checkin.py). Contacts may never have heard of Mela,
  // so it says who (if she gave a name), asks them to check on her first, and the police only if they worry.
  const time = new Date(trip.deadlineAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Addis_Ababa' });
  const details = trip.mode === 'car'
    ? s.detailsCar.replace('{type}', s[trip.vehicleType] || s.vtOther).replace('{plate}', (trip.plate || '').trim()).replace('{colour}', trip.colour ? `${s.listSep}${trip.colour}` : '')
    : s.detailsPlace.replace('{place}', trip.place || '').replace('{person}', trip.person ? s.withPerson.replace('{person}', trip.person) : '');
  const where = trip.location ? `osm.org/?mlat=${trip.location.lat.toFixed(5)}&mlon=${trip.location.lng.toFixed(5)}` : s.whereUnknown;
  const name = (trip.myName || '').trim().slice(0, 40);
  const phone = (trip.myPhone || '').trim().slice(0, 20);
  const anon = name ? '' : 'Anon';
  return [
    s[`smsHead${anon}`].replace('{name}', name).replace('{time}', time),
    s[`smsWas${anon}`].replace('{details}', details),
    s.smsWhere.replace('{where}', where),
    s[`smsCall${anon}`].replace('{phone}', phone ? s.smsPhoneOn.replace('{phone}', phone) : ''),
    s[`smsPoliceIf${anon}`].replace('{police}', POLICE),
    name ? s.smsTail.replace('{name}', name) : '',
  ].filter(Boolean).join(' ');
}
