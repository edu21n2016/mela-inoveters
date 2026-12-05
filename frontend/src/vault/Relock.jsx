import { useEffect, useState } from 'react';
import { sendDuressAlert } from '../lib/alerts.js';
import { checkPin } from '../lib/pin.js';
import { dialogFocus } from '../ui/dialogFocus.js';
import Logo from '../ui/Logo.jsx';
import PinField from '../ui/PinField.jsx';

const GRACE_S = 30; // no PIN within 30 seconds → back to the calculator

// The PIN check every 3 minutes: if someone else picks up the phone, they meet the PIN, not her data.
// Everything behind is hidden. Right PIN → continue. Emergency PIN → silent alert, back to the calculator.
// In emergency-PIN (decoy) mode that PIN is the one he was given: it must simply continue.
export default function Relock({ s, decoy = false, onOk, onExit }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [left, setLeft] = useState(GRACE_S);

  useEffect(() => {
    const timer = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (left <= 0) onExit();
  }, [left, onExit]);

  async function submit(e) {
    e.preventDefault();
    const res = await checkPin(pin);
    setPin('');
    if (res.mode === 'vault') return onOk();
    if (res.mode === 'sos') {
      if (decoy) return onOk();
      sendDuressAlert('duress_pin_recheck');
      return onExit();
    }
    setError(s.wrongPin);
  }

  return (
    <div className="relock" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="relock-title">
      <form className="sheet" onSubmit={submit}>
        <Logo size={64} />
        <h2 id="relock-title">{s.relockTitle}</h2>
        <p className="hint">{s.relockText.replace('{n}', Math.max(0, left))}</p>
        <PinField
          id="relock-pin"
          label={s.pin}
          hideLabel
          autoFocus
          value={pin}
          onChange={(v) => {
            setPin(v);
            setError('');
          }}
        />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row">
          <button type="button" className="btn" onClick={onExit}>
            {s.exit}
          </button>
          <button type="submit" className="primary" disabled={pin.length < 4}>
            {s.continueBtn}
          </button>
        </div>
      </form>
    </div>
  );
}
