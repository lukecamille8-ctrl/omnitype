/**
 * OmniType Deterministic Math, Algebra & Unit Conversion Engine (Section 10)
 * Never uses eval() or LLM free-form arithmetic.
 */

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, hundred: 100, thousand: 1000,
};

export function normalizeNaturalMath(input) {
  let s = (input ?? '').trim().toLowerCase();
  // Handle "15% of 240"
  s = s.replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/g, '($1 / 100) * $2');
  // Handle "two root four" -> "2 * sqrt(4)"
  for (const [word, num] of Object.entries(NUMBER_WORDS)) {
    s = s.replace(new RegExp(`\\b${word}\\b`, 'g'), String(num));
  }
  s = s.replace(/(\d+)\s+root\s+(\d+)/g, '$1 * sqrt($2)');
  s = s.replace(/\broot\s+(\d+)/g, 'sqrt($1)');
  s = s.replace(/\bsquare root of\s+(\d+(?:\.\d+)?)/g, 'sqrt($1)');
  s = s.replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\btimes\b/g, '*').replace(/\bdivided by\b/g, '/');
  return s;
}

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/\d|\./.test(ch)) {
      let num = '';
      while (i < expr.length && /[\d.]/.test(expr[i])) num += expr[i++];
      if (num.split('.').length > 2) throw new Error(`Invalid number: ${num}`);
      tokens.push({ type: 'num', value: parseFloat(num) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) id += expr[i++];
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }
    if ('+-*/^()%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character: ${ch}`);
  }
  return tokens;
}

const FUNCS = {
  sqrt: (x) => { if (x < 0) throw new Error('Square root of negative number'); return Math.sqrt(x); },
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  abs: (x) => Math.abs(x),
  round: (x) => Math.round(x),
};

const CONSTANTS = { pi: Math.PI, e: Math.E };

export function evaluateExpression(rawInput) {
  const expr = normalizeNaturalMath(rawInput);
  const tokens = tokenize(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower() {
    let base = parseUnary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');
    if (t.type === 'num') { consume(); return t.value; }
    if (t.type === 'id') {
      consume();
      if (t.value in CONSTANTS) return CONSTANTS[t.value];
      if (t.value in FUNCS) {
        if (!peek() || peek().value !== '(') throw new Error(`Expected '(' after ${t.value}`);
        consume();
        const arg = parseExpr();
        if (!peek() || peek().value !== ')') throw new Error(`Expected ')' after argument to ${t.value}`);
        consume();
        return FUNCS[t.value](arg);
      }
      throw new Error(`Unknown identifier: ${t.value}`);
    }
    if (t.type === 'op' && t.value === '(') {
      consume();
      const val = parseExpr();
      if (!peek() || peek().value !== ')') throw new Error("Expected ')'");
      consume();
      return val;
    }
    throw new Error(`Unexpected token: ${t.value}`);
  }

  const value = parseExpr();
  if (pos < tokens.length) throw new Error(`Unexpected trailing token: ${tokens[pos].value}`);
  const rounded = Math.abs(value - Math.round(value)) < 1e-12 ? Math.round(value) : Number(value.toPrecision(12));
  return { expression: expr, value: rounded, steps: [`Normalized: ${expr}`, `Result: ${rounded}`] };
}

/**
 * Solves simple linear equations of the form ax + b = c (e.g. "2x + 4 = 10", "3x - 9 = 0")
 */
export function solveLinearEquation(raw) {
  const s = (raw ?? '').replace(/\s+/g, '').toLowerCase();
  const match = s.match(/^([+-]?\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?=([+-]?\d+(?:\.\d+)?)$/);
  if (!match) {
    throw new Error('Only linear equations like "2x + 4 = 10" are supported by the local solver.');
  }
  const aStr = match[1];
  const a = aStr === '' || aStr === '+' ? 1 : aStr === '-' ? -1 : parseFloat(aStr);
  const b = match[2] ? parseFloat(match[2]) : 0;
  const c = parseFloat(match[3]);
  if (a === 0) throw new Error('Coefficient of x cannot be 0.');
  const x = (c - b) / a;
  return {
    equation: raw.trim(),
    solution: x,
    steps: [
      `Start: ${a}x ${b >= 0 ? '+ ' + b : '- ' + Math.abs(b)} = ${c}`,
      `Isolate x term: ${a}x = ${c - b}`,
      `Divide by ${a}: x = ${x}`,
    ],
  };
}

const LENGTH_TO_M = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 };
const MASS_TO_KG = { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125 };
const DATA_TO_B = { b: 1, kb: 1000, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824 };

export function convertUnit(value, fromUnit, toUnit) {
  const from = fromUnit.toLowerCase();
  const to = toUnit.toLowerCase();

  if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    let celsius = from === 'c' ? value : from === 'f' ? (value - 32) * (5 / 9) : value - 273.15;
    let out = to === 'c' ? celsius : to === 'f' ? celsius * (9 / 5) + 32 : celsius + 273.15;
    return { value: Number(out.toPrecision(10)), from, to, category: 'temperature' };
  }

  for (const [category, table] of [['length', LENGTH_TO_M], ['mass', MASS_TO_KG], ['data', DATA_TO_B]]) {
    if (from in table && to in table) {
      const base = value * table[from];
      const out = base / table[to];
      return { value: Number(out.toPrecision(10)), from, to, category };
    }
  }
  throw new Error(`Unsupported unit conversion: ${fromUnit} -> ${toUnit}`);
}
