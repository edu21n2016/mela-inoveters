import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { dialogFocus } from '../ui/dialogFocus.js';
import { createReport, listReports, flushReports, withdrawReport, updateReportContact } from '../lib/reports.js';
import { TYPE_ICON, TYPE_LABEL, CAPTURE, formatDate, saveCapture } from './Records.jsx';
import { PhotoCapture, MediaCapture, NoteCapture } from './Capture.jsx';
import Icon from '../ui/Icon.jsx';
import PinSheet from '../ui/PinSheet.jsx';
import { EWLA_PHONE, pretty } from '../lib/numbers.js';

// Reports from her documents go to EWLA only (SOS and 731 go to the police AND EWLA).
const EMPTY = { receivers: ['ewla'], description: '', itemIds: [] };
const NO_CONTACT = { method: 'app', phone: '', safeTime: 'anytime', visitDate: '', codeWord: '' };
const METHODS = ['call', 'sms', 'visit'];
// Her local date (not UTC), so the earliest visit day is right after midnight in Addis Ababa.
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

// Report tab (FR-3): what EWLA is, the report itself, and her earlier reports.
export default function Report({ s, lang, cryptoKey, decoy, flash, items, setItems, useLocation, onCaptureBusy }) {
  const [reports, setReports] = useState([]);
  const receiverName = (r) => (r === 'ewla' ? s.ewla : s.policeStation);

  useEffect(() => {
    if (!cryptoKey) return undefined;
    const refresh = () => flushReports(cryptoKey).then(setReports);
    listReports(cryptoKey).then(setReports);
    refresh();
    window.addEventListener('online', refresh);
    return () => window.removeEventListener('online', refresh);
  }, [cryptoKey]);

  const [open, setOpen] = useState(false); // My reports opened (after the PIN)
  const [asking, setAsking] = useState(null); // { open } or { withdraw: id } waiting for the PIN

  return (
    <>
      <section className="ewla glass">
        <span className="arch"><Icon name="scale" size={28} /></span>
        <div>
          <h2>{s.ewlaTitle}</h2>
          <p>{s.ewlaText}</p>
          <p className="ewla-addr"><Icon name="pin" size={16} /> <span>{s.ewlaAddress}<br /><small>{s.ewlaBranches}</small></span></p>
          <a className="call-btn ewla-call" href={`tel:${EWLA_PHONE}`}><Icon name="phone" size={16} /> {pretty(EWLA_PHONE)}</a>
          <p className="hint">{s.reportIntro}</p>
        </div>
      </section>

      <ReportFlow s={s} lang={lang} cryptoKey={cryptoKey} decoy={decoy} flash={flash} items={items} setItems={setItems} useLocation={useLocation} onBusy={onCaptureBusy} onReports={setReports} />

      {/* My reports: a folder like "My files". Tap → PIN → the reports open below. */}
      {reports.length > 0 && (
        <button type="button" className={open ? 'files-card reports-card open' : 'files-card reports-card'} aria-expanded={open} onClick={() => (open ? setOpen(false) : setAsking({ open: true }))}>
          <span className="files-logo"><Icon name="send" size={30} /></span>
          <span className="files-text">
            <strong>{s.myReports}</strong>
            <span>{s.filesCardText}</span>
          </span>
          <span className="files-go" aria-hidden="true"><Icon name={open ? 'chevron' : 'lock'} size={20} className={open ? 'turn-down' : ''} /></span>
        </button>
      )}

      {open && (
        <section className="files-open report-list" aria-label={s.myReports}>
          {reports.map((r) => (
            <article key={r.id} className="report-item">
              <header className="report-item-head">
                <span className="arch small-arch"><Icon name={r.receivers.includes('police') ? 'police' : 'scale'} size={20} /></span>
                <span className="row-text">
                  <strong>{r.receivers.map(receiverName).join(', ')}</strong>
                  <span>{formatDate(r.createdAt, lang)}</span>
                </span>
                <button type="button" className="icon-btn danger-ico" aria-label={s.withdraw} onClick={() => setAsking({ withdraw: r.id })}>
                  <Icon name="trash" size={18} />
                </button>
              </header>
              {r.description && <p className="report-desc">{r.description}</p>}
              <div className="report-meta">
                {r.items?.length > 0 && <span className="meta-chip"><Icon name="records" size={15} /> {s.filesAttached.replace('{n}', r.items.length)}</span>}
                {r.status === 'sent'
                  ? <span className="meta-chip ok"><Icon name="check" size={15} /> {s.statusSent}{r.caseCode ? `, ${r.caseCode}` : ''}</span>
                  : <span className="meta-chip waiting"><Icon name="wait" size={15} /> {s.savedOnPhone}</span>}
              </div>
              {r.status !== 'sent' && <p className="hint report-note">{s.sendsWhenOnline}</p>}
            </article>
          ))}
        </section>
      )}

      {asking && (
        <PinSheet
          s={s}
          decoy={decoy}
          title={asking.withdraw ? s.withdrawPinTitle : s.filesLocked}
          text={asking.withdraw ? s.withdrawConfirm : s.filesLockedText}
          okLabel={asking.withdraw ? s.withdraw : s.openFiles}
          danger={Boolean(asking.withdraw)}
          onCancel={() => setAsking(null)}
          onOk={async () => {
            if (asking.withdraw) {
              await withdrawReport(cryptoKey, asking.withdraw);
              setReports(await listReports(cryptoKey));
              flash(s.withdrawn);
            } else setOpen(true);
            setAsking(null);
          }}
        />
      )}
    </>
  );
}

