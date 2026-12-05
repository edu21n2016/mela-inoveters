// Demo site only (VITE_DEMO=1): a one-time note for hackathon judges on how to open Mela.
// It is loaded only in the demo build, so a real release never contains this text.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../ui/Icon.jsx';
import { dialogFocus } from '../ui/dialogFocus.js';

const KEY = 'mela-judge-note-seen';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export default function JudgeNote() {
  const [open, setOpen] = useState(() => !seen());
  if (!open) return null;
  const close = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: shows again next time */ } setOpen(false); };

  return createPortal(
    <div className="sheet-backdrop center" role="dialog" aria-modal="true" aria-labelledby="judge-title" ref={dialogFocus}
      onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet glass judge-sheet">
        <div className="settings-head">
          <h2 id="judge-title">For judges: how to try Mela</h2>
          <button type="button" className="round settings-x" aria-label="Close" onClick={close}><Icon name="close" size={20} /></button>
        </div>
        <p>Mela hides inside this working calculator, so it looks ordinary on her phone.</p>
        <ol className="judge-steps">
          <li><strong>First time:</strong> tap <b>+</b> three times, then <b>=</b>. Set your PIN and an emergency PIN.</li>
          <li><strong>To open it later:</strong> tap <b>+</b> three times. When the small grey line shows <b>No.</b>, type your PIN, then press <b>=</b>.</li>
          <li><strong>Try Check-in</strong> with your own phone number as the contact. For this demo we added <b>5 min (test)</b>, so the SMS arrives in about 5 minutes. A normal Check-in starts at 30 minutes.</li>
          <li><strong>To hide Mela:</strong> tap the orange ✕ or shake the phone. You are back on the calculator.</li>
        </ol>
        <p className="hint">This note is only on the demo site. A real user never sees it.</p>
        <button type="button" className="primary wide-btn" onClick={close}>Got it</button>
      </div>
    </div>,
    document.body,
  );
}
