import { useEffect, useState } from 'react';
import { makeItem, keep, verify, remove } from '../lib/evidence.js';
import { PhotoCapture, MediaCapture, NoteCapture } from './Capture.jsx';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import { allowHiddenOnce } from '../lib/privacy.js';
import PinSheet from '../ui/PinSheet.jsx';
import { Emergency } from '../ui/SosButton.jsx';
import { ReportFlow } from './Report.jsx';
import { dialogFocus } from '../ui/dialogFocus.js';

// Evidence type → icon name and label key.
export const TYPE_ICON = { photo: 'camera', audio: 'mic', video: 'video', note: 'note' };
export const TYPE_LABEL = { photo: 'photo', audio: 'voice', video: 'video', note: 'note' };

export const CAPTURE = [
  { kind: 'photo', icon: 'camera', label: 'photo' },
  { kind: 'audio', icon: 'mic', label: 'voice' },
  { kind: 'video', icon: 'video', label: 'video' },
  { kind: 'note', icon: 'note', label: 'note' },
];
const FILTERS = [
  { id: 'all', label: 'filterAll' },
  { id: 'photo', label: 'filterPhotos' },
  { id: 'video', label: 'filterVideos' },
  { id: 'audio', label: 'filterVoice' },
  { id: 'note', label: 'filterNotes' },
];

const locale = (lang) => (lang === 'en' ? 'en-GB' : lang);
export const formatDate = (iso, lang) => new Date(iso).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' });
const formatTime = (iso, lang) => new Date(iso).toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' });

// "Today" / "Yesterday" / "12 Nov 2026"
function dayLabel(iso, lang, s) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return s.today;
  if (d.toDateString() === yesterday.toDateString()) return s.yesterday;
  return d.toLocaleDateString(locale(lang), { dateStyle: 'medium' });
}

// A temporary address for a decrypted file, freed again when it is no longer shown.
function useObjectUrl(blob) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob) return undefined;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => { URL.revokeObjectURL(u); setUrl(null); };
  }, [blob]);
  return url;
}

// Save one capture (photo, voice, video or note) and give back the new item.
// Emergency-PIN (decoy) mode: the item exists only in memory, never on the phone.
export async function saveCapture({ kind, payload, cryptoKey, decoy, useLocation }) {
  const item = kind === 'note'
    ? await makeItem({ type: 'note', note: payload, withLocation: useLocation })
    : await makeItem({ type: kind, blob: payload, withLocation: useLocation });
  if (!decoy) await keep(cryptoKey, item);
  return item;
}

