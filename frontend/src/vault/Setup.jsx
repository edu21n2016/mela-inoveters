import { useState } from 'react';
import { LANGS, t } from '../i18n/strings.js';
import { setMeta } from '../lib/db.js';
import { deviceId } from '../lib/device.js';
import { askMotionPermission } from '../lib/motion.js';
import { setupPins, validPin } from '../lib/pin.js';
import Icon from '../ui/Icon.jsx';
import PinField from '../ui/PinField.jsx';
import RecoveryCode from '../ui/RecoveryCode.jsx';

// First time: language, PIN, PIN again, emergency PIN, location consent.
// The emergency PIN is required: it is her way out if someone forces her to open Mela.
// Then step 2: the recovery code, shown once.
export default function Setup({ lang, onLang, onKeepAwake, onDone, onCancel }) {
  const s = t(lang);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [duress, setDuress] = useState('');
  const [useLocation, setUseLocation] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // { key, code } once the PINs are saved

  const typing = (set) => (v) => {
    set(v);
    setError('');
  };
  const pinsMatch = pin2.length >= 4 && pin === pin2;
  const duressClash = duress.length >= 4 && duress === pin;
  const duressOk = validPin(duress) && validPin(pin) && !duressClash;

  async function submit(e) {
    e.preventDefault();
    askMotionPermission(); // must run inside the tap, before any await (iPhone rule)
    if (!validPin(pin)) return setError(s.pinRule);
    if (pin !== pin2) return setError(s.pinMismatch);
    if (!validPin(duress)) return setError(s.duressNeeded);
    if (duress === pin) return setError(s.duressSame);
    setBusy(true);
    try {
      const res = await setupPins(pin, duress);
      await setMeta('useLocation', useLocation);
      await deviceId(); // made now, so every alert and report carries it
      onKeepAwake?.(true); // no auto-lock while she writes the recovery code down
      setDone(res);
    } catch {
      setError(s.setupFailed);
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="gate">
        <main className="gate-main">
          <header className="gate-head">
            <span className="gate-arch">
              <Icon name="lock" size={30} />
            </span>
            <h1>{s.recTitle}</h1>
            <p>{s.recText}</p>
          </header>
          <div className="gate-card rec-step">
            <RecoveryCode s={s} code={done.code} />
            <button type="button" className="primary gate-go" onClick={() => onDone(done.key)}>
              {s.recDone}
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="gate">
      <main className="gate-main">
        <button type="button" className="round-btn gate-x" onClick={onCancel} aria-label={s.exit}>
          <Icon name="close" size={20} />
        </button>
        <header className="gate-head">
          <span className="gate-arch">
            <Icon name="shield" size={30} />
          </span>
          <h1>{s.setupTitle}</h1>
          <p>{s.setupIntro}</p>
        </header>

        {!window.isSecureContext && (
          <p className="error" role="alert">
            {s.needHttps}
          </p>
        )}

        <form onSubmit={submit} className="gate-card form" noValidate>
          <div className="gate-block">
            <span className="gate-label" id="lang-label">
              {s.language}
            </span>
            <div className="lang-chips" role="group" aria-labelledby="lang-label">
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

          <PinField id="pin" label={s.pin} value={pin} onChange={typing(setPin)} />
          <PinField id="pin2" label={s.pinAgain} value={pin2} onChange={typing(setPin2)} ok={pinsMatch ? s.pinMatch : ''} />

          <div className="pin-tip" role="note">
            <Icon name="lock" size={20} />
            <p>{s.pinRemember}</p>
          </div>

          {/* Emergency PIN: always shown, right under the PIN, with what it is for. */}
          <section className="duress-box" aria-labelledby="duress-title">
            <div className="duress-head">
              <span className="duress-ico">
                <Icon name="warning" size={22} />
              </span>
              <h2 id="duress-title">{s.duressPin}</h2>
            </div>
            <p className="duress-what">{s.duressHelp}</p>
            <PinField
              id="duress"
              label={s.duressPin}
              hideLabel
              value={duress}
              onChange={typing(setDuress)}
              ok={duressOk ? s.duressOk : ''}
            />
            {duressClash && (
              <p className="error duress-err" role="alert">
                {s.duressSame}
              </p>
            )}
          </section>

          <label className="switch-row">
            <span>
              <Icon name="pin" size={20} /> {s.locationConsent}
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={useLocation}
              onChange={(e) => setUseLocation(e.target.checked)}
            />
          </label>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary gate-go" disabled={busy}>
            {s.start}
          </button>
        </form>
      </main>
    </div>
  );
}
