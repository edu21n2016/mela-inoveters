import { useEffect, useRef, useState } from 'react';
import { initialState, press } from './calc.js';

const HOLD_MS = 1000; // hold + for 1 second
const TAPS_MS = 1200; // or tap + three times within 1.2 seconds
const PIN_HINT = 'No.'; // grey hint in PIN mode; to anyone else it means nothing

const KEYS = [
  ['C', '⌫', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['±', '0', '.', '='],
];

const kind = (k) => (/[0-9.±]/.test(k) ? 'num' : ['C', '⌫', '%'].includes(k) ? 'fn' : 'op');

const LABELS = {
  C: 'clear', '⌫': 'delete', '%': 'percent', '÷': 'divide', '×': 'multiply',
  '−': 'minus', '+': 'plus', '±': 'plus minus', '=': 'equals', '.': 'point',
};

// Laptop keyboard → calculator key.
const KEYBOARD = {
  '+': '+', '-': '−', '*': '×', x: '×', '/': '÷', '%': '%', '.': '.', ',': '.',
  Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C',
};
const keyFor = (e) => (/^[0-9]$/.test(e.key) ? e.key : KEYBOARD[e.key]);

// Development only: explains in the console (F12) why the hidden entry did or did not open.
const devLog = (msg) => import.meta.env.DEV && console.info(`[dev] ${msg}`);

// A real calculator with a secret way in:
// hold + for 1 s (or tap + three times) → grey line shows "No." → type the PIN → press =.
// Whatever happens, the digits disappear afterwards, and nothing on screen mentions Mela.
export default function Calculator({ onSecret }) {
  const [state, setState] = useState(initialState);
  const [pinMode, setPinMode] = useState(false);
  const [pinShown, setPinShown] = useState('');
  const [holding, setHolding] = useState(false);

  const pinRef = useRef({ on: false, digits: '' });
  const holdTimer = useRef(null);
  const holdFired = useRef(false);
  const taps = useRef([]);

  const setPin = (on, digits = '') => {
    pinRef.current = { on, digits };
    setPinMode(on);
    setPinShown(digits);
  };

  const enterPinMode = () => {
    devLog('PIN mode: type the PIN, then press =');
    navigator.vibrate?.(20);
    setState(initialState);
    setPin(true);
  };

  async function tap(k) {
    const pin = pinRef.current;
    if (pin.on) {
      if (/^[0-9]$/.test(k)) return setPin(true, (pin.digits + k).slice(0, 16));
      if (k === '⌫') return setPin(true, pin.digits.slice(0, -1));
      setPin(false);
      if (k === '=') {
        await onSecret(pin.digits);
        return setState(initialState);
      }
      if (k === 'C') return setState(initialState);
      // any other key: quietly leave PIN mode and act normally
    }
    setState((s) => press(s, k));
  }

  // Tapping + three times quickly also opens PIN mode (touchpads can't "hold").
  function plusTap() {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < TAPS_MS), now];
    if (taps.current.length >= 3) {
      taps.current = [];
      return enterPinMode();
    }
    return tapRef.current('+');
  }

  const holdStart = () => {
    setHolding(true);
    holdFired.current = false;
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      holdFired.current = true;
      enterPinMode();
    }, HOLD_MS);
  };
  const holdEnd = () => {
    clearTimeout(holdTimer.current);
    setHolding(false);
  };

  const tapRef = useRef(tap);
  tapRef.current = tap;

  // Keyboard: holding the + key for 1 s works like holding the + button.
  useEffect(() => {
    const down = (e) => {
      const k = keyFor(e);
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (k === '+') {
        if (!e.repeat) holdStart();
        return;
      }
      tapRef.current(k);
    };
    const up = (e) => {
      if (keyFor(e) !== '+') return;
      e.preventDefault();
      holdEnd();
      if (!holdFired.current) plusTap();
      holdFired.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Phones fire "pointercancel" during a long touch; that does not mean the finger lifted,
  // so the hold is only stopped on pointerup / touchend (or a mouse leaving the key).
  const plusProps = {
    onPointerDown: holdStart,
    onPointerUp: holdEnd,
    onTouchEnd: holdEnd,
    onPointerLeave: (e) => e.pointerType === 'mouse' && holdEnd(),
    onContextMenu: (e) => e.preventDefault(),
    onClick: () => {
      if (holdFired.current) {
        holdFired.current = false;
        return; // the hold already acted
      }
      plusTap();
    },
  };

  const main = pinMode ? pinShown || '0' : state.result ?? (state.expr || '0');
  const size = main.length > 12 ? 'calc-display--xs' : main.length > 9 ? 'calc-display--sm' : '';

  return (
    <main className="calc" aria-label="Calculator">
      <div className="calc-screen">
        <p className="calc-expr">{pinMode ? PIN_HINT : state.prev || ' '}</p>
        <output className={`calc-display ${size}`} aria-live={pinMode ? 'off' : 'polite'}>
          {main}
        </output>
      </div>
      <div className="calc-keys">
        {KEYS.flat().map((k) => (
          <button
            key={k}
            type="button"
            className={`calc-key calc-key--${kind(k)}${k === '+' && holding ? ' holding' : ''}`}
            aria-label={LABELS[k] ?? k}
            {...(k === '+' ? plusProps : { onClick: () => tap(k) })}
          >
            {k}
          </button>
        ))}
      </div>
    </main>
  );
}
