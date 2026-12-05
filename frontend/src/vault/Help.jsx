import { useEffect, useRef, useState } from 'react';
import { getLocation } from '../lib/location.js';
import { getContacts } from '../lib/trips.js';
import { POLICE, GBV_LINE, EWLA_PHONE, SHORT_CODE, SHORT_CODE_LIVE, pretty } from '../lib/numbers.js';
import { SAMPLE_PLACES, EWLA_PLACE, metres } from '../help/places.js';
import { nearbyPlaces } from '../help/nearby.js';
import Icon from '../ui/Icon.jsx';

// Where to get help: one list of real places, nearest first.
const FILTERS = [
  { id: 'all', label: 'filterAll' },
  { id: 'health', label: 'filterHealth' }, // the 72-hour card above already says where to go first
  { id: 'police', label: 'filterPolice', lead: 'needDangerLead' },
  { id: 'legal', label: 'filterLegal', lead: 'needLawLead' },
];
const GROUP = { health: 'health', hospital: 'health', midwife: 'health', police: 'police', legal: 'legal' };
const KIND = { health: 'kindHealthCentre', hospital: 'kindHospital', midwife: 'kindMidwife', police: 'kindPolice', legal: 'kindLegal' };
const ICON = { health: 'health', police: 'police', legal: 'scale' };
const GROUPS = [
  { id: 'health', title: 'groupHealth' },
  { id: 'police', title: 'groupPolice' },
  { id: 'legal', title: 'groupLegal' },
];
const ALL_EACH = 3;
const PAGE = 8;
const distance = (m) => (m < 975 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);

