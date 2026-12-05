// Calculator logic, no UI. A real, working calculator: it has to be convincing.
// State: the text she typed (e.g. "12+3×4"), the last result shown, and the sum that gave it.

const OPS = ['+', '−', '×', '÷'];

export const initialState = { expr: '', result: null, prev: '' };

const isOp = (ch) => OPS.includes(ch);

// Turn "12+3×4" into tokens: [12, '+', 3, '×', 4]. A leading "−" makes the number negative.
function tokenize(expr) {
  const tokens = [];
  let num = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    const unaryMinus = ch === '−' && (i === 0 || isOp(expr[i - 1]));
    if (/[0-9.]/.test(ch) || unaryMinus) {
      num += unaryMinus ? '-' : ch;
    } else if (isOp(ch)) {
      if (num === '' || num === '-') return null;
      tokens.push(parseFloat(num), ch);
      num = '';
    } else if (ch === '%') {
      if (num === '' || num === '-') return null;
      num = String(parseFloat(num) / 100);
    } else {
      return null;
    }
  }
  if (num === '' || num === '-') return null;
  tokens.push(parseFloat(num));
  return tokens;
}

// × and ÷ before + and −. Returns a number, or null if the expression is not valid.
export function evaluate(expr) {
  const tokens = tokenize(expr);
  if (!tokens || tokens.some((t) => typeof t === 'number' && Number.isNaN(t))) return null;

  const sums = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const n = tokens[i + 1];
    if (op === '×') sums[sums.length - 1] *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      sums[sums.length - 1] /= n;
    } else sums.push(op === '−' ? -n : n);
  }
  const total = sums.reduce((a, b) => a + b, 0);
  return Number.isFinite(total) ? total : null;
}

// Round away floating-point noise (0.1+0.2 → 0.3) and keep the display short.
export function format(n) {
  if (n === null) return 'Error';
  const rounded = parseFloat(n.toPrecision(12));
  const text = String(rounded);
  return text.length > 14 ? rounded.toExponential(6) : text;
}

// The part of the expression after the last operator: the number being typed.
function currentNumber(expr) {
  const m = expr.match(/−?[0-9.%]*$/);
  return m ? m[0] : '';
}

export function press(state, key) {
  const { expr, result } = state;

  if (key === 'C') return initialState;

  if (key === '⌫') return { ...initialState, expr: expr.slice(0, -1) };

  if (key === '=') {
    if (!expr) return state;
    const value = evaluate(expr);
    // After "=" the result becomes the new start, so she can keep calculating.
    return {
      expr: value === null ? '' : format(value),
      result: value === null ? 'Error' : format(value),
      prev: expr + ' =',
    };
  }

  if (/^[0-9]$/.test(key)) {
    // A digit right after "=" starts a new calculation.
    const base = result !== null ? '' : expr;
    if (currentNumber(base) === '0') return { expr: base.slice(0, -1) + key, result: null, prev: '' };
    return { expr: base + key, result: null, prev: '' };
  }

  if (key === '.') {
    const base = result !== null ? '' : expr;
    const cur = currentNumber(base);
    if (cur.includes('.')) return state;
    const add = cur === '' || cur === '−' ? '0.' : '.';
    return { expr: base + add, result: null, prev: '' };
  }

  if (key === '%') {
    const cur = currentNumber(expr);
    if (!cur || cur.endsWith('%') || cur === '−') return state;
    return { expr: expr + '%', result: null, prev: '' };
  }

  if (key === '±') {
    const cur = currentNumber(expr);
    if (!cur) return state;
    const start = expr.length - cur.length;
    const flipped = cur.startsWith('−') ? cur.slice(1) : '−' + cur;
    return { expr: expr.slice(0, start) + flipped, result: null, prev: '' };
  }

  if (isOp(key)) {
    if (!expr) return key === '−' ? { expr: '−', result: null } : state;
    const last = expr[expr.length - 1];
    // Pressing a second operator replaces the first.
    if (isOp(last)) {
      if (expr.length === 1) return state;
      return { expr: expr.slice(0, -1) + key, result: null, prev: '' };
    }
    if (last === '.') return { expr: expr.slice(0, -1) + key, result: null, prev: '' };
    return { expr: expr + key, result: null, prev: '' };
  }

  return state;
}
