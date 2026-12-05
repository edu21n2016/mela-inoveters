import { useEffect, useState } from 'react';
import { keep, makeItem, remove, verify } from '../lib/evidence.js';
import { allowHiddenOnce } from '../lib/privacy.js';
import { dialogFocus } from '../ui/dialogFocus.js';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import PinSheet from '../ui/PinSheet.jsx';
import { MediaCapture, NoteCapture, PhotoCapture } from './Capture.jsx';

export const TYPE_ICON = { photo: 'camera', audio: 'mic', video: 'video', note: 'note' };
export const TYPE_LABEL = { photo: 'photo', audio: 'voice', video: 'video', note: 'note' };

const CAPTURE = ['photo', 'audio', 'video', 'note'];
const FILTERS = [
  { id: 'all', label: 'filterAll' },
  { id: 'photo', label: 'filterPhotos' },
  { id: 'video', label: 'filterVideos' },
  { id: 'audio', label: 'filterVoice' },
  { id: 'note', label: 'filterNotes' },
];

const locale = (lang) => (lang === 'en' ? 'en-GB' : lang);
export const formatDate = (iso, lang) =>
  new Date(iso).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' });
const formatTime = (iso, lang) =>
  new Date(iso).toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' });

// "Today" / "Yesterday" / "12 Nov 2026"
function dayLabel(iso, lang, s) {
  const d = new Date(iso).toDateString();
  if (d === new Date().toDateString()) return s.today;
  if (d === new Date(Date.now() - 86_400_000).toDateString()) return s.yesterday;
  return new Date(iso).toLocaleDateString(locale(lang), { dateStyle: 'medium' });
}

// A temporary address for a decrypted file, freed when it is no longer shown.
function useObjectUrl(blob) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob) return undefined;
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [blob]);
  return url;
}

