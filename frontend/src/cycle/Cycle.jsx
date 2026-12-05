import { useEffect, useState } from 'react';
import { t } from '../i18n/strings.js';
import { getMeta, setMeta } from '../lib/db.js';
import { cycleInfo, dayKind, seedStarts, toKey, PERIOD_DAYS } from './cycle.js';

// "My Cycle": what the EMERGENCY PIN opens. A simple, working period tracker, so a person who
// forced her to open the calculator sees an ordinary private app, not Mela.
// Rules: no Mela name, logo or tab here; nothing is sent; it never touches her real Mela data.
// It keeps its own small record (period dates, optional nickname) on the phone, under 'cycle'.
// The silent alert already went out when the emergency PIN was typed (App.jsx).

const LOCALE = { en: 'en-GB', am: 'am-ET', om: 'om-ET', ti: 'ti-ET' };
const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

export default function Cycle({ lang, onExit }) {
  const s = t(lang);
  const loc = LOCALE[lang] || 'en-GB';
  const today = toKey(new Date());
  const [data, setData] = useState(null); // { starts: ['YYYY-MM-DD', ...], name: '' }
  const [month, setMonth] = useState(() => today.slice(0, 7)); // 'YYYY-MM' shown in the calendar
  const [editName, setEditName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  useEffect(() => {
    getMeta('cycle').then((saved) => {
      // First time: a few past periods, so it looks like an app she has used for months.
      const d = saved?.starts?.length ? saved : { starts: seedStarts(today), name: saved?.name || '' };
      if (!saved?.starts?.length) setMeta('cycle', d);
      setData(d);
    });
  }, [today]);

  const save = (d) => { setData(d); setMeta('cycle', d); };
  if (!data) return <div className="cy" />;

  const info = cycleInfo(data.starts, today);
  const toggleStart = (key) => {
    if (key > today) return;
    const starts = data.starts.includes(key) ? data.starts.filter((x) => x !== key) : [...data.starts, key].sort();
    save({ ...data, starts });
  };

  let status;
  if (info.periodDay) status = fill(s.cyPeriodDay, { d: info.periodDay });
  else if (info.toNext > 0) status = fill(info.toNext === 1 ? s.cyNextIn1 : s.cyNextIn, { n: info.toNext });
  else if (info.toNext === 0) status = s.cyNextToday;
  else status = fill(s.cyLate, { n: -info.toNext });

  const tip = info.periodDay ? s.cyTipPeriod : info.fertileNow ? s.cyTipFertile : info.toNext <= 5 ? s.cyTipSoon : s.cyTipCalm;
  const ring = Math.min(info.day / info.length, 1);

  // Calendar: weeks start on Monday.
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => toKey(new Date(y, m - 1, i + 1)))];
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: 'narrow' }));
  const shift = (n) => setMonth(toKey(new Date(y, m - 1 + n, 1)).slice(0, 7));
  const loggedToday = data.starts.includes(today);
  const inPeriod = Boolean(info.periodDay);

  return (
    <div className="cy">
      <header className="cy-top">
        <span className="cy-brand"><Drop /> {s.cyTitle}</span>
        <button type="button" className="cy-lock" aria-label={s.cyLock} onClick={onExit}><LockIcon /></button>
      </header>

      <section className="cy-hello">
        {editName ? (
          <form className="cy-name" onSubmit={(e) => { e.preventDefault(); save({ ...data, name: nameDraft.trim().slice(0, 24) }); setEditName(false); }}>
            <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} placeholder={s.cyNameHint} aria-label={s.cyNameHint} autoFocus maxLength={24} />
            <button type="submit">{s.cySave}</button>
          </form>
        ) : (
          <button type="button" className="cy-welcome" onClick={() => { setNameDraft(data.name); setEditName(true); }}>
            {data.name ? fill(s.cyWelcomeName, { name: data.name }) : s.cyWelcome} <span aria-hidden="true">🌸</span>
          </button>
        )}
      </section>

      <section className="cy-card cy-today">
        <div className="cy-ring" style={{ '--p': ring }} aria-hidden="true">
          <span><strong>{info.day}</strong><small>{fill(s.cyOf, { n: info.length })}</small></span>
        </div>
        <div className="cy-today-text">
          <p className="cy-label">{fill(s.cyDay, { d: info.day })}</p>
          <p className="cy-status">{status}</p>
          <p className="cy-small">{new Date(`${info.next}T12:00`).toLocaleDateString(loc, { day: 'numeric', month: 'long' })} · {fill(s.cyAvg, { n: info.length })}</p>
        </div>
      </section>

      <button type="button" className="cy-log" disabled={loggedToday || inPeriod} onClick={() => toggleStart(today)}>
        {loggedToday || inPeriod ? s.cyLogged : s.cyLogToday}
      </button>

      <section className="cy-card">
        <div className="cy-month">
          <button type="button" aria-label={s.cyPrev} onClick={() => shift(-1)}>‹</button>
          <strong>{first.toLocaleDateString(loc, { month: 'long', year: 'numeric' })}</strong>
          <button type="button" aria-label={s.cyNext} onClick={() => shift(1)}>›</button>
        </div>
        <div className="cy-grid" role="grid">
          {weekdays.map((w, i) => <span key={`w${i}`} className="cy-wd">{w}</span>)}
          {cells.map((key, i) => (key ? (
            <button
              key={key}
              type="button"
              className={`cy-day ${dayKind(key, data.starts, info)}${key === today ? ' is-today' : ''}`}
              disabled={key > today}
              aria-pressed={data.starts.includes(key)}
              onClick={() => toggleStart(key)}
            >{Number(key.slice(8))}</button>
          ) : <span key={`e${i}`} />))}
        </div>
        <div className="cy-legend">
          <span><i className="cy-dot period" />{s.cyPeriod}</span>
          <span><i className="cy-dot expected" />{s.cyExpected}</span>
          <span><i className="cy-dot fertile" />{s.cyFertile}</span>
        </div>
        <p className="cy-small">{fill(s.cyTapHint, { n: PERIOD_DAYS })}</p>
      </section>

      <section className="cy-card cy-tip">
        <p className="cy-label">{s.cyTipTitle}</p>
        <p>{tip}</p>
      </section>
      <p className="cy-foot">{fill(s.cyNextDate, { date: new Date(`${info.next}T12:00`).toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long' }) })}</p>
    </div>
  );
}

function Drop() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3c3.2 4.2 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.8-6.8 6-11z" fill="#e0607e" />
      <path d="M9.6 14.2a2.6 2.6 0 0 0 2.4 2.6" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
