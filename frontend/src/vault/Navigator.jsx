import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { cumulative, pointAt, progress } from '../route/navigate.js';
import Icon from '../ui/Icon.jsx';
import { dialogFocus } from '../ui/dialogFocus.js';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const DEMO_TICKS = 240; // demo walk: whole route in 240 × 250 ms = 1 minute

const TURN_TEXT = {
  left: 'turnLeft', right: 'turnRight',
  'slight-left': 'turnSlightLeft', 'slight-right': 'turnSlightRight',
  'sharp-left': 'turnSharpLeft', 'sharp-right': 'turnSharpRight',
};
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
const distance = (m) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);

function TurnIcon({ turn, size = 34 }) {
  if (!turn) return <Icon name="pin" size={size} />;
  const kind = turn.startsWith('slight') ? 'slight' : turn.startsWith('sharp') ? 'sharp' : 'turn';
  return <Icon name={kind} size={size} className={turn.endsWith('left') ? 'mirror' : ''} />;
}

// Full-screen walking navigation along the chosen route, inside Mela (no Google history).
// Follows her GPS; away from the demo area, "Demo walk" moves the dot along the route.
export default function Navigator({ s, route, to, onEnd }) {
  const cum = useMemo(() => cumulative(route.path), [route]);
  const [pos, setPos] = useState(null);
  const [demo, setDemo] = useState(false);
  const [gpsGaveUp, setGpsGaveUp] = useState(false);

  // Real position.
  useEffect(() => {
    if (demo) return undefined;
    if (!navigator.geolocation) { setGpsGaveUp(true); return undefined; }
    const id = navigator.geolocation.watchPosition(
      (p) => setPos([p.coords.longitude, p.coords.latitude]),
      () => setGpsGaveUp(true),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    const t = setTimeout(() => setGpsGaveUp(true), 8000);
    return () => { navigator.geolocation.clearWatch(id); clearTimeout(t); };
  }, [demo]);

  // Demo walk: move along the route by itself (for the pitch).
  useEffect(() => {
    if (!demo) return undefined;
    const total = cum.at(-1);
    let along = 0;
    setPos(route.path[0]);
    const t = setInterval(() => {
      along = Math.min(total, along + total / DEMO_TICKS);
      setPos(pointAt(route.path, along, cum));
      if (along >= total) clearInterval(t);
    }, 250);
    return () => clearInterval(t);
  }, [demo, route, cum]);

  // Keep the screen on while she walks (where the browser allows it).
  useEffect(() => {
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  const p = pos ? progress(route, pos, cum) : null;
  const lost = !demo && (p ? p.offRoute : gpsGaveUp);

  return (
    <div className="nav" role="dialog" ref={dialogFocus} aria-modal="true" aria-label={s.navigate}>
      <NavMap route={route} pos={lost ? null : pos} along={p?.along ?? 0} cum={cum} />

      <section className="nav-top glass" aria-live="polite">
        {p?.arrived ? (
          <div className="nav-step">
            <span className="nav-turn done"><Icon name="check" size={34} /></span>
            <p className="nav-text"><strong>{fill(s.arrivedTitle, { place: to })}</strong></p>
          </div>
        ) : (
          <div className="nav-step">
            <span className="nav-turn"><TurnIcon turn={p?.next?.turn} /></span>
            <p className="nav-text">
              <strong>{p ? distance(p.toNext) : '…'}</strong>
              <span>
                {p?.next
                  ? (p.next.name ? fill(s.onto, { turn: s[TURN_TEXT[p.next.turn]], name: p.next.name }) : s[TURN_TEXT[p.next.turn]])
                  : fill(s.arriveAt, { place: to })}
              </span>
            </p>
          </div>
        )}
      </section>

      <section className="nav-bottom glass">
        {!p && !lost && <p className="hint">{s.findingYou}</p>}
        {lost && (
          <div className="nav-lost">
            <p><strong>{s.navOffRoute}</strong></p>
            <p className="hint">{s.navDemoHint}</p>
          </div>
        )}
        {p && !p.arrived && (
          <p className="nav-left">{fill(s.navLeft, { min: p.minutesLeft, dist: distance(p.left) })}</p>
        )}
        <div className="row">
          {p?.arrived ? (
            <button type="button" className="primary" onClick={onEnd}>{s.done}</button>
          ) : (
            <>
              {!demo && <button type="button" className="with-icon" onClick={() => setDemo(true)}><Icon name="navigate" size={18} /> {s.demoWalk}</button>}
              <button type="button" className="danger" onClick={onEnd}>{s.navEnd}</button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

const dot = (cls, size) => L.divIcon({ className: `map-dot ${cls}`, iconSize: [size, size] });

function NavMap({ route, pos, along, cum }) {
  const box = useRef(null);
  const map = useRef(null);
  const layers = useRef(null);
  const me = useRef(null);
  const ll = (p) => [p[1], p[0]];

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: false, attributionControl: true });
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, referrerPolicy: 'strict-origin' }).addTo(m);
    m.fitBounds(L.latLngBounds(route.path.map(ll)), { padding: [40, 40] });
    layers.current = L.layerGroup().addTo(m);
    L.marker(ll(route.path.at(-1)), { icon: dot('end', 22), interactive: false }).addTo(m);
    map.current = m;
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current);
    return () => { resize.disconnect(); m.remove(); };
  }, [route]);

  // Walked part grey, the rest orange; her dot on top; the map follows her.
  useEffect(() => {
    const g = layers.current;
    g.clearLayers();
    const i = cum.findIndex((d) => d > along);
    const cut = i === -1 ? route.path.length : i;
    const here = pointAt(route.path, along, cum);
    const done = [...route.path.slice(0, cut), here].map(ll);
    const rest = [here, ...route.path.slice(cut)].map(ll);
    L.polyline(done, { color: '#c9c5bf', weight: 7, interactive: false }).addTo(g);
    L.polyline(rest, { color: '#ffffff', weight: 12, interactive: false }).addTo(g);
    L.polyline(rest, { color: '#f29d38', weight: 7, interactive: false }).addTo(g);
    if (pos) { // only when she is on the route; otherwise the map keeps showing the route
      if (!me.current) me.current = L.marker(ll(pos), { icon: dot('me', 24), interactive: false, zIndexOffset: 1000 });
      me.current.setLatLng(ll(pos)).addTo(g);
      map.current.setView(ll(pos), Math.max(map.current.getZoom(), 17), { animate: true });
    }
  }, [route, pos, along, cum]);

  return <div ref={box} className="nav-map" />;
}
