import { useEffect, useRef, useState } from 'react';
import {
  initialCalc, pressDigit, pressOp, pressEquals, pressPercent, pressSign, pressBackspace, pressClear, expression, typePin,
} from './calc.js';

const LONG_PRESS_MS = 1000; // hold + for 1 second
const TRIPLE_TAP_MS = 1200; // or tap + three times within 1.2 seconds
const PIN_PROMPT = 'No.'; // small gray hint in PIN mode: "enter your number"

const KEYS = [
  ['C', '⌫', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['±', '0', '.', '='],
];

// Development-only hints in the browser console (F12). Removed from the real app build.
const devLog = (msg) => import.meta.env.DEV && console.info(`[Mela dev] ${msg}`);

// Laptop keyboard → calculator key.
const KEYBOARD = {
  '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
  '.': '.', ',': '.', '+': '+', '-': '−', '*': '×', x: '×', X: '×', '/': '÷', '%': '%',
  Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C',
};

const keyKind = (k) => (/[0-9.±]/.test(k) ? 'num' : ['C', '⌫', '%'].includes(k) ? 'fn' : 'op');

const LABELS = { C: 'clear', '⌫': 'delete', '%': 'percent', '÷': 'divide', '×': 'multiply', '−': 'minus', '+': 'plus', '±': 'plus minus', '=': 'equals', '.': 'point' };

// A real, working calculator. Secret entry (SRS FR-1.2, FR-1.5, FR-1.7):
// hold + (button or keyboard key) for 1 s, OR tap + three times quickly → gray line shows "No." →
// type PIN (kept as text, so 0123 keeps its 0) → press = → onSecret(pin).
// Forgot PIN: the same, but type the 16-digit recovery code instead of the PIN.
// A wrong PIN clears the screen to 0, like pressing C, so the digits never stay visible.
export default function Calculator({ onSecret }) {
  const [calc, setCalc] = useState(initialCalc);
  const secret = useRef(false); // in PIN mode? (ref, read by event handlers)
  const [pinMode, setPinMode] = useState(false); // same, for drawing the "No." hint
  const timer = useRef(null);
  const longFired = useRef(false);
  const [holding, setHolding] = useState(false); // + stays golden while the finger is down

  // PIN mode feedback: display clears to 0, gray line shows "No.", tiny key-click vibration.
  const pin = useRef(''); // digits typed in PIN mode (text, not a number)
  const setSecret = (on) => {
    secret.current = on;
    pin.current = '';
    setPinMode(on);
  };
  const enterSecret = () => {
    devLog('PIN mode: type the PIN, then press = (or Enter)');
    setSecret(true);
    navigator.vibrate?.(20);
    setCalc(initialCalc);
  };

  // Second way in, for touchpads (tap-to-click cannot "hold"): tap + three times within 1.2 s.
  const taps = useRef([]);
  function plusTap() {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < TRIPLE_TAP_MS), now];
    if (taps.current.length >= 3) {
      taps.current = [];
      devLog('+ tapped 3 times → PIN mode ("No.")');
      return enterSecret();
    }
    return pressRef.current('+');
  }

  const pressStart = useRef(0);
  const startPress = () => {
    pressStart.current = Date.now();
    setHolding(true);
    longFired.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      longFired.current = true; // only a real long press skips the click that follows it
      enterSecret();
    }, LONG_PRESS_MS);
  };
  const cancelPress = () => {
    if (!longFired.current && pressStart.current) {
      devLog(`+ released after ${Date.now() - pressStart.current} ms (hold needs ${LONG_PRESS_MS} ms, or tap + 3 times)`);
    }
    pressStart.current = 0;
    clearTimeout(timer.current);
    setHolding(false);
  };

  async function press(k) {
    if (secret.current) {
      if (/[0-9]/.test(k) || k === '⌫') { // ⌫ fixes a typo
        pin.current = typePin(pin.current, k);
        return setCalc({ ...initialCalc, display: pin.current || '0', fresh: !pin.current });
      }
      const typed = pin.current;
      setSecret(false);
      if (k === '=') {
        await onSecret(typed);
        return setCalc(initialCalc); // opened, or wrong: either way the digits disappear
      }
      if (k === 'C') return setCalc(initialCalc);
      // any other key: silently leave PIN mode and behave normally
    }
    setCalc((s) => {
      if (/[0-9.]/.test(k)) return pressDigit(s, k);
      if (k === '=') return pressEquals(s);
      if (k === 'C') return pressClear();
      if (k === '⌫') return pressBackspace(s);
      if (k === '%') return pressPercent(s);
      if (k === '±') return pressSign(s);
      return pressOp(s, k);
    });
  }

  // Long-press detection that works on every phone:
  // - Phones often fire "pointercancel" in the middle of a long touch (the browser is deciding
  //   whether to show a menu). That does NOT mean the finger was lifted, so we ignore it.
  // - The timer is stopped only when the finger is really lifted (pointerup / touchend),
  //   or when a mouse leaves the key.
  // - Screen readers' "double-tap and hold" sends the same touch events, so it also takes 1 s.
  // Keyboard support (laptops). Holding the + key for 1 s works like holding the + button:
  // the first keydown starts the timer, key-repeat is ignored, a short press adds normally.
  const pressRef = useRef(press);
  pressRef.current = press;
  useEffect(() => {
    const down = (e) => {
      const k = KEYBOARD[e.key];
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); // stop Enter from also "clicking" the focused button
      if (k === '+') {
        if (!e.repeat) startPress();
        return;
      }
      pressRef.current(k);
    };
    const up = (e) => {
      if (KEYBOARD[e.key] !== '+') return;
      e.preventDefault();
      const wasLong = longFired.current;
      cancelPress();
      if (!wasLong) plusTap();
      longFired.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const plusHandlers = {
    onPointerDown: startPress,
    onPointerUp: cancelPress,
    onTouchEnd: cancelPress,
    onPointerLeave: (e) => e.pointerType === 'mouse' && cancelPress(),
    onContextMenu: (e) => e.preventDefault(), // no "copy/share" menu on the key
    onClick: () => {
      if (longFired.current) {
        longFired.current = false;
        return; // the long press already acted; don't also add
      }
      plusTap();
    },
  };

  return (
    <main className="calc" aria-label="Calculator">
      <div className="calc-screen">
        <p className="calc-expr" aria-live="polite">{pinMode ? PIN_PROMPT : expression(calc) || ' '}</p>
        <output className="calc-display" aria-live={pinMode ? 'off' : 'polite'}>{calc.display}</output>
      </div>
      <div className="calc-keys">
        {KEYS.flat().map((k) => (
          <button
            key={k}
            type="button"
            className={`key ${keyKind(k)}${k === '+' && holding ? ' holding' : ''}`}
            aria-label={LABELS[k] || k}
            {...(k === '+' ? plusHandlers : { onClick: () => press(k) })}
          >
            {k}
          </button>
        ))}
      </div>
    </main>
  );
}
