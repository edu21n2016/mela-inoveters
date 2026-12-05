import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t, LANGS } from '../i18n/strings.js';
import { loadAll } from '../lib/evidence.js';
import { getMeta, setMeta } from '../lib/db.js';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import Guide from '../ui/Guide.jsx';
import RecoverySettings from '../ui/RecoverySettings.jsx';
import Records from './Records.jsx';
import Report from './Report.jsx';
import SafeTrip from './SafeTrip.jsx';
import Help from './Help.jsx';
import Route from './Route.jsx';
import Relock from './Relock.jsx';
import { SosBanner } from '../ui/SosButton.jsx';
import { startSos, onSosSaved, getSosNotice, clearSosNotice, onSosNotice } from '../lib/sos.js';
import { flushReports } from '../lib/reports.js';
import { getTrip, syncTrip } from '../lib/trips.js';

const RECHECK_MS = 3 * 60_000; // ask the PIN again every 3 minutes, even while she is using Mela

const TABS = [
  { id: 'records', icon: 'home', label: 'tabHome', title: 'vaultTitle' },
  { id: 'report', icon: 'send', label: 'tabReport', title: 'reportTitle' },
  { id: 'route', icon: 'route', label: 'tabRoute', title: 'routeTitle' },
  { id: 'trip', icon: 'car', label: 'tabTrip', title: 'tripTitle' },
  { id: 'help', icon: 'help', label: 'tabHelp', title: 'helpTitle' },
];

// The hidden area behind the calculator ("vault" = safe box).
// `decoy` = opened with the emergency PIN: looks the same, shows nothing, saves and sends nothing.
// Short names for the language toggle on Home; the full name is read out by screen readers.
const SHORT = { en: 'EN', am: 'አማ', om: 'OM', ti: 'ትግ' };

