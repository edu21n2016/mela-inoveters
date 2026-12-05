import { useState } from 'react';
import { t } from '../i18n/strings.js';
import { resetPin, validPin } from '../lib/pin.js';
import Icon from '../ui/Icon.jsx';
import PinField from '../ui/PinField.jsx';

// Forgot PIN. Opened from the calculator ONLY with the right recovery code (hold +, type the
// 16 digits, press =), so this page never shows that Mela exists to someone without it.
// She chooses a new PIN: the same vault, every file kept.
export default function Recover({ lang, code, onDone, onCancel }) {
  const s = t(lang);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const typing = (set) => (v) => {
    set(v);
    setError('');
  };

  async function submit(e) {
    e.preventDefault();
    if (!validPin(pin)) return setError(s.pinRule);
    if (pin !== pin2) return setError(s.pinMismatch);
    setBusy(true);
    const res = await resetPin(code, pin);
    setBusy(false);
    if (res.ok) return onDone(res.key);
    // A wait after too many tries shows the same words as a wrong code: someone watching
    // must not learn that there is a lock or how long it lasts.
    setError(res.why === 'sos' ? s.resetDuress : s.resetBadCode);
  }

  return (
    <div className="gate">
      <main className="gate-main">
        <button type="button" className="round-btn gate-x" onClick={onCancel} aria-label={s.exit}>
          <Icon name="close" size={20} />
        </button>
        <header className="gate-head">
          <span className="gate-arch">
            <Icon name="lock" size={30} />
          </span>
          <h1>{s.resetTitle}</h1>
          <p>{s.resetIntro}</p>
        </header>
        <form onSubmit={submit} className="gate-card form" noValidate>
          <PinField id="new-pin" label={s.newPin} value={pin} onChange={typing(setPin)} autoFocus />
          <PinField
            id="new-pin2"
            label={s.pinAgain}
            value={pin2}
            onChange={typing(setPin2)}
            ok={pin2.length >= 4 && pin === pin2 ? s.pinMatch : ''}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary with-icon gate-go" disabled={busy}>
            <Icon name="lock" size={20} /> {s.resetBtn}
          </button>
        </form>
      </main>
    </div>
  );
}
