// Demo site only (VITE_DEMO=1): how hackathon judges open Mela, with our logo.
// It is loaded only in the demo build, so a real release never contains this text or the logo
// on the calculator. Opens by itself the first time; after that a small "For judges" button opens it.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../ui/Icon.jsx';
import Logo from '../ui/Logo.jsx';
import { dialogFocus } from '../ui/dialogFocus.js';

const KEY = 'mela-judge-note-seen';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export default function JudgeNote() {
  const [open, setOpen] = useState(() => !seen());
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: shows again next time */ } setOpen(false); };

  if (!open) {
    return createPortal(
      <button type="button" className="judge-pill" onClick={() => setOpen(true)}>
        <Logo size={22} /> For judges
      </button>,
      document.body,
    );
  }

  return createPortal(
    <div className="sheet-backdrop center" role="dialog" aria-modal="true" aria-labelledby="judge-title" ref={dialogFocus}
      onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet glass judge-sheet">
        <div className="judge-head">
          <span className="judge-brand"><Logo size={40} /><span><b className="wordmark">Mela</b><small>Women's safety, hidden in a calculator</small></span></span>
          <button type="button" className="round settings-x" aria-label="Close" onClick={close}><Icon name="close" size={20} /></button>
        </div>
        <h2 id="judge-title">For judges: how to open Mela</h2>
        <ol className="judge-steps">
          <li>
            <strong>Create your account</strong>
            <span>Tap <kbd>+</kbd> three times, then <kbd>=</kbd>. Choose a PIN and an emergency PIN.</span>
          </li>
          <li>
            <strong>Open Mela</strong>
            <span>Tap <kbd>+</kbd> three times. When the small grey line shows <kbd>No.</kbd>, type your PIN and press <kbd>=</kbd>.</span>
          </li>
          <li>
            <strong>Emergency PIN</strong>
            <span>Type it instead of your PIN: a simple period tracker (My Cycle) opens, and a silent alert goes out.</span>
          </li>
          <li>
            <strong>Try Check-in</strong>
            <span>Add your own phone number as the contact and pick <b>5 min (test)</b>: the SMS arrives in about 5 minutes.</span>
          </li>
          <li>
            <strong>Hide Mela</strong>
            <span>Tap ✕ or shake the phone: you are back on the calculator.</span>
          </li>
        </ol>
        <p className="hint">Only on this demo site. In the real app the calculator shows nothing about Mela.</p>
        <button type="button" className="primary wide-btn" onClick={close}>Got it</button>
      </div>
    </div>,
    document.body,
  );
}