export default function Vault({ cryptoKey, decoy, lang, onLang, firstRun, onExit, onKeepAwake }) {
  const s = t(lang);
  const sNow = useRef(s); // latest language, for messages from long-running work (SOS)
  sNow.current = s;
  const [tab, setTab] = useState('records');
  const [items, setItems] = useState([]); // kept evidence, decrypted in memory only while open
  const [showSettings, setShowSettings] = useState(false);
  const [guide, setGuide] = useState(false); // "Ask Mela" offline app-help guide
  const [useLocation, setUseLocation] = useState(true);
  const [toast, setToast] = useState('');
  const [sosNotice, setSosNotice] = useState(getSosNotice);
  useEffect(() => onSosNotice(setSosNotice), []);
  const [showTip, setShowTip] = useState(firstRun);
  // Files stay hidden until she types her PIN again. Forgotten when she leaves (Vault unmounts).
  const [filesUnlocked, setFilesUnlocked] = useState(false);
  // PIN check in the middle: if someone else picks up the phone, they meet the PIN, not her data.
  const [relock, setRelock] = useState(false);
  const gearRef = useRef(null); // focus goes back here when Settings closes
  const lastPin = useRef(Date.now());
  // Things that must not be interrupted: recording, a recovery code on screen. While any is on,
  // the 3-minute PIN check waits and the 1-minute idle lock is paused.
  const busy = useRef(new Set());
  const setBusy = useCallback((who, on) => {
    if (on) busy.current.add(who);
    else busy.current.delete(who);
    onKeepAwake?.(who, on);
  }, [onKeepAwake]);
  const recordsBusy = useCallback((on) => setBusy('capture', on), [setBusy]);
  const settingsBusy = useCallback((on) => setBusy('recovery', on), [setBusy]);
  const reportBusy = useCallback((on) => setBusy('report-capture', on), [setBusy]);
  const routeAwake = useCallback((on) => onKeepAwake?.('route', on), [onKeepAwake]);

  useEffect(() => {
    const due = () => {
      if (!busy.current.size && Date.now() - lastPin.current >= RECHECK_MS) {
        setRelock(true);
        setFilesUnlocked(false);
      }
    };
    const t = setInterval(due, 5000);
    // Developers can trigger it at once: mela.relock() in the console (dev only, not in the real app).
    const now = () => { setRelock(true); setFilesUnlocked(false); };
    if (import.meta.env.DEV) window.addEventListener('mela-relock', now);
    return () => { clearInterval(t); window.removeEventListener('mela-relock', now); };
  }, []);

  useEffect(() => {
    getMeta('useLocation').then((v) => setUseLocation(v !== false));
    if (!cryptoKey) return undefined;
    loadAll(cryptoKey).then(setItems);
    // Reports and a Check-in waiting for internet go out now, and again when the internet returns.
    const retry = () => {
      flushReports(cryptoKey).catch(() => {});
      getTrip(cryptoKey).then((trip) => syncTrip(cryptoKey, trip)).catch(() => {});
    };
    retry();
    window.addEventListener('online', retry);
    // SOS recording finished: refresh the files and tell her what happened (only seen if Mela is open).
    const off = onSosSaved(({ sent }) => {
      loadAll(cryptoKey).then(setItems);
      flash(sent ? sNow.current.sosDone : sNow.current.sosKept, 5000);
    });
    return () => { off(); window.removeEventListener('online', retry); setItems([]); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cryptoKey]);

  function flash(msg, ms = 2200) {
    setToast(msg);
    setTimeout(() => setToast(''), ms);
  }


  const current = TABS.find((x) => x.id === tab);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? s.greetMorning : hour < 18 ? s.greetAfternoon : s.greetEvening;

  // SOS: start the secret recording, then straight back to the calculator.
  function sos() {
    startSos(cryptoKey, { decoy, description: s.sosAutoDesc });
    onExit();
  }
  const shared = { s, lang, cryptoKey, decoy, flash };

  return (
    <div className="shell">
      <main className="panel">
        {/* Mela's name and logo: shown only here, behind the PIN. The calculator never shows them. */}
        <header className="topbar">
          <span className="brand"><Logo size={30} /><span className="wordmark">Mela</span></span>
          <div className="bar-actions">
            <button type="button" className="ask-btn" onClick={() => setGuide(true)}>
              <Icon name="chat" size={18} /> {s.guideBtn}
            </button>
            <button type="button" ref={gearRef} className="round" aria-label={s.settings} aria-expanded={showSettings} onClick={() => setShowSettings((v) => !v)}>
              <Icon name="gear" size={22} />
            </button>
            {/* Quick exit (FR-1.3): always visible, one tap back to the calculator */}
            <button type="button" className="round exit" aria-label={s.exit} onClick={onExit}>
              <Icon name="close" size={22} />
            </button>
          </div>
        </header>
        <div className="page-head">
          <h1>{tab === 'records' ? greeting : s[current.title]}</h1>
          {tab === 'records' && (
            <div className="sub-row">
              <p className="sub">
                <Icon name="lock" size={16} /> {s.lockedWithPin}
              </p>
              {/* Easy to find: one tap on Home changes the language (it is also in Settings). */}
              <div className="lang-toggle" role="group" aria-label={s.language}>
                <Icon name="globe" size={16} />
                {Object.entries(LANGS).map(([code, v]) => (
                  <button key={code} type="button" lang={code} aria-label={v.langName} aria-pressed={lang === code}
                    className={lang === code ? 'on' : ''} onClick={() => onLang(code)}>
                    {SHORT[code] ?? code.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {showTip && (
          <div className="tip">
            <p>{s.howToOpen}</p>
            <p>{s.quickExitTip}</p>
            <div className="row"><button type="button" onClick={() => setShowTip(false)}>{s.gotIt}</button></div>
          </div>
        )}

        {guide && <Guide s={s} lang={lang} onClose={() => setGuide(false)} />}

        {showSettings && (
          <section className="group form">
            <div className="settings-head">
              <h2>{s.settings}</h2>
              <button type="button" className="round settings-x" aria-label={s.close} onClick={() => { setShowSettings(false); gearRef.current?.focus(); }}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="settings-lang">
              <span className="gate-label" id="vlang-label">{s.language}</span>
              <div className="lang-chips" role="group" aria-labelledby="vlang-label">
                {Object.entries(LANGS).map(([code, v]) => (
                  <button key={code} type="button" lang={code} aria-pressed={lang === code}
                    className={lang === code ? 'lang-chip on' : 'lang-chip'} onClick={() => onLang(code)}>
                    {v.langName}
                  </button>
                ))}
              </div>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={useLocation}
                onChange={async (e) => {
                  setUseLocation(e.target.checked);
                  await setMeta('useLocation', e.target.checked);
                }}
              />
              {s.locationConsent}
            </label>
            <p className="hint">{s.quickExitTip}</p>
            <RecoverySettings s={s} decoy={decoy} onBusy={settingsBusy} />
          </section>
        )}

        {/* Never in emergency-PIN mode: a running SOS there would give the empty Mela away. */}
        {!decoy && <SosBanner s={s} />}
        <div key={tab} className="screen-in">
        {sosNotice && !decoy && (
          <section className="card sos-check" role="status">
            <h2>{s.sosCheckTitle}</h2>
            <p>{(sosNotice.delivered ? s.sosCheckSent : s.sosCheckQueued).replace('{time}',
              new Date(sosNotice.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))}</p>
            <div className="sos-check-actions">
              <button type="button" className="primary" onClick={clearSosNotice}>{s.sosCheckSafe}</button>
              <a className="sos-call" href="tel:991">{s.sosCheckCall}</a>
            </div>
          </section>
        )}
        {tab === 'records' && <Records {...shared} items={items} setItems={setItems} useLocation={useLocation} unlocked={filesUnlocked} onUnlock={() => setFilesUnlocked(true)} onBusy={recordsBusy} onCaptureBusy={reportBusy} onSos={sos} />}
        {tab === 'report' && <Report {...shared} items={items} setItems={setItems} useLocation={useLocation} onCaptureBusy={reportBusy} />}
        {tab === 'route' && <Route {...shared} onKeepAwake={routeAwake} />}
        {tab === 'trip' && <SafeTrip {...shared} />}
        {tab === 'help' && <Help {...shared} />}
        </div>
      </main>

      <nav className="tabs" aria-label="Mela">
        <span className="side-brand" aria-hidden="true"><Logo size={40} /><span className="wordmark">Mela</span></span>
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            className={tab === x.id ? 'tab on' : 'tab'}
            aria-current={tab === x.id ? 'page' : undefined}
            onClick={() => {
              setTab(x.id);
              setShowSettings(false);
              if (x.id !== 'records') setFilesUnlocked(false); // leaving Records hides the files again
            }}
          >
            <Icon name={x.icon} size={24} />
            <span>{s[x.label]}</span>
          </button>
        ))}
      </nav>

      {/* In <body>, above every pop-up (pop-ups also live in <body>), so nothing can cover the PIN check. */}
      {toast && createPortal(<p className="toast" role="status">{toast}</p>, document.body)}

      {relock && createPortal(
        <Relock
          s={s}
          decoy={decoy}
          onOk={() => { lastPin.current = Date.now(); setRelock(false); }}
          onExit={onExit}
        />,
        document.body,
      )}
    </div>
  );
}
