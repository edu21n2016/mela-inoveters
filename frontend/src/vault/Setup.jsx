import { useState } from 'react';
import { t } from '../i18n/strings.js';
import { formatCode, setupPins, validPin } from '../lib/pin.js';
import PinField from '../ui/PinField.jsx';

// First time: PIN, PIN again, emergency PIN. Then the recovery code, shown once.
// The emergency PIN is required: it is her way out if someone forces her to open Mela.
export default function Setup({ lang, onDone, onCancel, onKeepAwake }) {
  const s = t(lang);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [sosPin, setSosPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { key, code } after setup

  const typing = (set) => (v) => {
    set(v);
    setError('');
  };
  const pinsMatch = validPin(pin) && pin === pin2;
  const sosClash = sosPin.length >= 4 && sosPin === pin;
  const sosOk = validPin(sosPin) && validPin(pin) && !sosClash;

  async function submit(e) {
    e.preventDefault();
    if (!validPin(pin)) return setError(s.pinRule);
    if (pin !== pin2) return setError(s.pinMismatch);
    if (!validPin(sosPin)) return setError(s.sosNeeded);
    if (sosPin === pin) return setError(s.sosSame);
    setBusy(true);
    try {
      const res = await setupPins(pin, sosPin);
      onKeepAwake?.(true); // no auto-lock while she writes the code down
      setResult(res);
    } catch {
      setError(s.setupFailed);
      setBusy(false);
    }
  }

  if (result) {
    return (
      <main className="gate">
        <header className="gate-head">
          <h1>{s.codeTitle}</h1>
          <p>{s.codeText}</p>
        </header>
        <div className="card">
          {/* Big, in groups of 4, easy to copy onto paper. No copy button: the clipboard is easy to read later. */}
          <p className="code" aria-label={result.code.split('').join(' ')}>
            {formatCode(result.code)}
          </p>
          <ul className="points">
            <li>{s.codeKeep}</li>
            <li>{s.codeOnce}</li>
            <li>{s.codeHowTo}</li>
          </ul>
          <button
            type="button"
            className="primary"
            onClick={() => {
              onKeepAwake?.(false);
              onDone(result.key);
            }}
          >
            {s.codeDone}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="gate">
      <button type="button" className="close" onClick={onCancel} aria-label={s.exit}>
        ✕
      </button>
      <header className="gate-head">
        <h1>{s.setupTitle}</h1>
        <p>{s.setupIntro}</p>
      </header>

      {!window.isSecureContext && (
        <p className="error" role="alert">
          {s.needHttps}
        </p>
      )}

      <form className="card" onSubmit={submit} noValidate>
        <PinField id="pin" label={s.pin} value={pin} onChange={typing(setPin)} autoFocus />
        <PinField id="pin2" label={s.pinAgain} value={pin2} onChange={typing(setPin2)} ok={pinsMatch ? s.pinMatch : ''} />
        <p className="tip">{s.pinRemember}</p>

        <section className="sos-box" aria-labelledby="sos-title">
          <h2 id="sos-title">{s.sosPin}</h2>
          <p>{s.sosPinHelp}</p>
          <PinField id="sos" label={s.sosPin} value={sosPin} onChange={typing(setSosPin)} ok={sosOk ? s.sosPinOk : ''} />
          {sosClash && (
            <p className="error" role="alert">
              {s.sosSame}
            </p>
          )}
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {s.start}
        </button>
      </form>
    </main>
  );
}
