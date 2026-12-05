import { useState } from 'react';
import { sendDuressAlert } from '../lib/alerts.js';
import { checkPin } from '../lib/pin.js';
import { dialogFocus } from './dialogFocus.js';
import Logo from './Logo.jsx';
import PinField from './PinField.jsx';

// Asks for the PIN before something private or final: opening files, deleting, a new recovery code.
// The emergency PIN sends the silent alert and looks exactly like a wrong PIN, so nobody watching
// learns anything. In emergency-PIN (decoy) mode it works like a right PIN, so the empty Mela
// behaves normally for whoever was given that PIN.
export default function PinSheet({ s, decoy = false, title, text, okLabel, danger = false, onCancel, onOk }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const typed = pin;
    setBusy(true);
    const res = await checkPin(typed);
    setBusy(false);
    setPin('');
    if (res.mode === 'vault') return onOk(typed); // some callers need the PIN itself (new recovery code)
    if (res.mode === 'sos') {
      if (decoy) return onOk(typed);
      sendDuressAlert('duress_pin_files');
    }
    setError(s.wrongPin);
  }

  return (
    <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="pin-title">
      <form className="sheet" onSubmit={submit}>
        <Logo size={56} />
        <h2 id="pin-title">{title ?? s.filesLocked}</h2>
        <p className="hint">{text ?? s.filesLockedText}</p>
        <PinField
          id="sheet-pin"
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
          <button type="button" className="btn" onClick={onCancel}>
            {s.cancel}
          </button>
          <button type="submit" className={danger ? 'danger' : 'primary'} disabled={pin.length < 4 || busy}>
            {okLabel ?? s.openFiles}
          </button>
        </div>
      </form>
    </div>
  );
}
