import { useEffect, useState } from 'react';
import { initialState, press } from './calc.js';

// Rows of keys, as on a phone calculator.
const KEYS = [
  ['C', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '⌫', '='],
];

const KEY_KIND = (k) =>
  ['÷', '×', '−', '+', '='].includes(k) ? 'op' : ['C', '±', '%'].includes(k) ? 'fn' : 'num';

const LABELS = { '⌫': 'Delete', '±': 'Plus or minus', '−': 'Minus', '×': 'Times', '÷': 'Divide' };

// Keyboard keys → calculator keys, so it also works on a laptop.
const KEYBOARD = {
  '+': '+', '-': '−', '*': '×', '/': '÷', '%': '%', '.': '.', ',': '.',
  Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', Delete: 'C',
};

export default function Calculator() {
  const [state, setState] = useState(initialState);
  const tap = (key) => setState((s) => press(s, key));

  useEffect(() => {
    const onKey = (e) => {
      const key = /^[0-9]$/.test(e.key) ? e.key : KEYBOARD[e.key];
      if (!key) return;
      e.preventDefault();
      tap(key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const main = state.result ?? (state.expr || '0');
  const sizeClass = main.length > 9 ? (main.length > 12 ? 'calc-display--xs' : 'calc-display--sm') : '';

  return (
    <main className="calc" aria-label="Calculator">
      <div className="calc-screen">
        <p className="calc-expr">{state.prev || '\u00a0'}</p>
        <output className={`calc-display ${sizeClass}`} aria-live="polite">
          {main}
        </output>
      </div>
      <div className="calc-keys">
        {KEYS.flat().map((k) => (
          <button
            key={k}
            type="button"
            className={`calc-key calc-key--${KEY_KIND(k)}`}
            aria-label={LABELS[k] ?? k}
            onClick={() => tap(k)}
          >
            {k}
          </button>
        ))}
      </div>
    </main>
  );
}