// Home: save evidence, and her files. Files stay hidden until she types her PIN again;
// then they stay open until she leaves Home.
// Emergency-PIN (decoy) mode: items show like normal but live only in memory, never saved.
export default function Records({ s, lang, cryptoKey, decoy, flash, items, setItems, useLocation, unlocked, onUnlock, onBusy }) {
  const [capture, setCapture] = useState(null); // 'photo' | 'audio' | 'video' | 'note'
  const [folder, setFolder] = useState(null); // open filter: 'all' | type
  const [asking, setAsking] = useState(null); // { folder } or { item } tapped while locked
  const [viewing, setViewing] = useState(null); // id in the viewer
  const [deleting, setDeleting] = useState(null); // id waiting for the PIN

  // Locked again (PIN check, or she left Home): open files close at once.
  useEffect(() => {
    if (!unlocked) {
      setFolder(null);
      setViewing(null);
    }
  }, [unlocked]);

  // While the camera or microphone is on, the 3-minute PIN check waits.
  useEffect(() => {
    onBusy?.(Boolean(capture));
    return () => onBusy?.(false);
  }, [capture, onBusy]);

  // Saved at once, no "Keep this?" question: in a hurry every extra tap is a risk.
  async function captured(type, payload) {
    setCapture(null);
    try {
      const item =
        type === 'note'
          ? await makeItem({ type, note: payload, withLocation: useLocation })
          : await makeItem({ type, blob: payload, withLocation: useLocation });
      if (!decoy) await keep(cryptoKey, item);
      setItems((xs) => [item, ...xs]);
      flash(s.saved);
    } catch {
      flash(s.saveFailed, 5000); // usually a full phone: say so instead of losing it silently
    }
  }

  // Files she already has: copied into Mela and locked. A web app can't delete the original.
  async function importFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    const added = [];
    let failed = false;
    for (const f of files) {
      const type = ['image', 'video', 'audio'].find((t) => f.type.startsWith(`${t}/`));
      if (!type) continue;
      try {
        const item = await makeItem({ type: type === 'image' ? 'photo' : type, blob: f, imported: true });
        if (!decoy) await keep(cryptoKey, item);
        added.push(item);
      } catch {
        failed = true;
      }
    }
    if (added.length) setItems((xs) => [...added, ...xs].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)));
    if (failed) flash(s.saveFailed, 5000);
    else if (added.length) flash(s.importSaved.replace('{n}', added.length), 5000);
  }

  // Deleting always needs the PIN, so nobody else can destroy her evidence.
  async function del(id) {
    if (!decoy) await remove(id);
    setItems((xs) => xs.filter((x) => x.id !== id));
    setViewing(null);
    setDeleting(null);
    flash(s.deleted);
  }

  if (capture === 'photo') return <PhotoCapture s={s} onDone={(b) => captured('photo', b)} onCancel={() => setCapture(null)} />;
  if (capture === 'audio' || capture === 'video')
    return <MediaCapture kind={capture} s={s} onDone={(b) => captured(capture, b)} onCancel={() => setCapture(null)} />;
  if (capture === 'note') return <NoteCapture s={s} onDone={(txt) => captured('note', txt)} onCancel={() => setCapture(null)} />;

  const count = (type) => (type === 'all' ? items.length : items.filter((x) => x.type === type).length);
  const shown = !folder || folder === 'all' ? items : items.filter((x) => x.type === folder);

  const groups = [];
  for (const it of shown) {
    const label = dayLabel(it.capturedAt, lang, s);
    const last = groups.at(-1);
    if (last?.label === label) last.items.push(it);
    else groups.push({ label, items: [it] });
  }

  const openFolder = (f) => (unlocked ? setFolder(f) : setAsking({ folder: f }));
  const openItem = (id) => (unlocked ? setViewing(id) : setAsking({ item: id }));

  return (
    <>
      <section className="section" aria-labelledby="capture-title">
        <h2 id="capture-title" className="section-title">
          {s.captureTitle}
        </h2>
        <div className="capture-grid">
          {CAPTURE.map((type) => (
            <button key={type} type="button" className="cap" onClick={() => setCapture(type)}>
              <Icon name={TYPE_ICON[type]} size={28} />
              <span>{s[TYPE_LABEL[type]]}</span>
            </button>
          ))}
        </div>
        <label className="btn with-icon gallery-btn">
          <Icon name="image" size={20} /> {s.fromGallery}
          <input type="file" accept="image/*,video/*,audio/*" multiple onClick={allowHiddenOnce} onChange={importFiles} />
        </label>
      </section>

      {items.length === 0 ? (
        <div className="empty">
          <Logo size={56} />
          <p>{s.noItems}</p>
        </div>
      ) : (
        <button
          type="button"
          className="files-card"
          aria-expanded={Boolean(folder)}
          onClick={() => (folder ? setFolder(null) : openFolder('all'))}
        >
          <Logo size={40} />
          <span className="files-text">
            <strong>
              {s.myFiles} <span className="count">{items.length}</span>
            </strong>
            <span>{unlocked ? s.filesOpen : s.filesCardText}</span>
          </span>
          <Icon name={unlocked ? 'chevron' : 'lock'} size={20} className={folder ? 'turn-down' : ''} />
        </button>
      )}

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
                      className={`tile ${it.type}`}
                      onClick={() => openItem(it.id)}
                      aria-label={`${s[TYPE_LABEL[it.type]]}, ${formatDate(it.capturedAt, lang)}`}
                    >
                      <TileFace item={it} />
                      <span className="tile-meta">
                        <Icon name={TYPE_ICON[it.type]} size={14} />
                        {formatTime(it.capturedAt, lang)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="tile-del"
                      aria-label={`${s.delete}: ${s[TYPE_LABEL[it.type]]}`}
                      onClick={() => setDeleting(it.id)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>
      )}

      {asking && (
        <PinSheet
          s={s}
          decoy={decoy}
          onCancel={() => setAsking(null)}
          onOk={() => {
            onUnlock();
            if (asking.folder) setFolder(asking.folder);
            if (asking.item) setViewing(asking.item);
            setAsking(null);
          }}
        />
      )}

      {deleting && (
        <PinSheet
          s={s}
          decoy={decoy}
          title={s.deletePinTitle}
          text={s.deletePinText}
          okLabel={s.delete}
          danger
          onCancel={() => setDeleting(null)}
          onOk={() => del(deleting)}
        />
      )}

      {viewing && <Viewer s={s} lang={lang} items={shown} id={viewing} onMove={setViewing} onClose={() => setViewing(null)} />}
    </>
  );
}

