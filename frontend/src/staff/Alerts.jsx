import { useCallback, useEffect, useState } from 'react';
import { errorText } from './api.js';
import { SOURCE, ago, mapLink, place, when } from './format.js';

// Police only: SOS, emergency PIN, missed Check-in and 731 alerts.
// Pending → accept with a unit → close after a safety check (with a reason).
const FILTERS = [['pending', 'New'], ['dispatched', 'Accepted'], ['closed', 'Closed'], ['all', 'All']];
const REFRESH_MS = 20_000;

export default function Alerts({ api, me }) {
  const [filter, setFilter] = useState('pending');
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api(`/alerts?status=${filter}&limit=100`);
      setAlerts(res.alerts);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [api, filter]);

  useEffect(() => {
    setAlerts(null);
    load();
    const t = setInterval(load, REFRESH_MS); // new alerts appear without reloading the page
    return () => clearInterval(t);
  }, [load]);

  return (
    <section>
      <div className="st-head">
        <h1>Alerts</h1>
        <Filters value={filter} onChange={setFilter} options={FILTERS} />
      </div>
      {error && <p className="st-error" role="alert">{error}</p>}
      {alerts === null && !error && <p className="st-empty">Loading…</p>}
      {alerts?.length === 0 && <p className="st-empty">No alerts here.</p>}
      <div className="st-list">
        {alerts?.map((a) => <AlertCard key={a.id} a={a} api={api} me={me} onChanged={load} />)}
      </div>
    </section>
  );
}

function AlertCard({ a, api, me, onChanged }) {
  const [step, setStep] = useState(''); // '' | 'accept' | 'close' | 'history'
  const [unit, setUnit] = useState('');
  const [close, setClose] = useState({ safetyVerified: false, verificationMethod: 'responder', verificationReference: '', cancellationReason: '' });
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = String(a.assignedOfficerId) === String(me.id);

  async function send(path, body) {
    setBusy(true);
    setError('');
    try {
      await api(path, { method: 'POST', body });
      setStep('');
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function history() {
    if (step === 'history') return setStep('');
    setStep('history');
    try {
      setEvents((await api(`/alerts/${encodeURIComponent(a.id)}/history`)).events);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <article className={`st-card st-alert is-${a.dispatchState}`}>
      <div className="st-row">
        <span className={`st-source src-${a.source}`}>{SOURCE[a.source] || a.source}</span>
        <span className={`st-chip ${a.dispatchState}`}>{{ pending: 'New', dispatched: 'Accepted', closed: 'Closed' }[a.dispatchState] || a.dispatchState}</span>
      </div>
      <p className="st-time">{when(a.at || a.createdAt)} <span>· {ago(a.at || a.createdAt)}</span></p>
      <p className="st-place">
        {a.location ? <a href={mapLink(a.location)} target="_blank" rel="noreferrer">{place(a.location)} · Open map</a> : 'Location unknown'}
      </p>
      {a.appStatus === 'cancelled' && <p className="st-warn">She pressed cancel in the app. A safety check is still needed.</p>}
      {a.assignedUnitId && <p className="st-meta">Unit {a.assignedUnitId}{mine ? ' · you accepted this' : ''}</p>}

      {error && <p className="st-error" role="alert">{error}</p>}

      {step === 'accept' && (
        <form className="st-form" onSubmit={(e) => { e.preventDefault(); send(`/alerts/${encodeURIComponent(a.id)}/acknowledge`, { unitId: unit.trim() }); }}>
          <label>Unit sent<input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. Bole patrol 3" required /></label>
          <div className="st-actions">
            <button type="submit" className="st-primary" disabled={busy || !unit.trim()}>Accept and send unit</button>
            <button type="button" className="st-ghost" onClick={() => setStep('')}>Cancel</button>
          </div>
        </form>
      )}

      {step === 'close' && (
        <form className="st-form" onSubmit={(e) => { e.preventDefault(); send(`/alerts/${encodeURIComponent(a.id)}/close`, close); }}>
          <label className="st-check">
            <input type="checkbox" checked={close.safetyVerified} onChange={(e) => setClose({ ...close, safetyVerified: e.target.checked })} />
            I confirmed she is safe
          </label>
          <label>How
            <select value={close.verificationMethod} onChange={(e) => setClose({ ...close, verificationMethod: e.target.value })}>
              <option value="responder">An officer saw her</option>
              <option value="survivor_pin">She confirmed with her PIN</option>
            </select>
          </label>
          <label>Reference (optional)<input value={close.verificationReference} onChange={(e) => setClose({ ...close, verificationReference: e.target.value })} placeholder="e.g. report number" /></label>
          <label>Reason for closing<textarea rows={2} value={close.cancellationReason} onChange={(e) => setClose({ ...close, cancellationReason: e.target.value })} placeholder="What happened (at least 5 letters)" required minLength={5} /></label>
          <div className="st-actions">
            <button type="submit" className="st-primary" disabled={busy || !close.safetyVerified || close.cancellationReason.trim().length < 5}>Close alert</button>
            <button type="button" className="st-ghost" onClick={() => setStep('')}>Cancel</button>
          </div>
        </form>
      )}

      {step === 'history' && (
        <ul className="st-history">
          {events === null && <li>Loading…</li>}
          {events?.length === 0 && <li>Nothing done yet.</li>}
          {events?.map((ev) => (
            <li key={ev.eventId}>
              <strong>{ev.eventType === 'acknowledged' ? 'Accepted' : 'Closed'}</strong> · {when(ev.createdAt)}
              {ev.unitId && ` · unit ${ev.unitId}`}
              {ev.cancellationReason && <span> · {ev.cancellationReason}</span>}
            </li>
          ))}
        </ul>
      )}

      {!step && (
        <div className="st-actions">
          {a.dispatchState === 'pending' && <button type="button" className="st-primary" onClick={() => setStep('accept')}>Accept</button>}
          {a.dispatchState === 'dispatched' && mine && <button type="button" className="st-primary" onClick={() => setStep('close')}>Close after safety check</button>}
          <button type="button" className="st-ghost" onClick={history}>History</button>
        </div>
      )}
    </article>
  );
}

export function Filters({ value, onChange, options }) {
  return (
    <div className="st-filters" role="group" aria-label="Show">
      {options.map(([v, label]) => (
        <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{label}</button>
      ))}
    </div>
  );
}