export default function Help({ s, lang, cryptoKey }) {
  const [contacts, setContacts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [status, setStatus] = useState('idle'); // idle | loading | ok | failed | noLocation
  const [places, setPlaces] = useState([]);
  const [shown, setShown] = useState(PAGE);
  const stop = useRef(null);
  const filtersRef = useRef(null);
  const listHead = useRef(null);
  const backTo = useRef(null); // the group she opened with "See all"

  useEffect(() => {
    if (cryptoKey) getContacts(cryptoKey).then(setContacts);
  }, [cryptoKey]);

  const name = (x) => (!x ? '' : typeof x === 'string' ? x : x[lang] ?? (lang === 'ti' ? x.am : x.en));

  // Her exact location stays on this phone (for the distances). Only a rough area is sent.
  const find = async () => {
    stop.current?.abort();
    const ctrl = new AbortController();
    stop.current = ctrl;
    setStatus('loading');
    setPlaces([]);
    const loc = await getLocation(8000);
    if (ctrl.signal.aborted) return;
    if (!loc) {
      setPlaces(SAMPLE_PLACES.map((p) => ({ ...p, away: null })));
      setStatus('noLocation');
      return;
    }
    const here = [loc.lng, loc.lat];
    try {
      const list = await nearbyPlaces(here, lang, { signal: ctrl.signal, onUpdate: (l) => !ctrl.signal.aborted && setPlaces(l) });
      setPlaces(list);
      setStatus('ok');
    } catch {
      if (ctrl.signal.aborted) return;
      setPlaces(SAMPLE_PLACES.map((p) => ({ ...p, away: metres(here, p.at) })).sort((a, b) => a.away - b.away));
      setStatus('failed');
    }
  };

  // Change the list without losing her place: "See all" moves to the top of the full list,
  // "Close" goes back to the group she came from.
  const show = (id, { focus = false, back = false } = {}) => {
    const from = filter;
    setFilter(id);
    setShown(PAGE);
    if (focus) backTo.current = id;
    requestAnimationFrame(() => {
      if (focus) {
        filtersRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        listHead.current?.focus({ preventScroll: true });
      } else if (back) {
        const g = document.getElementById(`near-${backTo.current || from}`);
        g?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        g?.querySelector('h3')?.focus({ preventScroll: true });
      }
    });
  };

  // Opening Help shows what is near her straight away, no extra tap. Only when location is
  // blocked do we wait: then the list explains it and the button lets her try again.
  useEffect(() => {
    const perm = navigator.permissions?.query({ name: 'geolocation' });
    if (!perm) find();
    else perm.then((p) => { if (p.state !== 'denied') find(); }).catch(() => find());
    return () => stop.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = [...places, EWLA_PLACE].filter((p) => filter === 'all' || GROUP[p.kind] === filter);
  const ready = status !== 'idle' && (status !== 'loading' || places.length > 0); // first places show while the rest load
  const rows = ready ? list : list.filter((p) => p.kind === 'legal'); // EWLA needs no location
  const lead = FILTERS.find((f) => f.id === filter)?.lead;
  const note = { failed: s.nearFailed, noLocation: s.nearNoLocation }[status];

  const where = (p) => [name(p.area), name(p.subcity)].filter(Boolean).filter((v, i, l) => l.indexOf(v) === i).join(', ');
  const row = (p) => (
    <li key={p.id} className="near-row">
      <span className={`near-ico ${GROUP[p.kind]}`}><Icon name={ICON[GROUP[p.kind]]} size={20} /></span>
      <div className="near-text">
        <strong className="near-name">{name(p.name)}</strong>
        <span className="near-kind">{s[KIND[p.kind]]}</span>
        {where(p) && <span className={p.kind === 'legal' ? 'near-where long' : 'near-where'}><Icon name="pin" size={14} /> {where(p)}</span>}
        {p.kind === 'legal' && <span className="near-kind">{s.ewlaBranches}</span>}
        {p.phone
          ? <span className="near-phone">{pretty(p.phone)}</span>
          : <span className="no-phone">{s.noPhone}</span>}
      </div>
      <div className="near-side">
        {p.away != null && <span className="km">{distance(p.away)}</span>}
        {p.phone && (
          <a className="near-call" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} aria-label={`${s.callBtn}: ${name(p.name)}, ${pretty(p.phone)}`}>
            <Icon name="phone" size={20} />
          </a>
        )}
      </div>
    </li>
  );

  return (
    <>
      {/* 731 first: for when she cannot speak. No one answers; it records and sends. */}
      {/* Not live yet (lib/numbers.js): shown as "Coming soon", not a link, so it is never dialled. */}
      {(() => {
        const inner = (
          <>
            <span className="silent-num"><Icon name="phone" size={22} /> {SHORT_CODE}</span>
            <span className="row-text">
              <strong>{s.cantSpeakTitle.replace('{code}', SHORT_CODE)}</strong>
              <span>{SHORT_CODE_LIVE ? s.sosCodeLine : <><span className="soon-chip">{s.comingSoon}</span> {s.sosCodeLine}</>}</span>
            </span>
          </>
        );
        return SHORT_CODE_LIVE
          ? <a className="silent-line" href={`tel:${SHORT_CODE}`}>{inner}</a>
          : <div className="silent-line soon">{inner}</div>;
      })()}

      <section className="help-sec call-sec">
        <h2>{s.callAndSpeak}</h2>
        <p className="hint call-sub">{s.callAndSpeakSub}</p>
        <div className="call-grid">
          <a className="call-tile" href={`tel:${GBV_LINE}`}>
            <span className="call-ico"><Icon name="phone" size={20} /></span>
            <span className="call-text"><span>{s.gbvFull}</span><strong>{GBV_LINE} <em>{s.tollFree}</em></strong></span>
          </a>
          <a className="call-tile" href={`tel:${EWLA_PHONE}`}>
            <span className="call-ico"><Icon name="scale" size={20} /></span>
            <span className="call-text"><span>{s.ewlaFull}</span><strong>{pretty(EWLA_PHONE)}</strong></span>
          </a>
          <a className="call-tile" href={`tel:${POLICE}`}>
            <span className="call-ico"><Icon name="police" size={20} /></span>
            <span className="call-text"><span>{s.policeFull}</span><strong>{POLICE}</strong></span>
          </a>
          {contacts.slice(0, 3).map((c) => (
            <a key={c.phone} className="call-tile" href={`tel:${c.phone}`}>
              <span className="call-ico avatar-ico" aria-hidden="true">{c.name.slice(0, 1).toUpperCase()}</span>
              <span className="call-text"><span>{c.name}</span><strong>{pretty(c.phone)}</strong></span>
            </a>
          ))}
        </div>
      </section>

      <section className="help-sec near" aria-labelledby="near-title">
        <h2 id="near-title">{s.whereToGo}</h2>

        {/* The 72-hour window comes first (FR-3.15), fully open: this is what she most needs to read. */}
        <div className="in72">
          <div className="in72-top">
            <span className="in72-badge"><strong>72</strong><span>{s.hoursShort}</span></span>
            <div>
              <h3>{s.needHurtTitle}</h3>
              <p className="in72-lead">{s.needHurtLead}</p>
            </div>
          </div>
          <ul className="in72-points">
            <li><Icon name="health" size={20} /><span>{s.in72Medicine}</span></li>
            <li><Icon name="shield" size={20} /><span>{s.in72Evidence}</span></li>
          </ul>
        </div>

        <div className="filters" role="group" aria-label={s.whereToGo} ref={filtersRef}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              className={filter === f.id ? 'filter on' : 'filter'}
              onClick={() => show(f.id)}
            >
              {s[f.label]}
            </button>
          ))}
        </div>
        {lead && <p className="hint near-lead">{s[lead].replace('{police}', POLICE)}</p>}

        {status === 'idle' && filter !== 'legal' && (
          <button type="button" className="primary with-icon near-find" onClick={find}>
            <Icon name="pin" size={20} /> {s.findNear}
          </button>
        )}
        {status === 'loading' && <p className="near-status" role="status"><span className="spin" aria-hidden="true" /> {s.findingNear}</p>}
        {note && (
          <div className="near-retry">
            <p className="near-status warn" role="status">{note}</p>
            <button type="button" className="with-icon" onClick={find}><Icon name="pin" size={18} /> {s.tryAgain}</button>
          </div>
        )}
        {status === 'ok' && places.length === 0 && filter !== 'legal' && <p className="near-status">{s.nearNone}</p>}

        {filter === 'all' ? (
          // All: health first, then police, then legal help, a few of each.
          GROUPS.map((g) => {
            const inGroup = rows.filter((p) => GROUP[p.kind] === g.id);
            if (!inGroup.length) return null;
            return (
              <div key={g.id} id={`near-${g.id}`} className="near-group">
                <div className="near-group-head">
                  <h3 tabIndex={-1}>{s[g.title]}</h3>
                  {inGroup.length > ALL_EACH && (
                    <button type="button" className="link-btn" onClick={() => show(g.id, { focus: true })}>
                      {s.seeAll.replace('{n}', inGroup.length)}
                    </button>
                  )}
                </div>
                <ul className="near-list">{inGroup.slice(0, ALL_EACH).map(row)}</ul>
              </div>
            );
          })
        ) : (
          rows.length > 0 && (
            <div className="near-group">
              {/* Opened from "See all": a clear way back to the short nearby view. */}
              <div className="near-group-head">
                <h3 ref={listHead} tabIndex={-1}>{s[GROUPS.find((g) => g.id === filter).title]} <span className="count-pill">{list.length}</span></h3>
                <button type="button" className="close-list" onClick={() => show('all', { back: true })}>
                  <Icon name="close" size={16} /> {s.close}
                </button>
              </div>
              <ul className="near-list">{rows.slice(0, shown).map(row)}</ul>
            </div>
          )
        )}
        {filter !== 'all' && ready && list.length > shown && (
          <button type="button" className="ghost near-more" onClick={() => setShown(shown + PAGE)}>{s.showMore}</button>
        )}
        {status === 'ok' && filter !== 'legal' && <p className="hint near-source">{s.nearSource}</p>}
      </section>
    </>
  );
}
