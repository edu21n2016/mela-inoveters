import { useEffect, useState } from 'react';
import { checkPin } from '../lib/pin.js';
import { sendDuressAlert } from '../lib/alerts.js';
import Logo from '../ui/Logo.jsx';
import { dialogFocus } from '../ui/dialogFocus.js';

const GRACE_S = 30; // no PIN within 30 seconds → back to the calculator

// The PIN check in the middle (every 3 minutes). Everything behind is blurred away.
// Right PIN → continue. Emergency PIN → silent alert, back to the calculator.
// In emergency-PIN (decoy) mode the emergency PIN is the one he was given: it must simply continue,
// or the empty Mela would give itself away. The alert already went out when it was first typed.
export default function Relock({ s, decoy = false, onOk, onExit }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [left, setLeft] = useState(GRACE_S);

  useEffect(() => {
    const t = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) onExit();
  }, [left, onExit]);

  async function submit(e) {
    e.preventDefault();
    const res = await checkPin(pin);
    setPin('');
    if (res.mode === 'vault') return onOk();
    if (res.mode === 'duress') {
      if (decoy) return onOk();
      sendDuressAlert('duress_pin_recheck');
      return onExit();
    }
    setError(s.wrongPin);
  }

  return (
    <div className="relock" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="relock-title">
      <form className="sheet glass" onSubmit={submit}>
        <Logo size={84} className="sheet-logo" />
        <h2 id="relock-title">{s.relockTitle}</h2>
        <p className="hint">{s.relockText.replace('{n}', Math.max(0, left))}</p>
        <input
          className="pin-input"
          type="text" autoCorrect="off" autoCapitalize="off" spellCheck={false}
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          aria-label={s.pin}
          value={pin}
          onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }}
          autoFocus
        />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button type="button" onClick={onExit}>{s.exit}</button>
          <button type="submit" className="primary" disabled={pin.length < 4}>{s.continueBtn}</button>
        </div>
      </form>
    </div>
  );
}
