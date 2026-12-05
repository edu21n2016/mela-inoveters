import { useState } from 'react';
import { checkPin } from '../lib/pin.js';
import { sendDuressAlert } from '../lib/alerts.js';
import Logo from './Logo.jsx';
import { dialogFocus } from './dialogFocus.js';

// Asks for the PIN before something private or final: opening files, deleting a file,
// deleting everything. The emergency PIN sends the silent alert and looks exactly like
// a wrong PIN, so nobody watching learns anything.
// In emergency-PIN (decoy) mode the emergency PIN works here like a right PIN, so the empty
// Mela behaves normally for whoever was given that PIN.
export default function PinSheet({ s, decoy = false, onCancel, onOk, title = s.filesLocked, text = s.filesLockedText, okLabel = s.openFiles, danger = false }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    const typed = pin;
    const res = await checkPin(typed);
    setPin('');
    if (res.mode === 'vault') return onOk(typed); // a few callers need the PIN itself (new recovery code)
    if (res.mode === 'duress') {
      if (decoy) return onOk(typed);
      sendDuressAlert('duress_pin_files');
    }
    setError(s.wrongPin);
  }

  return (
    <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="pin-title">
      <form className="sheet glass" onSubmit={submit}>
        <Logo size={76} className="sheet-logo" />
        <h2 id="pin-title">{title}</h2>
        <p className="hint">{text}</p>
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
          <button type="button" onClick={onCancel}>{s.cancel}</button>
          <button type="submit" className={danger ? 'danger' : 'primary'} disabled={pin.length < 4}>{okLabel}</button>
        </div>
      </form>
    </div>
  );
}