// Records tab (FR-2): capture evidence, "Keep this?", and a gallery of kept files.
// Files stay hidden (logo tiles) until she types her PIN again; then all open until she leaves.
// This is also the home screen: SOS first, then free legal help, then capture and files.
export default function Records({ s, lang, cryptoKey, decoy, flash, items, setItems, useLocation, unlocked, onUnlock, onBusy, onCaptureBusy, onSos }) {
  const [capture, setCapture] = useState(null); // 'photo' | 'audio' | 'video' | 'note'
  const [folder, setFolder] = useState(null); // open folder: 'all' | 'photo' | 'video' | 'audio' | 'note'
  const [asking, setAsking] = useState(null); // { folder } or { item } she tapped while files were locked
  const [viewing, setViewing] = useState(null); // id open in the viewer
  const [deleting, setDeleting] = useState(null); // id waiting for the PIN before it is deleted
  const [reporting, setReporting] = useState(false); // the glass report card is open

  // While the camera or microphone is on, the 3-minute PIN check waits (it would interrupt the recording).
  useEffect(() => {
    onBusy?.(Boolean(capture));
    return () => onBusy?.(false);
  }, [capture, onBusy]);

  // Saved at once, no "Keep this?" question: in a hurry every extra tap is a risk.
  // She can delete it later (with her PIN).
  // Emergency-PIN (decoy) mode: the item shows in the list like normal, but only in memory.
  // It is never written to the phone, and it is gone when Mela closes.
  async function captured(kind, payload) {
    setCapture(null);
    try {
      const item = await saveCapture({ kind, payload, cryptoKey, decoy, useLocation });
      setItems((xs) => [item, ...xs]);
      flash(s.saved);
    } catch {
      flash(s.saveFailed, 5000); // usually a full phone: say so instead of losing it silently
    }
  }

  // Photos, videos or voice recordings she already has: copied into Mela, locked with her PIN.
  // A web app cannot delete the original from the phone's gallery, so the message tells her to.
  async function importFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    const added = [];
    let failed = false;
    for (const f of files) {
      const type = f.type.startsWith('image/') ? 'photo' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'audio' : null;
      if (!type) continue;
      try {
        const item = await makeItem({ type, blob: f, imported: true });
        if (!decoy) await keep(cryptoKey, item);
        added.push(item);
      } catch {
        failed = true;
      }
    }
    if (added.length) {
      setItems((xs) => [...added, ...xs].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)));
    }
    if (failed) flash(s.saveFailed, 5000);
    else if (added.length) flash(s.importSaved.replace('{n}', added.length));
  }

  // Deleting evidence always needs the PIN, so nobody else can destroy it.
  async function del(id) {
    if (!decoy) await remove(id);
    setItems((xs) => xs.filter((x) => x.id !== id));
    setViewing(null);
    setDeleting(null);
    flash(s.deleted);
  }

  if (capture === 'photo') return <PhotoCapture s={s} onDone={(b) => captured('photo', b)} onCancel={() => setCapture(null)} />;
  if (capture === 'audio' || capture === 'video') return <MediaCapture kind={capture} s={s} onDone={(b) => captured(capture, b)} onCancel={() => setCapture(null)} />;
  if (capture === 'note') return <NoteCapture s={s} onDone={(txt) => captured('note', txt)} onCancel={() => setCapture(null)} />;

  const count = (type) => (type === 'all' ? items.length : items.filter((x) => x.type === type).length);
  const shown = !folder || folder === 'all' ? items : items.filter((x) => x.type === folder);

  // Group by day, newest first.
  const groups = [];
  for (const it of shown) {
    const label = dayLabel(it.capturedAt, lang, s);
    const g = groups.at(-1);
    if (g && g.label === label) g.items.push(it);
    else groups.push({ label, items: [it] });
  }

  // Opening a folder or a file needs the PIN once; then everything stays open until she leaves.
  const openFolder = (f) => (unlocked ? setFolder(f) : setAsking({ folder: f }));
  const open = (id) => (unlocked ? setViewing(id) : setAsking({ item: id }));

  return (
    <>
      <Emergency s={s} onSos={onSos} />

      <section className="capture-panel" aria-label={s.captureTitle}>
        <p className="capture-title">{s.captureTitle}</p>
        <div className="capture-grid">
          {CAPTURE.map((c) => (
            <button key={c.kind} type="button" className="cap" onClick={() => setCapture(c.kind)}>
              <span className="cap-arch"><Icon name={c.icon} size={30} /></span>
              <span className="cap-label">{s[c.label]}</span>
            </button>
          ))}
        </div>
        <label className="gallery-btn">
          <Icon name="image" size={20} /> {s.fromGallery}
          <input type="file" accept="image/*,video/*,audio/*" multiple onClick={allowHiddenOnce} onChange={importFiles} />
        </label>
      </section>

      {items.length === 0 && (
        <div className="empty">
          <Logo size={72} />
          <p>{s.noItems}</p>
        </div>
      )}

      {/* One card for all her files: nothing of them shows on Home. Tap → PIN → files open. */}
      {items.length > 0 && (
        <button type="button" className={folder ? 'files-card open' : 'files-card'} aria-expanded={Boolean(folder)} onClick={() => (folder ? setFolder(null) : openFolder('all'))}>
          <span className="files-logo"><Logo size={46} /></span>
          <span className="files-text">
            <strong>{s.myFiles}</strong>
            <span>{unlocked ? s.filesOpen : s.filesCardText}</span>
          </span>
          <span className="files-go" aria-hidden="true"><Icon name={unlocked ? 'chevron' : 'lock'} size={20} className={folder ? 'turn-down' : ''} /></span>
        </button>
      )}

      {/* Files open right here under the card (no new page). */}
      {folder && (
        <section className="files-open" aria-label={s.myFiles}>
            <div className="filters" role="group" aria-label={s.myFiles}>
              {FILTERS.filter((f) => f.id === 'all' || count(f.id) > 0).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={folder === f.id}
                  className={folder === f.id ? 'filter on' : 'filter'}
                  onClick={() => setFolder(f.id)}
                >
                  {s[f.label]}
                </button>
              ))}
            </div>
            {groups.map((g) => (
              <section key={g.label} className="day">
                <h3 className="day-label">{g.label}</h3>
                <ul className="gallery">
                  {g.items.map((it) => (
                    <li key={it.id} className="tile-wrap">
                      <button
                        type="button"
                        className={`tile ${it.type}${unlocked ? ' unlocked' : ''}`}
                        onClick={() => open(it.id)}
                        aria-label={`${s[TYPE_LABEL[it.type]]}, ${formatDate(it.capturedAt, lang)}`}
                      >
                        {unlocked ? <TileFace item={it} /> : <span className="tile-lock"><Logo size={44} /></span>}
                        <span className="tile-meta">
                          <Icon name={TYPE_ICON[it.type]} size={15} />
                          {formatTime(it.capturedAt, lang)}
                        </span>
                      </button>
                      {unlocked && (
                        <button type="button" className="tile-del" aria-label={`${s.delete}: ${s[TYPE_LABEL[it.type]]}`} onClick={() => setDeleting(it.id)}>
                          <Icon name="trash" size={16} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {shown.length === 0 && <p className="hint">{s.noItems}</p>}
        </section>
      )}

      <section className="legal-card glass">
        <span className="arch"><Icon name="scale" size={28} /></span>
        <div>
          <h2>{s.homeReportTitle}</h2>
          <p className="hint">{s.homeReportText}</p>
          <button type="button" className="primary with-icon" onClick={() => setReporting(true)}><Icon name="send" size={18} /> {s.homeReportBtn}</button>
        </div>
      </section>

      {asking && (
        <PinSheet
          decoy={decoy}
          s={s}
          onCancel={() => setAsking(null)}
          onOk={() => {
            onUnlock();
            if (asking.folder) setFolder(asking.folder);
            if (asking.item) setViewing(asking.item);
            setAsking(null);
          }}
        />
      )}

      {/* Report right here on Home, in a glass card over the page (no second page). */}
      {reporting && (
        <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="home-report">
          <div className="sheet glass report-sheet">
            <header className="report-sheet-head">
              <span className="arch"><Icon name="scale" size={26} /></span>
              <h2 id="home-report">{s.homeReportBtn}</h2>
              <button type="button" className="round" aria-label={s.close} onClick={() => setReporting(false)}><Icon name="close" size={20} /></button>
            </header>
            <ReportFlow s={s} lang={lang} cryptoKey={cryptoKey} decoy={decoy} flash={flash} items={items} setItems={setItems} useLocation={useLocation} onBusy={onCaptureBusy} compact onDone={() => setReporting(false)} />
          </div>
        </div>
      )}

      {deleting && (
        <PinSheet
          decoy={decoy}
          s={s}
          title={s.deletePinTitle}
          text={s.deletePinText}
          okLabel={s.delete}
          danger
          onCancel={() => setDeleting(null)}
          onOk={() => del(deleting)}
        />
      )}

      {viewing && (
        <Viewer
          s={s}
          lang={lang}
          items={shown}
          id={viewing}
          onMove={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  );
}

// What an opened tile shows: the picture, a video frame, or an icon / the first words.
function TileFace({ item }) {
  const url = useObjectUrl(item.type === 'photo' || item.type === 'video' ? item.blob : null);
  if (item.type === 'photo') return url ? <img className="tile-media" src={url} alt="" /> : null;
  if (item.type === 'video') {
    return (
      <>
        {url && <video className="tile-media" src={`${url}#t=0.1`} muted playsInline preload="metadata" />}
        <span className="tile-play"><Icon name="video" size={20} /></span>
      </>
    );
  }
  if (item.type === 'note') return <span className="tile-note">{item.note}</span>;
  return <span className="tile-voice"><Icon name="mic" size={32} /></span>;
}

// Full-screen viewer with previous / next (buttons, arrow keys).
// (Deleting is done with the trash icon on each file, not here.)
function Viewer({ s, lang, items, id, onMove, onClose }) {
  const i = items.findIndex((x) => x.id === id);
  const item = items[i];
  const prev = items[i - 1];
  const next = items[i + 1];

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowLeft' && prev) onMove(prev.id);
      if (e.key === 'ArrowRight' && next) onMove(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prev, next, onMove]);

  if (!item) return null;
  return (
    <div className="viewer" role="dialog" ref={dialogFocus} aria-modal="true" aria-label={s[TYPE_LABEL[item.type]]}>
      <header className="viewer-bar">
        <span className="viewer-title">
          <Icon name={TYPE_ICON[item.type]} size={20} />
          <span><strong>{s[TYPE_LABEL[item.type]]}</strong><span>{formatDate(item.capturedAt, lang)}</span></span>
        </span>
        <button type="button" className="round" aria-label={s.close} onClick={onClose}><Icon name="close" size={22} /></button>
      </header>
      <div className="viewer-body">
        <ItemBody key={item.id} item={item} s={s} lang={lang} showSeal />
      </div>
      <footer className="viewer-nav">
        <button type="button" className="round" aria-label={s.previous} disabled={!prev} onClick={() => onMove(prev.id)}>
          <Icon name="chevron" size={22} className="flip" />
        </button>
        <span className="viewer-count">{i + 1} / {items.length}</span>
        <button type="button" className="round" aria-label={s.next} disabled={!next} onClick={() => onMove(next.id)}>
          <Icon name="chevron" size={22} />
        </button>
      </footer>
    </div>
  );
}

function ItemBody({ item, s, lang, showSeal }) {
  const url = useObjectUrl(item.blob);
  const [sealOk, setSealOk] = useState(null);

  useEffect(() => {
    if (showSeal) verify(item).then(setSealOk);
  }, [item, showSeal]);

  return (
    <div className="item-body">
      {item.type === 'photo' && url && <img src={url} alt="" />}
      {item.type === 'audio' && url && <audio src={url} controls />}
      {item.type === 'video' && url && <video src={url} controls playsInline />}
      {item.type === 'note' && <p className="note">{item.note}</p>}
      <dl className="facts">
        <div><dt><Icon name="clock" size={18} /></dt><dd>{formatDate(item.capturedAt, lang)} ({item.timeZone})</dd></div>
        {item.imported && <div><dt><Icon name="image" size={18} /></dt><dd>{s.importedNote.replace('{date}', formatDate(item.imported, lang))}</dd></div>}
        <div>
          <dt><Icon name="pin" size={18} /></dt>
          <dd>
            {item.location
              ? `${item.location.lat.toFixed(5)}, ${item.location.lng.toFixed(5)} (${item.location.accuracy > 1000 ? s.approxPlace : `±${item.location.accuracy} m`})`
              : s.noLocation}
          </dd>
        </div>
        <div>
          <dt><Icon name="shield" size={18} /></dt>
          <dd>
            {showSeal && sealOk !== null && <span className={sealOk ? 'ok' : 'error'}>{sealOk ? s.sealOk : s.sealBad}</span>}
            <span className="hash">SHA-256 {item.sha256.slice(0, 16)}…</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
