import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LANGS, t } from '../i18n/strings.js';
import { getMeta, setMeta } from '../lib/db.js';
import { loadAll } from '../lib/evidence.js';
import { dialogFocus } from '../ui/dialogFocus.js';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import RecoverySettings from '../ui/RecoverySettings.jsx';
import Records from './Records.jsx';
import Relock from './Relock.jsx';

const RECHECK_MS = 3 * 60_000; // ask the PIN again every 3 minutes, even while she uses Mela

const TABS = [
  { id: 'home', icon: 'home', label: 'tabHome' },
  { id: 'report', icon: 'send', label: 'tabReport' },
  { id: 'route', icon: 'route', label: 'tabRoute' },
  { id: 'trip', icon: 'car', label: 'tabTrip' },
  { id: 'help', icon: 'help', label: 'tabHelp' },
];

// The private area behind the calculator.
// decoy = opened with the emergency PIN: looks the same, shows nothing real, saves nothing.
export default function Vault({ cryptoKey, decoy, lang, onLang, firstRun, onExit, onKeepAwake }) {
  const s = t(lang);
  const [tab, setTab] = useState('home');
  const [items, setItems] = useState([]); // decrypted in memory only while open
  const [showSettings, setShowSettings] = useState(false);
  const [useLocation, setUseLocation] = useState(true);
  const [toast, setToast] = useState('');
  const [showTip, setShowTip] = useState(firstRun);
  const [filesUnlocked, setFilesUnlocked] = useState(false); // forgotten when she leaves Home
  const [relock, setRelock] = useState(false);
  const lastPin = useRef(Date.now());
  const toastTimer = useRef(null);

  // Things that must not be interrupted (recording, a recovery code on screen): while any is on,
  // the 3-minute PIN check waits and the 1-minute idle lock is paused.
  const busy = useRef(new Set());
  const setBusy = useCallback(
    (who, on) => {
      if (on) busy.current.add(who);
      else busy.current.delete(who);
      onKeepAwake?.(who, on);
    },
    [onKeepAwake],
  );
  const captureBusy = useCallback((on) => setBusy('capture', on), [setBusy]);
  const settingsBusy = useCallback((on) => setBusy('recovery', on), [setBusy]);

  useEffect(() => {
    const check = () => {
      if (!busy.current.size && Date.now() - lastPin.current >= RECHECK_MS) {
        setRelock(true);
        setFilesUnlocked(false);
      }
    };
    const timer = setInterval(check, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    getMeta('useLocation').then((v) => setUseLocation(v !== false));
    if (!cryptoKey) return undefined;
    loadAll(cryptoKey).then(setItems);
    return () => setItems([]);
  }, [cryptoKey]);

  const flash = useCallback((msg, ms = 2200) => {
    clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(''), ms);
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? s.greetMorning : hour < 18 ? s.greetAfternoon : s.greetEvening;
  const current = TABS.find((x) => x.id === tab);
  const shared = { s, lang, cryptoKey, decoy, flash };

  return (
    <div className="shell">
      <main className="panel">
        {/* Mela's name and logo: only here, behind the PIN. Never on the calculator. */}
        <header className="topbar">
          <span className="brand">
            <Logo size={28} />
            <span>Mela</span>
          </span>
          <div className="topbar-actions">
            <button type="button" className="round-btn" aria-label={s.settings} onClick={() => setShowSettings(true)}>
              <Icon name="gear" size={20} />
            </button>
            {/* Quick exit: always visible, one tap back to the calculator */}
            <button type="button" className="round-btn exit" aria-label={s.exit} onClick={onExit}>
              <Icon name="close" size={20} />
            </button>
          </div>
        </header>

        <div className="page-head">
          <h1>{tab === 'home' ? greeting : s[current.label]}</h1>
          {tab === 'home' && (
            <p className="sub">
              <Icon name="lock" size={14} /> {s.lockedWithPin}
            </p>
          )}
        </div>

        {showTip && (
          <div className="tip">
            <p>{s.howToOpen}</p>
            <p>{s.quickExitTip}</p>
            <button type="button" className="btn" onClick={() => setShowTip(false)}>
              {s.gotIt}
            </button>
          </div>
        )}

        <div key={tab}>
          {tab === 'home' && (
            <Records
              {...shared}
              items={items}
              setItems={setItems}
              useLocation={useLocation}
              unlocked={filesUnlocked}
              onUnlock={() => setFilesUnlocked(true)}
              onBusy={captureBusy}
            />
          )}
          {tab !== 'home' && (
            <div className="empty">
              <Icon name={current.icon} size={40} />
            </div>
          )}
        </div>
      </main>

      <nav className="tabs" aria-label="Mela">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            className={tab === x.id ? 'tab on' : 'tab'}
            aria-current={tab === x.id ? 'page' : undefined}
            onClick={() => {
              setTab(x.id);
              if (x.id !== 'home') setFilesUnlocked(false); // leaving Home hides the files again
            }}
          >
            <Icon name={x.icon} size={22} />
            <span>{s[x.label]}</span>
          </button>
        ))}
      </nav>

      {showSettings && (
        <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="settings-title">
          <div className="sheet sheet--wide settings">
            <div className="sheet-head">
              <h2 id="settings-title">{s.settings}</h2>
              <button type="button" className="round-btn" aria-label={s.close} onClick={() => setShowSettings(false)}>
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="setting">
              <span className="setting-head">
                <strong id="set-lang">{s.language}</strong>
              </span>
              <div className="lang-chips" role="group" aria-labelledby="set-lang">
                {Object.entries(LANGS).map(([code, v]) => (
                  <button
                    key={code}
                    type="button"
                    lang={code}
                    aria-pressed={lang === code}
                    className={lang === code ? 'lang-chip on' : 'lang-chip'}
                    onClick={() => onLang(code)}
                  >
                    {v.langName}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting">
            <label className="switch-row">
              <span>
                <Icon name="pin" size={20} /> {s.locationConsent}
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={useLocation}
                onChange={async (e) => {
                  setUseLocation(e.target.checked);
                  await setMeta('useLocation', e.target.checked);
                }}
              />
            </label>
            </div>

            <RecoverySettings s={s} decoy={decoy} onBusy={settingsBusy} />
          </div>
        </div>
      )}

      {/* In <body>, above every pop-up, so nothing can cover the PIN check. */}
      {toast &&
        createPortal(
          <p className="toast" role="status">
            {toast}
          </p>,
          document.body,
        )}

      {relock &&
        createPortal(
          <Relock
            s={s}
            decoy={decoy}
            onOk={() => {
              lastPin.current = Date.now();
              setRelock(false);
            }}
            onExit={onExit}
          />,
          document.body,
        )}
    </div>
  );
}
