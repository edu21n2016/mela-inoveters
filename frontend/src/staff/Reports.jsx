import { useCallback, useEffect, useState } from 'react';
import { errorText } from './api.js';
import { Filters } from './Alerts.jsx';
import { METHOD, SAFE_TIME, TYPE, mapLink, place, size, when } from './format.js';

// EWLA and police: the reports a survivor chose to send to them. List on the left, the open
// report on the right (one column on a phone). New → Accept case → Close case.
const FILTERS = [['new', 'New'], ['accepted', 'Accepted'], ['closed', 'Closed'], ['all', 'All']];
const STATUS = { new: 'New', accepted: 'Accepted', closed: 'Closed' };

export default function Reports({ api, partner }) {
  const [filter, setFilter] = useState('new');
  const [reports, setReports] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setReports((await api(`/reports?status=${filter}&limit=100`)).reports);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [api, filter]);

  useEffect(() => { setReports(null); load(); }, [load]);

  return (
    <section>
      <div className="st-head">
        <h1>Reports{partner === 'ewla' ? ' for EWLA' : ' for police'}</h1>
        <Filters value={filter} onChange={(v) => { setFilter(v); setOpenId(null); }} options={FILTERS} />
      </div>
      {error && <p className="st-error" role="alert">{error}</p>}
      <div className={openId ? 'st-split has-open' : 'st-split'}>
        <div className="st-list">
          {reports === null && !error && <p className="st-empty">Loading…</p>}
          {reports?.length === 0 && <p className="st-empty">No reports here.</p>}
          {reports?.map((r) => (
            <button key={r.id} type="button" className={`st-card st-report-row${openId === r.id ? ' on' : ''}`} onClick={() => setOpenId(r.id)}>
              <span className="st-row">
                <strong className="st-code">{r.caseCode}</strong>
                <span className={`st-chip ${r.status}`}>{STATUS[r.status] || r.status}</span>
              </span>
              <span className="st-time">{when(r.createdAt)}{r.alertId ? ' · from an alert' : ''}</span>
            </button>
          ))}
        </div>
        {openId && <ReportDetail key={openId} id={openId} api={api} onBack={() => setOpenId(null)} onChanged={load} />}
      </div>
    </section>
  );
}

function ReportDetail({ id, api, onBack, onChanged }) {
  const [r, setR] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setR(await api(`/reports/${encodeURIComponent(id)}`));
    } catch (e) {
      setError(errorText(e));
    }
  }, [api, id]);
  useEffect(() => { load(); }, [load]);

  async function decide(status) {
    setBusy(true);
    setError('');
    try {
      await api(`/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status, note: note.trim() } });
      setNote('');
      await load();
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // Evidence needs the staff token, so it is fetched here and opened from memory.
  async function openFile(item) {
    setError('');
    const tab = window.open('', '_blank');
    try {
      const res = await api(`/files/${encodeURIComponent(item.id)}`, { raw: true });
      const url = URL.createObjectURL(await res.blob());
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      setError(errorText(e));
    }
  }

  if (!r) {
    return <article className="st-card st-detail">{error ? <p className="st-error">{error}</p> : <p className="st-empty">Loading…</p>}</article>;
  }
  const c = r.contact;

  return (
    <article className="st-card st-detail">
      <button type="button" className="st-ghost st-back" onClick={onBack}>← All reports</button>
      <div className="st-row">
        <h2 className="st-code">{r.caseCode}</h2>
        <span className={`st-chip ${r.status}`}>{STATUS[r.status] || r.status}</span>
      </div>
      <p className="st-time">Received {when(r.createdAt)} · sent to {r.receivers.map((x) => (x === 'ewla' ? 'EWLA' : 'Police')).join(' and ')}</p>

      <h3>What happened</h3>
      <p className="st-text">{r.description?.trim() || 'She did not write a description.'}</p>

      <h3>How to reach her</h3>
      {c && c.method !== 'app' ? (
        <dl className="st-dl">
          <dt>Way</dt><dd>{METHOD[c.method] || c.method}</dd>
          {c.phone && <><dt>Phone</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></>}
          {c.safeTime && <><dt>Safe time</dt><dd>{SAFE_TIME[c.safeTime] || c.safeTime}</dd></>}
          {c.visitDate && <><dt>Visit date</dt><dd>{c.visitDate}</dd></>}
          {c.codeWord && <><dt>Code word</dt><dd>{c.codeWord}</dd></>}
        </dl>
      ) : <p className="st-text">No contact details. Use the case code if she gets in touch.</p>}
      {c?.method === 'call' && <p className="st-warn">Only call at her safe time. Someone else may be near her phone.</p>}

      <h3>Evidence ({r.items.length})</h3>
      {r.items.length === 0 && <p className="st-text">No files attached.</p>}
      <ul className="st-items">
        {r.items.map((it) => (
          <li key={it.id}>
            <div>
              <strong>{TYPE[it.type] || it.type}</strong> · {when(it.capturedAt)}{it.size ? ` · ${size(it.size)}` : ''}
              {it.note && <p className="st-text">{it.note}</p>}
              <p className="st-meta">
                {it.location ? <a href={mapLink(it.location)} target="_blank" rel="noreferrer">{place(it.location)}</a> : 'No location'}
                {it.sha256 && <> · seal <code title={it.sha256}>{it.sha256.slice(0, 12)}…</code></>}
                {it.importedAt && ' · added from her gallery'}
              </p>
            </div>
            {it.type !== 'note' && (it.uploaded
              ? <button type="button" className="st-ghost" onClick={() => openFile(it)}>Open</button>
              : <span className="st-meta">Still uploading</span>)}
          </li>
        ))}
      </ul>

      {r.handlingHistory?.length > 0 && (
        <>
          <h3>History</h3>
          <ul className="st-history">
            {r.handlingHistory.map((h, i) => (
              <li key={i}><strong>{STATUS[h.status] || h.status}</strong> · {when(h.created_at)}{h.note && <span> · {h.note}</span>}</li>
            ))}
          </ul>
        </>
      )}

      {error && <p className="st-error" role="alert">{error}</p>}
      {r.status !== 'closed' ? (
        <div className="st-form">
          <label>Note (optional, saved in the history)<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="st-actions">
            {r.status === 'new' && <button type="button" className="st-primary" disabled={busy} onClick={() => decide('accepted')}>Accept case</button>}
            <button type="button" className={r.status === 'new' ? 'st-ghost' : 'st-primary'} disabled={busy} onClick={() => decide('closed')}>Close case</button>
          </div>
        </div>
      ) : <p className="st-meta">This case is closed.</p>}
    </article>
  );
}