// What an opened tile shows: the picture, a video frame, the first words, or a mic.
function TileFace({ item }) {
  const url = useObjectUrl(item.type === 'photo' || item.type === 'video' ? item.blob : null);
  if (item.type === 'photo') return url ? <img className="tile-media" src={url} alt="" /> : null;
  if (item.type === 'video') return url ? <video className="tile-media" src={`${url}#t=0.1`} muted playsInline preload="metadata" /> : null;
  if (item.type === 'note') return <span className="tile-note">{item.note}</span>;
  return <Icon name="mic" size={30} className="tile-icon" />;
}

// Full-screen viewer with previous / next (buttons and arrow keys).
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
          <strong>{s[TYPE_LABEL[item.type]]}</strong>
        </span>
        <button type="button" className="round-btn" aria-label={s.close} onClick={onClose}>
          <Icon name="close" size={20} />
        </button>
      </header>
      <div className="viewer-body">
        <ItemBody key={item.id} item={item} s={s} lang={lang} />
      </div>
      <footer className="viewer-nav">
        <button type="button" className="round-btn" aria-label={s.previous} disabled={!prev} onClick={() => onMove(prev.id)}>
          <Icon name="chevron" size={20} className="flip" />
        </button>
        <span>
          {i + 1} / {items.length}
        </span>
        <button type="button" className="round-btn" aria-label={s.next} disabled={!next} onClick={() => onMove(next.id)}>
          <Icon name="chevron" size={20} />
        </button>
      </footer>
    </div>
  );
}

// The file, then its facts: time, where it came from, place, and the seal check.
function ItemBody({ item, s, lang }) {
  const url = useObjectUrl(item.blob);
  const [sealOk, setSealOk] = useState(null);

  useEffect(() => {
    verify(item).then(setSealOk);
  }, [item]);

  const place = item.location
    ? `${item.location.lat.toFixed(5)}, ${item.location.lng.toFixed(5)} (${
        item.location.accuracy > 1000 ? s.approxPlace : `±${item.location.accuracy} m`
      })`
    : s.noLocation;

  return (
    <div className="item-body">
      {item.type === 'photo' && url && <img src={url} alt="" />}
      {item.type === 'audio' && url && <audio src={url} controls />}
      {item.type === 'video' && url && <video src={url} controls playsInline />}
      {item.type === 'note' && <p className="note">{item.note}</p>}
      <dl className="facts">
        <div>
          <dt>
            <Icon name="clock" size={18} />
          </dt>
          <dd>
            {formatDate(item.capturedAt, lang)} ({item.timeZone})
          </dd>
        </div>
        {item.imported && (
          <div>
            <dt>
              <Icon name="image" size={18} />
            </dt>
            <dd>{s.importedNote.replace('{date}', formatDate(item.imported, lang))}</dd>
          </div>
        )}
        <div>
          <dt>
            <Icon name="pin" size={18} />
          </dt>
          <dd>{place}</dd>
        </div>
        <div>
          <dt>
            <Icon name="shield" size={18} />
          </dt>
          <dd>
            {sealOk !== null && <span className={sealOk ? 'ok' : 'error'}>{sealOk ? s.sealOk : s.sealBad}</span>}
            <span className="hash">SHA-256 {item.sha256.slice(0, 16)}…</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
