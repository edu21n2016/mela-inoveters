import { t } from '../i18n/strings.js';

// The private space. First version: a home page with how-to-open and quick exit.
// Tabs (Home, Report, Check-in, Navigate, Help) come in the next steps.
// sos = opened with the emergency PIN. It must look the same but never show or change her real
// data (that matters once files exist; the silent alert comes with the SOS step).
export default function Vault({ lang, onExit }) {
  const s = t(lang);
  return (
    <main className="panel">
      <header className="bar">
        <h1>{s.homeTitle}</h1>
        <button type="button" className="close close--bar" onClick={onExit} aria-label={s.exit}>
          ✕
        </button>
      </header>
      {/* Same page for the emergency PIN, so nobody watching can tell the difference. */}
      <div className="card">
        <p>{s.homeIntro}</p>
        <p className="tip">{s.howToOpen}</p>
        <p className="tip">{s.quickExit}</p>
      </div>
    </main>
  );
}
