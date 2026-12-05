import { useEffect, useRef, useState } from 'react';
import { onSosChange, stopSos } from '../lib/sos.js';
import { checkPin } from '../lib/pin.js';
import { SHORT_CODE, SHORT_CODE_DIAL, SHORT_CODE_LIVE } from '../lib/numbers.js';
import Icon from './Icon.jsx';
import { dialogFocus } from './dialogFocus.js';

const HOLD_MS = 3000; // must be held, so a pocket tap never starts it

// The emergency block at the top of Home, for when she CANNOT SPEAK: nobody answers,
// it records and sends by itself. Hold for SOS, and below it the short code that does
// the same from any phone. (Calling to talk to a person is in Help: "Call and speak".)
export function Emergency({ s, onSos }) {
  return (
    <section className="sos-card" aria-labelledby="cant-speak">
      <div className="cant-speak">
        <h2 id="cant-speak">{s.cantSpeakHead}</h2>
        <p>{s.cantSpeakSub}</p>
      </div>
      <SosHold s={s} onTrigger={onSos} />
      {SHORT_CODE_LIVE ? (
        <a className="code-note" href={`tel:${SHORT_CODE_DIAL}`}>
          <span className="code-badge"><Icon name="phone" size={18} /> {SHORT_CODE}</span>
          <span>{s.sosCodeNote.replace(/\{code\}/g, SHORT_CODE)}</span>
        </a>
      ) : (
        <p className="code-note soon">
          <span className="code-badge"><Icon name="phone" size={18} /> {SHORT_CODE}</span>
          <span><span className="soon-chip">{s.comingSoon}</span> {s.sosCodeNote.replace(/\{code\}/g, SHORT_CODE)}</span>
        </p>
      )}
    </section>
  );
}

// Hold for 3 seconds → onTrigger(). A ring fills while she holds; letting go early cancels.
// Same robust press handling as the calculator's + key (touch, mouse, keyboard).
function SosHold({ s, onTrigger }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);

  const start = () => {
    if (timer.current) return;
    setHolding(true);
    navigator.vibrate?.(30);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      navigator.vibrate?.([80, 60, 80]);
      onTrigger();
    }, HOLD_MS);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="sos-top">
      <button
        type="button"
        className={holding ? 'sos-hold holding' : 'sos-hold'}
        aria-label={s.sosTitle}
        onPointerDown={start}
        onPointerUp={cancel}
        onTouchEnd={cancel}
        onPointerLeave={(e) => e.pointerType === 'mouse' && cancel()}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } }}
        onKeyUp={(e) => (e.key === 'Enter' || e.key === ' ') && cancel()}
      >
        <span className="sos-ring" style={{ '--hold': `${HOLD_MS}ms` }} aria-hidden="true" />
        <span className="sos-core"><Icon name="mic" size={30} /><strong>SOS</strong></span>
      </button>
      <div className="sos-text">
        <h2>{holding ? s.sosHolding : s.sosTitle}</h2>
        <p className="hint">{s.sosHint}</p>
      </div>
    </div>
  );
}

// Shown inside Mela while an SOS recording runs (she may open Mela again before it ends).
// Stop → choose: send now, keep recording, or don't send (needs her PIN, so an abuser
// who grabs the phone cannot cancel the SOS).
export function SosBanner({ s }) {
  const [sos, setSos] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [asking, setAsking] = useState(null); // null | 'choose' | 'pin'
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => onSosChange((x) => { setSos(x); if (!x) setAsking(null); }), []);
  useEffect(() => {
    if (!sos) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sos]);
  if (!sos) return null;

  const left = Math.max(0, sos.endsAt - now);
  const t = `${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')}`;

  async function confirmDontSend(e) {
    e.preventDefault();
    const res = await checkPin(pin);
    setPin('');
    if (res.mode === 'vault') { stopSos({ send: false }); return; }
    // Wrong PIN — or the emergency PIN, which must never cancel an SOS.
    setError(s.wrongPin);
  }

  return (
    <>
      <div className="sos-banner" role="status">
        <span className="rec-dot" aria-hidden="true" />
        <span>{s.sosActive.replace('{t}', t)}</span>
        <button type="button" onClick={() => setAsking('choose')}>{s.sosStopBtn}</button>
      </div>

      {asking && (
        <div className="sheet-backdrop" role="dialog" ref={dialogFocus} aria-modal="true" aria-labelledby="sos-stop">
          {asking === 'choose' ? (
            <div className="sheet glass">
              <span className="rec-big" aria-hidden="true"><span className="rec-dot" /></span>
              <h2 id="sos-stop">{s.sosStopTitle}</h2>
              <p className="hint">{s.sosStopText}</p>
              <div className="stack">
                <button type="button" className="primary" onClick={() => stopSos({ send: true })}>{s.sosSendNow}</button>
                <button type="button" onClick={() => setAsking(null)}>{s.sosKeepRecording}</button>
                <button type="button" className="danger" onClick={() => { setAsking('pin'); setError(''); }}>{s.sosDontSend}</button>
              </div>
            </div>
          ) : (
            <form className="sheet glass" onSubmit={confirmDontSend}>
              <h2 id="sos-stop">{s.sosDontSendTitle}</h2>
              <p className="hint">{s.sosDontSendText}</p>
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
                <button type="button" onClick={() => setAsking('choose')}>{s.back}</button>
                <button type="submit" className="danger" disabled={pin.length < 4}>{s.sosDontSend}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