// The report itself, used in the Report tab AND in the glass card on Home. Kept short:
//   1. who gets it, what happened (optional), which files → Send
//   2. "Thank you" + OPTIONAL: a phone number and a safe time to call.
// The phone number is asked only after sending, because asking first can scare her away.
// compact = inside the Home card (one column). onDone = the card can close.
export function ReportFlow({ s, lang, cryptoKey, decoy, flash, items, setItems, useLocation, onBusy, compact = false, onDone, onReports }) {
  const [form, setForm] = useState(EMPTY);
  const [done, setDone] = useState(null); // { id, sent, to } after sending
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false); // one report per tap, even on slow 2G
  const [capture, setCapture] = useState(null); // 'photo' | 'audio' | 'video' | 'note': adding a new file

  // While the camera or microphone is on, the 3-minute PIN check waits.
  useEffect(() => { onBusy?.(Boolean(capture)); }, [capture, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);

  // A new file made from the report: saved to My files AND ticked in this report.
  async function captured(kind, payload) {
    setCapture(null);
    try {
      const item = await saveCapture({ kind, payload, cryptoKey, decoy, useLocation });
      setItems((xs) => [item, ...xs]);
      setForm((f) => ({ ...f, itemIds: [...f.itemIds, item.id] }));
      flash(s.saved);
    } catch {
      flash(s.saveFailed, 5000);
    }
  }

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const receiverName = (r) => (r === 'ewla' ? s.ewla : s.policeStation);

  async function submit(e) {
    e.preventDefault();
    if (sending) return undefined;
    setError('');
    let id = null;
    let sent = decoy && navigator.onLine; // decoy: looks exactly like a real send
    if (!decoy) {
      setSending(true);
      try {
        const attached = items.filter((it) => form.itemIds.includes(it.id));
        const created = await createReport(cryptoKey, { ...form, items: attached, contact: NO_CONTACT });
        id = created.id;
        const updated = await flushReports(cryptoKey);
        onReports?.(updated);
        sent = updated.find((r) => r.id === id)?.status === 'sent';
      } catch {
        setSending(false);
        if (!id) return setError(s.saveFailed); // not even saved: say so, keep what she wrote
      }
      setSending(false);
    }
    setDone({ id, sent, to: form.receivers.map(receiverName).join(', ') });
    setForm(EMPTY);
    return undefined;
  }

  // Pop-ups go to <body> so they sit in the middle of the screen, even when the form is inside the Home sheet.
  const popup = (node) => createPortal(<div className="sheet-backdrop center" role="dialog" aria-modal="true" aria-labelledby="thanks-title" ref={dialogFocus}>{node}</div>, document.body);
  const finish = () => { setDone(null); onDone?.(); };
  const overlays = (
    <>
      {capture && createPortal(
        <div className="capture-top">
          {capture === 'photo' && <PhotoCapture s={s} onDone={(b) => captured('photo', b)} onCancel={() => setCapture(null)} />}
          {(capture === 'audio' || capture === 'video') && <MediaCapture kind={capture} s={s} onDone={(b) => captured(capture, b)} onCancel={() => setCapture(null)} />}
          {capture === 'note' && <NoteCapture s={s} onDone={(txt) => captured('note', txt)} onCancel={() => setCapture(null)} />}
        </div>,
        document.body,
      )}
      {done && popup(
        <div className="sheet glass thanks-sheet">
          <ThankYou
            s={s}
            done={done}
            onSave={async (contact) => {
              if (!decoy && done.id) onReports?.(await updateReportContact(cryptoKey, done.id, contact));
              flash(s.contactSaved);
              finish();
            }}
            onSkip={finish}
          />
        </div>,
      )}
    </>
  );

  // Who gets it: EWLA, with its number, so she knows who and can call them herself.
  const receivers = (
    <div className="to-ewla">
      <span className="arch small-arch"><Icon name="scale" size={20} /></span>
      <span className="row-text">
        <span>{s.sendTo}</span>
        <strong>{s.ewla}</strong>
        <span className="ewla-num">{pretty(EWLA_PHONE)}</span>
      </span>
      <a className="call-round" href={`tel:${EWLA_PHONE}`} aria-label={`${s.callBtn} ${pretty(EWLA_PHONE)}`}><Icon name="phone" size={20} /></a>
    </div>
  );
  const goesTo = <p className="to-ewla-note"><Icon name="lock" size={16} /> {s.reportGoesEwla}</p>;
  const files = (
    <fieldset className={compact ? 'plain' : 'card'}>
      <legend className="ci-legend"><Icon name="records" size={20} /> {s.attach}</legend>
      {items.length === 0 && <p className="hint">{s.noRecordsToAttach}</p>}
      <div className="pick-list">
        {items.map((it) => {
          const on = form.itemIds.includes(it.id);
          return (
            <button key={it.id} type="button" className={on ? 'pick on' : 'pick'} aria-pressed={on} onClick={() => set({ itemIds: toggle(form.itemIds, it.id) })}>
              <span className="arch small-arch"><Icon name={TYPE_ICON[it.type]} size={20} /></span>
              <span className="row-text"><strong>{s[TYPE_LABEL[it.type]]}</strong><span>{formatDate(it.capturedAt, lang)}</span></span>
              <span className="tick" aria-hidden="true">{on && <Icon name="check" size={18} />}</span>
            </button>
          );
        })}
      </div>
      {/* Add a new file without leaving the report */}
      {setItems && (
        <div className="add-new">
          <span className="add-new-label">{s.addNew}</span>
          <div className="add-new-row">
            {CAPTURE.map((c) => (
              <button key={c.kind} type="button" className="add-chip" onClick={() => setCapture(c.kind)}>
                <Icon name={c.icon} size={18} /> {s[c.label]}
              </button>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  );
  const what = (
    <label htmlFor={compact ? 'desc-home' : 'desc'}>
      {s.whatHappened}
      <textarea id={compact ? 'desc-home' : 'desc'} rows={compact ? 3 : 4} value={form.description} onChange={(e) => set({ description: e.target.value })} />
    </label>
  );
  const sendBtn = (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary wide-btn with-icon" disabled={sending}><Icon name="send" size={20} /> {sending ? s.sendingReport : s.sendToEwla}</button>
    </>
  );

  if (compact) {
    return <><form className="form" onSubmit={submit}>{receivers}{goesTo}{files}{what}{sendBtn}</form>{overlays}</>;
  }
  return (
    <>
      <form className="form cols" onSubmit={submit}>
        <div className="form-col">{receivers}{goesTo}{what}</div>
        <div className="form-col">{files}{sendBtn}</div>
      </form>
      {overlays}
    </>
  );
}

// After sending: thank her, then OFFER (never require) a way for them to reach her.
function ThankYou({ s, done, onSave, onSkip }) {
  const [offer, setOffer] = useState(false); // the optional contact form, folded until she asks
  const [c, setC] = useState({ ...NO_CONTACT, method: 'call' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false); // one save per tap
  const setContact = (patch) => setC((x) => ({ ...x, ...patch }));
  const methodName = { call: s.byCall, sms: s.bySms, visit: s.byVisit };

  async function save(e) {
    e.preventDefault();
    if (saving) return undefined;
    if (!/^\+?\d{9,13}$/.test(c.phone.replace(/\s/g, ''))) return setError(s.checkPhone);
    if (c.method === 'visit' && !c.visitDate) return setError(s.needVisitDate);
    setError('');
    setSaving(true);
    try {
      await onSave({ ...c, phone: c.phone.replace(/\s/g, '') });
    } catch {
      setError(s.saveFailed); // keep what she typed, so she can try again
      setSaving(false);
    }
    return undefined;
  }

  return (
    <section className="thanks">
      <div className="thanks-head">
        <span className="thanks-mark"><Icon name="check" size={22} /></span>
        <div>
          <h2 id="thanks-title">{s.thanksTitle}</h2>
          <p className="hint">{(done.sent ? s.thanksSent : navigator.onLine ? s.thanksServerWait : s.thanksQueued).replace('{to}', done.to)}</p>
        </div>
      </div>

      {/* The contact offer stays folded: only if SHE wants it. */}
      {!offer ? (
        <div className="thanks-actions">
          <button type="button" className="link" onClick={() => setOffer(true)}>{s.offerContact}</button>
          <button type="button" className="primary" onClick={onSkip}>{s.done}</button>
        </div>
      ) : (
      <form className="form thanks-form" onSubmit={save}>
        <p className="hint">{s.contactAfterText}</p>
        <div className="segmented three" role="group" aria-label={s.contactHow}>
          {METHODS.map((m) => (
            <button key={m} type="button" aria-pressed={c.method === m} className={c.method === m ? 'on' : ''} onClick={() => setContact({ method: m })}>{methodName[m]}</button>
          ))}
        </div>
        {c.method === 'visit' && (
          <>
            <p className="hint">{s.visitHint}</p>
            <label htmlFor="visitDate">
              {s.visitDay}
              <input id="visitDate" type="date" min={today()} value={c.visitDate} onChange={(e) => setContact({ visitDate: e.target.value })} />
            </label>
          </>
        )}
        <label htmlFor="phone">
          {s.phone}
          <input id="phone" type="tel" inputMode="tel" autoComplete="off" value={c.phone} onChange={(e) => setContact({ phone: e.target.value })} />
        </label>
        <label htmlFor="safeTime">
          {c.method === 'visit' ? s.visitTime : s.safeTime}
          <select id="safeTime" value={c.safeTime} onChange={(e) => setContact({ safeTime: e.target.value })}>
            {['anytime', 'morning', 'afternoon', 'evening'].map((x) => <option key={x} value={x}>{s[x]}</option>)}
          </select>
        </label>
        <label htmlFor="code">
          {s.codeWord}
          <input id="code" autoComplete="off" value={c.codeWord} onChange={(e) => setContact({ codeWord: e.target.value })} />
        </label>
        <p className="hint">{s.codeWordHint}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button type="button" onClick={onSkip}>{s.skip}</button>
          <button type="submit" className="primary" disabled={saving}>{s.saveContact}</button>
        </div>
      </form>
      )}
    </section>
  );
}
