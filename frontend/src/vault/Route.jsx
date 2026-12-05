import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import area from '../route/demoArea.js';
import { scoreRoutes, reasonsFor, distanceToPath, isOpenAt } from '../route/score.js';
import { searchPlaces, walkingRoutes } from '../route/routing.js';
import { getLocation } from '../lib/location.js';
import Icon from '../ui/Icon.jsx';
import Navigator from './Navigator.jsx';

// OpenStreetMap's free map (no key needed). Colours are softened in CSS to match the white app.
// TODO(deploy step): use our own tile server (or a paid provider) before real use: the public OSM
// server is for light use only, and our own server means no outside company sees which area she views.
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const LEAVE_HOUR = { now: null, day: 14, night: 21 };

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const level = (score) => (score >= 70 ? 'high' : score >= 45 ? 'mid' : 'low');

// Navigate tab: she says where she is (her location, or a place) and where she is going
// (a place she types, or a spot she taps on the map), compares walking routes and taps Navigate
// for turn-by-turn directions inside Mela. Works anywhere OpenStreetMap has streets.
// The demo area (Arat Kilo → Piassa) also has safety scores; other places show walking time only,
// because we have no safety data there yet.
const ADDIS = [38.7578, 9.0300]; // map centre when her location is not known

export default function Route({ s, lang, onKeepAwake }) {
  const [mode, setMode] = useState('start'); // start (just the map) | plan (her routes) | demo (Arat Kilo → Piassa)
  const [plan, setPlan] = useState(null); // { from, to, routes } she asked for
  const [pin, setPin] = useState(null); // a spot she tapped on the map: { name, detail, at }
  const [here, setHere] = useState(null); // her position, only to centre the map (never sent anywhere)
  const [leave, setLeave] = useState('now');
  const [nav, setNav] = useState(null); // id of the route she is navigating
  const [chosen, setChosen] = useState(null);
  const demo = mode === 'demo';
  const hour = LEAVE_HOUR[leave] ?? new Date().getHours();
  const routes = useMemo(() => (demo ? scoreRoutes(area, hour) : mode === 'plan' ? plan.routes : []), [demo, mode, hour, plan]);
  const selected = routes.find((r) => r.id === chosen) ?? routes[0];
  const mapArea = useMemo(() => (demo ? area : { routes, features: [] }), [demo, routes]);

  useEffect(() => {
    let live = true;
    getLocation(5000).then((l) => live && l && setHere([l.lng, l.lat])).catch(() => {});
    return () => { live = false; };
  }, []);

  // Place names: Amharic script for Amharic and Tigrinya, Latin for English and Afaan Oromoo.
  const name = (p) => p.name[lang] ?? (lang === 'ti' ? p.name.am : p.name.en);
  const from = demo ? name(area.from) : plan?.from.name ?? '';
  const to = demo ? name(area.to) : plan?.to.name ?? '';

  function pickOnMap(at) {
    setPin({ name: s.pinnedPlace, detail: `${at[1].toFixed(4)}, ${at[0].toFixed(4)}`, at });
  }

  // While navigating she may not touch the screen for minutes: pause the 60 s idle lock.
  // (The 3-minute PIN check, screen-off, Back, shake and ✕ still lock as usual.)
  useEffect(() => {
    onKeepAwake?.(Boolean(nav));
    return () => onKeepAwake?.(false);
  }, [nav, onKeepAwake]);

  if (nav) {
    return <Navigator s={s} route={routes.find((r) => r.id === nav)} to={to} onEnd={() => setNav(null)} />;
  }

  return (
    <div className="route-layout">
      <div className="route-side">
        <PlanForm
          s={s}
          lang={lang}
          demo={demo}
          pin={pin}
          onPlanned={(p) => { setPlan(p); setMode('plan'); setChosen(null); }}
          onDemo={() => { setMode('demo'); setChosen(null); }}
        />

        {demo && <div className="journey" aria-label={`${from} → ${to}`}>
          <span className="journey-dot" aria-hidden="true" />
          <strong>{from}</strong>
          <span className="journey-line" aria-hidden="true" />
          <span className="journey-dot end" aria-hidden="true" />
          <strong>{to}</strong>
        </div>}

        {demo && (
          <div className="leave">
            <span className="leave-label">{s.leaving}</span>
            <div className="segmented three" role="group" aria-label={s.leaving}>
              {[['now', s.leaveNow], ['day', s.leaveDay], ['night', s.leaveNight]].map(([k, label]) => (
                <button key={k} type="button" aria-pressed={leave === k} className={leave === k ? 'on' : ''} onClick={() => { setLeave(k); setChosen(null); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="route-map">
        <RouteMap s={s} area={mapArea} routes={routes} selected={selected} hour={hour} onSelect={setChosen} from={from} to={to}
          here={here} pin={pin && (mode !== 'plan' || pin.at !== plan.to.at) ? pin : null} onPick={pickOnMap} />
        <p className="hint map-tip"><Icon name="pin" size={16} /> {s.tapMapHint}</p>
      </div>

      {routes.length > 0 && <div className="route-cards">
        {!demo && <p className="hint">{s.noSafetyData}</p>}
        <ul className="route-list">
          {routes.map((r, k) => {
            const on = r.id === selected.id;
            return (
              <li key={r.id}>
                <button type="button" className={on ? 'route-card on' : 'route-card'} aria-pressed={on} onClick={() => setChosen(r.id)}>
                  <span className="route-head">
                    {demo ? (
                      <span className={`ring ${level(r.score)}`} style={{ '--p': r.score }} aria-label={`${s.safety} ${r.score}/100`}>
                        <span>{r.score}</span>
                      </span>
                    ) : (
                      <span className="route-num" aria-hidden="true"><Icon name="route" size={22} /></span>
                    )}
                    <span className="row-text">
                      <strong>{r.via ? fill(s.via, { name: r.via }) : `${s.routeWord} ${k + 1}`}</strong>
                      <span>{fill(s.minWalk, { n: r.minutes })}, {(r.meters / 1000).toFixed(1)} km</span>
                    </span>
                    {demo && r.safest && <span className="badge">{s.safest}</span>}
                    {!demo && k === 0 && <span className="badge">{s.fastest}</span>}
                  </span>
                  {demo && on && (
                    <ul className="reasons">
                      {reasonsFor(r, hour).map((x) => (
                        <li key={x.key} className={x.good === true ? 'good' : x.good === false ? 'bad' : ''}>
                          <Icon name={x.icon} size={18} />
                          {fill(s[x.key], { n: x.n })}
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <button type="button" className="primary wide-btn with-icon" onClick={() => setNav(selected.id)}>
          <Icon name="navigate" size={20} /> {s.navigate}
        </button>
        <p className="hint demo-note">{demo ? s.demoArea : s.osmNote}</p>
      </div>}
    </div>
  );
}

// True when she (or the phone) has turned location off for Mela, so the message can say so.
async function locationBlocked() {
  try {
    return (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'denied';
  } catch {
    return false;
  }
}

// "Where are you going?": from her location (or a place she searches) to a place she searches.
function PlanForm({ s, lang, demo, pin, onPlanned, onDemo }) {
  const [useHere, setUseHere] = useState(true);
  const [fromQ, setFromQ] = useState('');
  const [toQ, setToQ] = useState('');
  const [fromPlace, setFromPlace] = useState(null);
  const [toPlace, setToPlace] = useState(null);
  const [results, setResults] = useState(null); // { field: 'from' | 'to', list }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // She tapped the map: that spot is where she is going.
  useEffect(() => {
    if (!pin) return;
    setToPlace(pin);
    setToQ(pin.name);
    setResults(null);
    setError('');
  }, [pin]);

  async function search(field) {
    const q = (field === 'to' ? toQ : fromQ).trim();
    if (!q) return;
    setBusy(field);
    setError('');
    try {
      const here = await getLocation(3000);
      const list = await searchPlaces(q, here ? [here.lng, here.lat] : null, lang);
      if (list.length === 0) setError(s.noResults);
      setResults({ field, list });
    } catch {
      setError(navigator.onLine === false ? s.routeOffline : s.searchFailed);
    }
    setBusy('');
  }

  function pick(place) {
    if (results.field === 'to') { setToPlace(place); setToQ(place.name); }
    else { setFromPlace(place); setFromQ(place.name); }
    setResults(null);
  }

  // She typed a name but did not pick from the list: use the best match, closest to her first.
  async function firstMatch(q, near) {
    if (!q.trim()) return null;
    const list = await searchPlaces(q.trim(), near, lang);
    return list[0] ?? null;
  }

  async function go(e) {
    e.preventDefault();
    if (!toPlace && !toQ.trim()) return setError(s.chooseDestination);
    setBusy('route');
    setError('');
    setResults(null);
    try {
      const here = await getLocation(useHere ? 8000 : 3000);
      const near = here ? [here.lng, here.lat] : null;
      if (useHere && !here) { setBusy(''); return setError((await locationBlocked()) ? s.locationOff : s.noLocationNow); }
      let start = useHere ? near : fromPlace?.at;
      let fromName = useHere ? s.myLocation : fromPlace?.name;
      if (!useHere && !start) {
        const f = await firstMatch(fromQ, near);
        if (!f) { setBusy(''); return setError(s.noResults); }
        setFromPlace(f); setFromQ(f.name);
        start = f.at; fromName = f.name;
      }
      let dest = toPlace;
      if (!dest) {
        dest = await firstMatch(toQ, near);
        if (!dest) { setBusy(''); return setError(s.noResults); }
        setToPlace(dest); setToQ(dest.name);
      }
      const routes = await walkingRoutes(start, dest.at);
      onPlanned({ from: { name: fromName, at: start }, to: dest, routes });
    } catch (err) {
      // The real reason: the map service found no path (too far, across water…), or it was not reachable.
      const noPath = [400, 404].includes(err?.status) || /NoRoute|NoSegment/i.test(err?.message || '');
      setError(noPath ? s.routeFailed : s.routeOffline);
    }
    setBusy('');
    return undefined;
  }

  const searchOnEnter = (field) => (e) => {
    if (e.key === 'Enter') { e.preventDefault(); search(field); }
  };

  return (
    <form className="plan glass" onSubmit={go}>
      <h2>{s.planTitle}</h2>

      <div className="plan-row">
        <span className="journey-dot" aria-hidden="true" />
        <div className="plan-field">
          <span className="plan-label">{s.fromLabel}</span>
          <div className="segmented" role="group" aria-label={s.fromLabel}>
            <button type="button" aria-pressed={useHere} className={useHere ? 'on' : ''} onClick={() => setUseHere(true)}>
              <Icon name="navigate" size={16} /> {s.myLocation}
            </button>
            <button type="button" aria-pressed={!useHere} className={!useHere ? 'on' : ''} onClick={() => setUseHere(false)}>{s.anotherPlace}</button>
          </div>
          {!useHere && (
            <div className="search-box">
              <input aria-label={s.fromLabel} placeholder={s.searchPlaceholder} value={fromQ} onChange={(e) => { setFromQ(e.target.value); setFromPlace(null); }} onKeyDown={searchOnEnter('from')} />
              <button type="button" className="round" aria-label={s.searchBtn} onClick={() => search('from')}><Icon name="search" size={20} /></button>
            </div>
          )}
        </div>
      </div>

      <div className="plan-row">
        <span className="journey-dot end" aria-hidden="true" />
        <div className="plan-field">
          <span className="plan-label">{s.toLabel}</span>
          <div className="search-box">
            <input aria-label={s.toLabel} placeholder={s.searchPlaceholder} value={toQ} onChange={(e) => { setToQ(e.target.value); setToPlace(null); }} onKeyDown={searchOnEnter('to')} />
            <button type="button" className="round" aria-label={s.searchBtn} onClick={() => search('to')}><Icon name="search" size={20} /></button>
          </div>
        </div>
      </div>

      {busy && busy !== 'route' && <p className="hint">{s.searching}</p>}
      {results && results.list.length > 0 && (
        <ul className="place-results">
          {results.list.map((p) => (
            <li key={`${p.at[0]},${p.at[1]}`}>
              <button type="button" onClick={() => pick(p)}>
                <Icon name="pin" size={18} />
                <span className="row-text"><strong>{p.name}</strong><span>{p.detail}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary with-icon wide-btn" disabled={busy === 'route'}>
        <Icon name="route" size={20} /> {busy === 'route' ? s.finding : s.findRoutes}
      </button>
      {!demo && <button type="button" className="link small-link" onClick={onDemo}>{s.showDemo}</button>}
    </form>
  );
}

// Small round markers drawn with HTML, so no image files are needed.
// The size must match the CSS so Leaflet centres each marker on its exact spot.
const DOT_SIZE = { light: 12, busy: 12, police: 22, incident: 22, start: 18, end: 22 };
const dot = (cls, html = '') => L.divIcon({ className: `map-dot ${cls}`, html, iconSize: [DOT_SIZE[cls], DOT_SIZE[cls]] });

function RouteMap({ s, area: shown, routes, selected, hour, onSelect, from, to, here, pin, onPick }) {
  const box = useRef(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const map = useRef(null);
  const layer = useRef(null);
  const [offline, setOffline] = useState(false);

  // Create the map once.
  useEffect(() => {
    const m = L.map(box.current, { scrollWheelZoom: false, zoomSnap: 0.25 });
    // OSM asks apps to say which site is using the map, so send just our address (not the full page).
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, referrerPolicy: 'strict-origin' })
      .on('tileerror', () => setOffline(true))
      .on('tileload', () => setOffline(false))
      .addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e) => pickRef.current?.([e.latlng.lng, e.latlng.lat])); // tap = "I am going here"
    map.current = m;
    // The map box can change size (PC layout, rotating the phone).
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current);
    return () => { resize.disconnect(); m.remove(); };
  }, []);

  // Show the whole journey whenever a new one is chosen; with no journey yet, her own area.
  useEffect(() => {
    if (shown.routes.length) {
      map.current.fitBounds(L.latLngBounds(shown.routes.flatMap((r) => r.path.map(([lng, lat]) => [lat, lng]))), { padding: [24, 24] });
    } else {
      const [lng, lat] = here ?? ADDIS;
      map.current.setView([lat, lng], here ? 15 : 13);
    }
  }, [shown, here]);

  // Redraw routes and the features along the chosen one.
  useEffect(() => {
    const g = layer.current;
    g.clearLayers();
    const ll = (p) => p.map(([lng, lat]) => [lat, lng]);

    if (pin) L.marker([pin.at[1], pin.at[0]], { icon: dot('end'), title: pin.name, interactive: false }).addTo(g);
    if (!selected) {
      if (here) L.marker([here[1], here[0]], { icon: dot('start'), title: s.myLocation, interactive: false }).addTo(g);
      return;
    }

    for (const r of routes.filter((x) => x.id !== selected.id)) {
      L.polyline(ll(r.path), { color: '#b6b2ab', weight: 5, opacity: 0.9 })
        .on('click', () => onSelect(r.id))
        .addTo(g);
    }
    L.polyline(ll(selected.path), { color: '#ffffff', weight: 11, opacity: 1, interactive: false }).addTo(g);
    L.polyline(ll(selected.path), { color: '#f29d38', weight: 6, opacity: 1, interactive: false }).addTo(g);

    for (const f of shown.features) {
      const d = distanceToPath(f.at, selected.path);
      if (d > (f.kind === 'police' ? 200 : 60)) continue;
      const at = [f.at[1], f.at[0]];
      if (f.kind === 'light') L.marker(at, { icon: dot('light'), title: s.legLight, interactive: false }).addTo(g);
      if (f.kind === 'busy' && isOpenAt(f.open, hour)) L.marker(at, { icon: dot('busy'), title: s.legBusy, interactive: false }).addTo(g);
      if (f.kind === 'police') L.marker(at, { icon: dot('police', 'P'), title: s.legPolice, interactive: false }).addTo(g);
      if (f.kind === 'incident') L.marker(at, { icon: dot('incident', '!'), title: s.legIncident, interactive: false }).addTo(g);
    }

    const ends = selected.path;
    L.marker([ends[0][1], ends[0][0]], { icon: dot('start'), title: from, interactive: false }).addTo(g);
    L.marker([ends.at(-1)[1], ends.at(-1)[0]], { icon: dot('end'), title: to, interactive: false }).addTo(g);
  }, [shown, routes, selected, hour, onSelect, s, from, to, here, pin]);

  return (
    <div className="map-wrap">
      <div ref={box} className="map" role="img" aria-label={s.routeTitle} />
      {shown.features.length > 0 && <ul className="legend">
        <li><span className="map-dot light" />{s.legLight}</li>
        <li><span className="map-dot busy" />{s.legBusy}</li>
        <li><span className="map-dot police">P</span>{s.legPolice}</li>
        <li><span className="map-dot incident">!</span>{s.legIncident}</li>
      </ul>}
      {offline && <p className="hint map-offline">{s.mapOffline}</p>}
    </div>
  );
}
