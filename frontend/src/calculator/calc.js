// Pure calculator logic, with no UI and no secret features.
// The secret entry lives in Calculator.jsx so this stays a plain, testable calculator.

export const initialCalc = {
  display: '0', // big number on screen
  acc: null, // stored left operand
  op: null, // pending operator: + − × ÷
  fresh: true, // next digit starts a new number
  last: '', // finished sum shown after "=", e.g. "7 + 7 ="
};

const MAX_DIGITS = 12;

export function format(n) {
  if (!Number.isFinite(n)) return 'Error';
  // Round away floating-point noise (0.1 + 0.2 = 0.30000000000000004).
  const r = Math.round(n * 1e10) / 1e10;
  const s = String(r);
  return s.length > MAX_DIGITS + 2 ? r.toPrecision(MAX_DIGITS).replace(/\.?0+(e|$)/, '$1') : s;
}

function compute(a, op, b) {
  switch (op) {
    case '+': return a + b;
    case '−': return a - b;
    case '×': return a * b;
    case '÷': return b === 0 ? NaN : a / b;
    default: return b;
  }
}

// The small line above the big number, like a phone calculator: "7 + 7", or "7 + 7 =" after equals.
export function expression(s) {
  if (s.op != null && s.acc != null) return `${format(s.acc)} ${s.op}${s.fresh ? '' : ` ${s.display}`}`;
  return s.last;
}

export function pressDigit(s, d) {
  if (s.display === 'Error') s = initialCalc;
  if (s.fresh) return { ...s, display: d === '.' ? '0.' : d, fresh: false, last: '' };
  if (d === '.' && s.display.includes('.')) return s;
  if (s.display.replace(/[-.]/g, '').length >= MAX_DIGITS) return s;
  const display = s.display === '0' && d !== '.' ? d : s.display + d;
  return { ...s, display };
}

export function pressOp(s, op) {
  if (s.display === 'Error') return initialCalc;
  const cur = parseFloat(s.display);
  // Chain operations: 2 + 3 + → shows 5
  if (s.op && !s.fresh) {
    const result = compute(s.acc, s.op, cur);
    return { display: format(result), acc: result, op, fresh: true, last: '' };
  }
  return { ...s, acc: cur, op, fresh: true, last: '' };
}

export function pressEquals(s) {
  if (s.op == null || s.acc == null) return { ...s, fresh: true };
  const b = parseFloat(s.display);
  const result = compute(s.acc, s.op, b);
  return {
    display: format(result), acc: null, op: null, fresh: true,
    last: `${format(s.acc)} ${s.op} ${format(b)} =`,
  };
}

export function pressPercent(s) {
  const n = parseFloat(s.display) / 100;
  return { ...s, display: format(n), fresh: true };
}

export function pressSign(s) {
  if (s.display === '0' || s.display === 'Error') return s;
  const display = s.display.startsWith('-') ? s.display.slice(1) : '-' + s.display;
  return { ...s, display };
}

export function pressBackspace(s) {
  if (s.fresh || s.display === 'Error') return s;
  const display = s.display.length > 1 && s.display !== '-0' ? s.display.slice(0, -1) : '0';
  return { ...s, display: display === '-' ? '0' : display };
}

export const pressClear = () => initialCalc;

// PIN mode keeps what she types as a STRING, not a number, so a PIN like 0123 keeps its 0.
// 16 digits fit a recovery code (typed on the calculator for "Forgot PIN").
export const PIN_MAX = 16;
export function typePin(pin, k) {
  if (k === '⌫') return pin.slice(0, -1);
  if (/^[0-9]$/.test(k) && pin.length < PIN_MAX) return pin + k;
  return pin;
}
