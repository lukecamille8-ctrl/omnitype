/**
 * Septante v1 Deterministic Math, Algebra, Statistics, Graphing & Unit/Currency Engine (Section 10)
 * Never uses eval() or LLM free-form arithmetic.
 */

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, hundred: 100, thousand: 1000,
};

export function normalizeNaturalMath(input) {
  let s = (input ?? '').trim().toLowerCase();
  s = s.replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/g, '($1 / 100) * $2');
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

export function evaluateExpression(rawInput, variables = {}) {
  const expr = normalizeNaturalMath(rawInput);
  const tokens = tokenize(expr);
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const constants = { pi: Math.PI, e: Math.E, ...variables };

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
      else if (op === '/') { if (right === 0) throw new Error('Division by zero'); left /= right; }
      else left %= right;
    }
    return left;
  }

  function parsePower() {
    let base = parseUnary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      return Math.pow(base, parsePower());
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
      if (t.value in constants) return constants[t.value];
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

export function solveLinearEquation(raw) {
  const s = (raw ?? '').replace(/\s+/g, '').toLowerCase();
  const match = s.match(/^([+-]?\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?=([+-]?\d+(?:\.\d+)?)$/);
  if (!match) throw new Error('Expected linear equation like "2x + 4 = 10".');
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

/**
 * Solves quadratic equations of the form ax^2 + bx + c = 0 (Section 10)
 */
export function solveQuadraticEquation(raw) {
  const s = (raw ?? '').replace(/\s+/g, '').toLowerCase();
  const m = s.match(/^([+-]?\d*(?:\.\d+)?)x\^2([+-]\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?=0$/);
  if (!m) throw new Error('Expected quadratic equation like "x^2 - 5x + 6 = 0".');
  const parseCoeff = (str) => (str === '' || str === '+' ? 1 : str === '-' ? -1 : parseFloat(str));
  const a = parseCoeff(m[1]);
  const b = parseCoeff(m[2]);
  const c = m[3] ? parseFloat(m[3]) : 0;
  if (a === 0) throw new Error('Coefficient a cannot be 0.');
  const d = b * b - 4 * a * c;
  if (d < 0) {
    const real = -b / (2 * a);
    const imag = Math.sqrt(-d) / (2 * a);
    return {
      equation: raw.trim(),
      discriminant: d,
      roots: [`${real} + ${imag.toFixed(4)}i`, `${real} - ${imag.toFixed(4)}i`],
      steps: [`Discriminant Δ = ${b}² - 4(${a})(${c}) = ${d} < 0 (complex roots)`],
    };
  }
  const r1 = (-b + Math.sqrt(d)) / (2 * a);
  const r2 = (-b - Math.sqrt(d)) / (2 * a);
  return {
    equation: raw.trim(),
    discriminant: d,
    roots: d === 0 ? [r1] : [r1, r2],
    steps: [
      `Discriminant Δ = ${b}² - 4(${a})(${c}) = ${d}`,
      `Roots: x = (-b ± √Δ) / 2a → ${d === 0 ? r1 : `${r1}, ${r2}`}`,
    ],
  };
}

export function computeStatistics(numbers) {
  const nums = numbers.map(Number).filter(Number.isFinite);
  if (!nums.length) throw new Error('Provide at least one number');
  const sorted = [...nums].sort((a, b) => a - b);
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / nums.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance = nums.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / nums.length;
  return {
    count: nums.length,
    sum: Number(sum.toPrecision(10)),
    mean: Number(mean.toPrecision(10)),
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdDev: Number(Math.sqrt(variance).toPrecision(8)),
  };
}

export function samplePlotPoints(expr, xMin = -5, xMax = 5, count = 41) {
  const clean = (expr ?? '').replace(/^y\s*=\s*/i, '').trim() || 'x^2';
  const pts = [];
  for (let i = 0; i < count; i++) {
    const x = xMin + ((xMax - xMin) * i) / (count - 1);
    try {
      const { value: y } = evaluateExpression(clean, { x });
      if (Number.isFinite(y)) pts.push({ x: Number(x.toFixed(3)), y: Number(y.toFixed(4)) });
    } catch { /* skip undefined points */ }
  }
  return pts;
}

export function simplifyFraction(numerator, denominator) {
  if (denominator === 0) throw new Error('Denominator cannot be 0');
  const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));
  const g = gcd(numerator, denominator);
  return { numerator: numerator / g, denominator: denominator / g, decimal: numerator / denominator };
}

const LENGTH_TO_M = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 };
const MASS_TO_KG = { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125 };
const DATA_TO_B = { b: 1, kb: 1000, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824 };
const SPEED_TO_MPS = { mps: 1, kph: 1 / 3.6, mph: 0.44704, knot: 0.514444 };
const AREA_TO_M2 = { m2: 1, km2: 1e6, ft2: 0.09290304, acre: 4046.8564224, ha: 10000 };
const VOL_TO_L = { l: 1, ml: 0.001, gal: 3.785411784, cup: 0.2365882365 };
const TIME_TO_S = { s: 1, min: 60, h: 3600, d: 86400, wk: 604800 };
const ENERGY_TO_J = { j: 1, kj: 1000, kcal: 4184, wh: 3600 };
const PRESS_TO_PA = { pa: 1, kpa: 1000, bar: 100000, psi: 6894.75729 };

export function convertUnit(value, fromUnit, toUnit) {
  const from = fromUnit.toLowerCase();
  const to = toUnit.toLowerCase();

  if (['c', 'f', 'k'].includes(from) && ['c', 'f', 'k'].includes(to)) {
    const celsius = from === 'c' ? value : from === 'f' ? (value - 32) * (5 / 9) : value - 273.15;
    const out = to === 'c' ? celsius : to === 'f' ? celsius * (9 / 5) + 32 : celsius + 273.15;
    return { value: Number(out.toPrecision(10)), from, to, category: 'temperature' };
  }

  const tables = [
    ['length', LENGTH_TO_M], ['mass', MASS_TO_KG], ['data', DATA_TO_B],
    ['speed', SPEED_TO_MPS], ['area', AREA_TO_M2], ['volume', VOL_TO_L],
    ['time', TIME_TO_S], ['energy', ENERGY_TO_J], ['pressure', PRESS_TO_PA],
  ];
  for (const [category, table] of tables) {
    if (from in table && to in table) {
      const out = (value * table[from]) / table[to];
      return { value: Number(out.toPrecision(10)), from, to, category };
    }
  }
  throw new Error(`Unsupported unit conversion: ${fromUnit} -> ${toUnit}`);
}

const OFFLINE_USD_RATES = {
  USD: 1.0, EUR: 0.92, GBP: 0.79, CAD: 1.4, NGN: 1550, XAF: 605, JPY: 150,
};

export function convertCurrencyOffline(amount, fromCurrency, toCurrency) {
  const f = fromCurrency.toUpperCase();
  const t = toCurrency.toUpperCase();
  if (!(f in OFFLINE_USD_RATES) || !(t in OFFLINE_USD_RATES)) {
    throw new Error(`Currency ${f} or ${t} not in offline reference table.`);
  }
  const usd = amount / OFFLINE_USD_RATES[f];
  const converted = usd * OFFLINE_USD_RATES[t];
  return {
    amount,
    from: f,
    to: t,
    converted: Number(converted.toFixed(2)),
    source: 'Offline static reference table (2026-12-07 snapshot — connect live FX for market rates)',
  };
}
