import { t } from '../i18n/strings.js';
import Icon from '../ui/Icon.jsx';

// The private space. First version: Home with how-to-open and quick exit (shown big on first run).
// Tabs (Home, Report, Check-in, Navigate, Help) and Settings come in the next steps.
// decoy = opened with the emergency PIN: must look the same, and never show or change her real
// data (cryptoKey is null then).
export default function Vault({ lang, firstRun, onExit }) {
  const s = t(lang);
  return (
    <div className="gate">
      <main className="gate-main">
        <header className="bar">
          <h1>{s.tabHome}</h1>
          <button type="button" className="round-btn" onClick={onExit} aria-label={s.exit}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className={firstRun ? 'pin-tip first-run' : 'pin-tip'} role="note">
          <Icon name="plus" size={20} />
          <div>
            <p>{s.howToOpen}</p>
            <p>{s.quickExitTip}</p>
          </div>
        </div>
      </main>
    </div>
  );
}
