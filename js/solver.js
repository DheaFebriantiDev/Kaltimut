(function () {
'use strict';

const VALID_TYPES = new Set(['linear', 'absolute']);
const VALID_OPS = new Set(['<', '<=', '>', '>=']);
const MAX_DIGITS = 15;
const MAX_MAGNITUDE = 1e12;
const MAX_INPUT_LENGTH = 80;
const MAX_EXPONENT_PART = 1000n;

/* ------------------------------------------------------------------ */
/* Penanda markup internal                                             */
/*                                                                     */
/* Teks narasi dibangun dengan karakter penanda (private-use) agar     */
/* dapat diubah menjadi DUA keluaran: teks polos (untuk test, label    */
/* SVG) dan HTML (pecahan bertumpuk, <sup>, .math-expr).               */
/* ------------------------------------------------------------------ */

const MARK = {
  FS: '\uE000', // awal pecahan
  FM: '\uE001', // pemisah pembilang | penyebut
  FE: '\uE002', // akhir pecahan
  SFS: '\uE003', // awal pecahan kecil (di dalam <sup>)
  PAO: '\uE004', // kurung buka besar (math-paren) di sekitar pecahan
  PAC: '\uE005', // kurung tutup besar (math-paren)
  NO: '\uE012', // awal blok tanpa pemisah baris (nowrap)
  NC: '\uE013', // akhir blok nowrap
  PO: '\uE006', // kurung buka (hanya muncul di teks polos)
  PC: '\uE007', // kurung tutup (hanya muncul di teks polos)
  DIV: '\uE008', // pembagian: " / " di teks polos, " ÷ " di HTML
  MO: '\uE010', // awal ekspresi matematika
  MC: '\uE011', // akhir ekspresi matematika
  RO: '\uE040', // awal teks input mentah
  RC: '\uE041', // akhir teks input mentah
};

const MARK_RE = /[\uE000-\uE0FF]/g;
const M = (s) => `${MARK.MO}${s}${MARK.MC}`;
const NW = (s) => `${MARK.NO}${s}${MARK.NC}`;
// Kurung: besar (math-paren) jika isinya memuat pecahan bertumpuk
const PAREN = (s) => (s.includes(MARK.FS) ? `${MARK.PAO}${s}${MARK.PAC}` : `(${s})`);
const RAW = (s) => `${MARK.RO}${String(s).replace(MARK_RE, '').trim()}${MARK.RC}`;

function toPlain(marked) {
  return String(marked)
    .replace(/\uE040([^\uE041]*)\uE041/g, '$1')
    .replace(/[\uE000\uE003]([^\uE001]*)\uE001([^\uE002]*)\uE002/g, '$1/$2')
    .replace(/[\uE004\uE006]/g, '(')
    .replace(/[\uE005\uE007]/g, ')')
    .replace(/\uE008/g, ' / ')
    .replace(/[\uE010-\uE013]/g, '');
}

function escapeHTML(ch) {
  switch (ch) {
    case '&': return '&amp;';
    case '<': return '&lt;';
    case '>': return '&gt;';
    case '"': return '&quot;';
    default: return ch;
  }
}

const escapeText = (s) => String(s).replace(/[&<>"]/g, escapeHTML);
const MATH_OPEN = '<span class="math-expr">';
const MATH_SIGN = '<span class="math-sign">\u2212</span>';

function fracHTML(num, den, small) {
  return (
    `<span class="math-frac${small ? ' math-frac--sm' : ''}">` +
    `<span class="num">${escapeText(num)}</span><span class="den">${escapeText(den)}</span></span>`
  );
}

const NUM_RE = '\\d+(?:[.,]\\d+)?';

/** Render teks input mentah (mis. "8^(2/3)", "-2/5") menjadi HTML dengan <sup> dan pecahan. */
function renderRawInner(raw) {
  const text = String(raw).replace(MARK_RE, '').trim();
  const re = new RegExp(
    `\\^\\s*(\\([^()]*\\)|[+-]?\\s*${NUM_RE})|(${NUM_RE})\\s*\\/\\s*(${NUM_RE})`,
    'g'
  );
  // Kurung di sekitar pecahan dibuat proporsional (math-paren)
  const bigParen = text.includes('/');
  const plainText = (t) => {
    const s = escapeText(t).replace(/-/g, '\u2212');
    return bigParen ? s.replace(/[()]/g, (p) => `<span class="math-paren">${p}</span>`) : s;
  };
  let out = '';
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    let before = text.slice(last, m.index);
    if (m[1] !== undefined) {
      out += plainText(before);
      let inner = m[1].trim();
      if (inner.startsWith('(')) inner = inner.slice(1, -1).trim();
      const parts = new RegExp(`^([+-])?\\s*(${NUM_RE})(?:\\s*\\/\\s*(${NUM_RE}))?$`).exec(inner);
      let supHTML;
      if (parts) {
        const sign = parts[1] === '-' ? MATH_SIGN : '';
        const body = parts[3] !== undefined ? fracHTML(parts[2], parts[3], true) : escapeText(parts[2]);
        supHTML = sign + body;
      } else {
        supHTML = plainText(inner);
      }
      out += `<sup class="math-sup">${supHTML}</sup>`;
    } else {
      const signed = /-\s*$/.test(before);
      if (signed) before = before.replace(/-\s*$/, '');
      out += plainText(before) + (signed ? MATH_SIGN : '') + fracHTML(m[2], m[3], false);
    }
    last = m.index + m[0].length;
  }
  out += plainText(text.slice(last));
  return out;
}

/**
 * Helper rendering HTML: ubah string ber-penanda menjadi HTML.
 * Pecahan menjadi tumpukan (pembilang / garis / penyebut), tanda minus sejajar di kiri
 * garis pecahan, dan setiap ekspresi dibungkus <span class="math-expr">.
 */
function formatMathHTML(marked) {
  const s = String(marked);
  let out = '';
  let depth = 0;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const next = s[i + 1];
    if (ch === MARK.MO) {
      if (depth === 0) out += MATH_OPEN;
      depth++;
      i++;
    } else if (ch === MARK.MC) {
      if (depth > 0) {
        depth--;
        if (depth === 0) out += '</span>';
      }
      i++;
    } else if (ch === MARK.RO) {
      const end = s.indexOf(MARK.RC, i);
      const html = renderRawInner(s.slice(i + 1, end));
      out += depth > 0 ? html : `${MATH_OPEN}${html}</span>`;
      i = end + 1;
    } else if (ch === MARK.FS || ch === MARK.SFS || (ch === '-' && (next === MARK.FS || next === MARK.SFS))) {
      let j = i;
      let prefix = '';
      if (ch === '-') {
        prefix = MATH_SIGN;
        j = i + 1;
      }
      const small = s[j] === MARK.SFS;
      const mid = s.indexOf(MARK.FM, j);
      const end = s.indexOf(MARK.FE, mid);
      const html = prefix + fracHTML(s.slice(j + 1, mid), s.slice(mid + 1, end), small);
      out += depth > 0 ? html : `${MATH_OPEN}${html}</span>`;
      i = end + 1;
    } else if (ch === MARK.PO || ch === MARK.PC) {
      i++;
    } else if (ch === MARK.PAO || ch === MARK.PAC) {
      out += `<span class="math-paren">${ch === MARK.PAO ? '(' : ')'}</span>`;
      i++;
    } else if (ch === MARK.NO) {
      out += '<span class="nowrap">';
      i++;
    } else if (ch === MARK.NC) {
      out += '</span>';
      i++;
    } else if (ch === MARK.DIV) {
      out += ' \u00F7 ';
      i++;
    } else if (ch === '-') {
      out += '\u2212';
      i++;
    } else {
      out += escapeHTML(ch);
      i++;
    }
  }
  if (depth > 0) out += '</span>';
  return out;
}

/** HTML untuk satu teks input mentah (dipakai pratinjau saat input belum valid). */
function formatRawHTML(raw) {
  return `${MATH_OPEN}${renderRawInner(raw)}</span>`;
}

/* ------------------------------------------------------------------ */
/* Aritmetika rasional eksak: { num, den } (BigInt), selalu sederhana */
/* ------------------------------------------------------------------ */

function bigAbs(n) {
  return n < 0n ? -n : n;
}

function gcd(a, b) {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

function rat(num, den = 1n) {
  num = BigInt(num);
  den = BigInt(den);
  if (den === 0n) throw new RangeError('Penyebut tidak boleh 0.');
  if (den < 0n) {
    num = -num;
    den = -den;
  }
  const g = gcd(num, den);
  return g > 1n ? { num: num / g, den: den / g } : { num, den };
}

const ratAdd = (x, y) => rat(x.num * y.den + y.num * x.den, x.den * y.den);
const ratSub = (x, y) => rat(x.num * y.den - y.num * x.den, x.den * y.den);
const ratMul = (x, y) => rat(x.num * y.num, x.den * y.den);
const ratNeg = (x) => ({ num: -x.num, den: x.den });
const ratAbs = (x) => ({ num: bigAbs(x.num), den: x.den });
const ratIsZero = (x) => x.num === 0n;
const ratSign = (x) => (x.num > 0n ? 1 : x.num < 0n ? -1 : 0);
const ratIsInt = (x) => x.den === 1n;
const ratCmp = (x, y) => ratSign(ratSub(x, y));
const ratToNumber = (x) => {
  const v = Number(x.num) / Number(x.den);
  return v === 0 ? 0 : v;
};

function ratDiv(x, y) {
  if (ratIsZero(y)) throw new RangeError('Pembagian dengan nol tidak diperbolehkan.');
  return rat(x.num * y.den, x.den * y.num);
}

function formatDecimal(x) {
  let s = ratToNumber(x).toFixed(4);
  s = s.replace(/\.?0+$/, '');
  if (s === '' || s === '-0') s = '0';
  return s;
}

/** Desimal pendamping dengan koma (gaya Indonesia), mis. -3126/3125 -> "-1,0003". */
function formatDecimalComma(x) {
  const v = ratToNumber(x);
  let s;
  if (v !== 0 && Math.abs(v) < 0.001) {
    const digits = Math.min(12, 2 - Math.floor(Math.log10(Math.abs(v))));
    s = v.toFixed(digits).replace(/\.?0+$/, '');
  } else {
    s = formatDecimal(x);
  }
  if (s === '' || s === '-0') s = '0';
  return s.replace('.', ',');
}

function formatRatMarked(x, decimalMode) {
  if (ratIsInt(x)) return x.num.toString();
  if (decimalMode) return formatDecimal(x);
  const sign = x.num < 0n ? '-' : '';
  return `${sign}${MARK.FS}${bigAbs(x.num)}${MARK.FM}${x.den}${MARK.FE}`;
}

const formatRat = (x, decimalMode) => toPlain(formatRatMarked(x, decimalMode));

/* ------------------------------ Parser ----------------------------- */

class InputError extends Error {}

function parseDecimalToken(tok) {
  const body = tok.replace(',', '.');
  const parts = body.split('.');
  const ip = parts[0] || '0';
  const fp = parts[1] || '';
  const digits = ip + fp;
  if (digits.replace(/^0+/, '').length > MAX_DIGITS || fp.length > MAX_DIGITS) {
    throw new RangeError('too-big');
  }
  return {
    value: rat(BigInt(digits), 10n ** BigInt(fp.length)),
    isDecimal: fp.length > 0,
  };
}

function invalid(message) {
  return { valid: false, message };
}

function tokenize(s) {
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (/[0-9.,]/.test(ch)) {
      const m = /^(?:\d+(?:[.,]\d+)?|[.,]\d+)/.exec(s.slice(i));
      if (!m) return null;
      tokens.push({ t: 'num', v: m[0] });
      i += m[0].length;
    } else if ('+-/^()'.includes(ch)) {
      tokens.push({ t: ch });
      i++;
    } else {
      return null;
    }
  }
  return tokens;
}

/** Akar ke-q bilangan bulat tak-negatif (pembulatan ke bawah). */
function integerRoot(n, q) {
  if (n < 2n) return n;
  const bits = n.toString(2).length;
  let lo = 0n;
  let hi = 1n << BigInt(Math.ceil(bits / Number(q)) + 1);
  while (lo < hi) {
    const mid = (lo + hi + 1n) / 2n;
    if (mid ** q <= n) lo = mid;
    else hi = mid - 1n;
  }
  return lo;
}

/** Ubah float menjadi rasional dengan 12 angka signifikan (untuk nilai irasional). */
function floatToRat(f) {
  if (!Number.isFinite(f)) throw new RangeError('too-big');
  if (f === 0) return rat(0);
  const [mant, exp] = f.toExponential(11).split('e');
  const digits = BigInt(mant.replace('.', ''));
  const shift = Number(exp) - 11;
  return shift >= 0 ? rat(digits * 10n ** BigInt(shift)) : rat(digits, 10n ** BigInt(-shift));
}

/**
 * Pangkat a^(p/q). Eksak jika hasilnya rasional; jika tidak, nilai float (12 angka signifikan)
 * dengan penanda approx = true.
 */
function powerValue(base, exp, label, rawText) {
  const bigMsg = `${label}: hasil pangkat terlalu besar atau terlalu kecil.`;
  if (exp.approx) {
    throw new InputError(`${label}: pangkat harus berupa bilangan bulat atau pecahan eksak.`);
  }
  const p = exp.r.num;
  const q = exp.r.den;
  if (bigAbs(p) > MAX_EXPONENT_PART || q > MAX_EXPONENT_PART) throw new InputError(bigMsg);

  if (ratIsZero(base.r)) {
    if (p < 0n) {
      throw new InputError(
        `${label}: ${rawText} tidak dapat dihitung karena bilangan 0 tidak boleh dipangkatkan dengan pangkat negatif.`
      );
    }
    if (p === 0n) {
      throw new InputError(`${label}: ${rawText} (0 pangkat 0) tidak terdefinisi.`);
    }
    return { r: rat(0), approx: base.approx, dec: base.dec, frac: base.frac };
  }
  if (p === 0n) return { r: rat(1), approx: base.approx, dec: false, frac: false };

  const negative = base.r.num < 0n;
  if (negative && q % 2n === 0n) {
    throw new InputError(
      `${label}: ${rawText} tidak dapat dihitung karena bilangan negatif dipangkatkan pecahan berpenyebut genap hasilnya bukan bilangan real.`
    );
  }

  const baseFloat = Math.abs(ratToNumber(base.r));
  const estimate = (Number(p) / Number(q)) * Math.log10(baseFloat);
  if (estimate > 12 || estimate < -30) throw new InputError(bigMsg);

  const absP = bigAbs(p);
  let n = base.r.num ** absP;
  let d = base.r.den ** absP;
  if (p < 0n) {
    [n, d] = [d, n];
    if (d < 0n) {
      n = -n;
      d = -d;
    }
  }
  const sign = n < 0n ? -1n : 1n;
  let result;
  let approx = base.approx;

  if (q === 1n) {
    result = rat(n, d);
  } else {
    const rn = integerRoot(bigAbs(n), q);
    const rd = integerRoot(d, q);
    if (rn ** q === bigAbs(n) && rd ** q === d) {
      result = rat(sign * rn, rd);
    } else {
      const f = (negative && absP % 2n === 1n ? -1 : 1) * Math.pow(baseFloat, Number(p) / Number(q));
      result = floatToRat(f);
      approx = true;
    }
  }
  const dec = base.dec;
  const frac = base.frac || (!dec && !ratIsInt(result));
  return { r: result, approx, dec, frac };
}

function evaluateTokens(tokens, label, rawText) {
  let pos = 0;
  const peek = () => (pos < tokens.length ? tokens[pos].t : null);
  const syntaxError = () => {
    throw new SyntaxError('format');
  };

  function parsePrimary() {
    const tok = tokens[pos];
    if (!tok) syntaxError();
    if (tok.t === 'num') {
      pos++;
      const d = parseDecimalToken(tok.v);
      return { r: d.value, approx: false, dec: d.isDecimal, frac: false };
    }
    if (tok.t === '(') {
      pos++;
      const v = parseExpr();
      if (peek() !== ')') syntaxError();
      pos++;
      return v;
    }
    return syntaxError();
  }

  function parseSigned(parseInner) {
    let negative = false;
    if (peek() === '+' || peek() === '-') {
      negative = peek() === '-';
      pos++;
    }
    const v = parseInner();
    return negative ? { ...v, r: ratNeg(v.r) } : v;
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek() !== '^') return base;
    pos++;
    const exp = parseSigned(parsePrimary);
    return powerValue(base, exp, label, rawText);
  }

  function parseUnary() {
    return parseSigned(parsePower);
  }

  function parseExpr() {
    const left = parseUnary();
    if (peek() !== '/') return left;
    pos++;
    const right = parseUnary();
    if (ratIsZero(right.r)) throw new InputError(`${label}: penyebut tidak boleh 0.`);
    return { r: ratDiv(left.r, right.r), approx: left.approx || right.approx, dec: left.dec || right.dec, frac: true };
  }

  const value = parseExpr();
  if (pos !== tokens.length) syntaxError();
  return value;
}

/**
 * Parse bilangan bulat, desimal ("0.5" / "0,5"), pecahan ("1/3"), atau pangkat
 * ("2^3", "3^-2", "(1/2)^2", "8^(2/3)", "16^(-1/2)").
 * Mengembalikan { valid, value: {num, den}, isDecimal, isFraction, isPower, isApprox, floatValue, raw, message }.
 * Hasil pangkat rasional eksak -> pecahan eksak; hasil irasional -> isApprox: true.
 */
function parseNumberInput(raw, label = 'Nilai') {
  const formatMsg =
    `${label}: format tidak valid. Gunakan bilangan bulat (3), desimal (0.5), pecahan (1/3, -2/5), ` +
    'atau pangkat (2^3, 8^(2/3)).';
  const bigMsg = `${label}: angka terlalu besar atau terlalu panjang.`;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return invalid(`${label}: harus berupa bilangan yang valid.`);
    if (Math.abs(raw) > MAX_MAGNITUDE) return invalid(bigMsg);
    raw = /e/i.test(String(raw)) ? raw.toFixed(10) : String(raw);
  }
  if (typeof raw !== 'string') return invalid(`${label}: harus berupa angka, pecahan, atau pangkat.`);

  const s = raw.trim();
  if (s === '') return invalid(`${label} belum diisi.`);
  if (s.length > MAX_INPUT_LENGTH) return invalid(bigMsg);

  const tokens = tokenize(s);
  if (!tokens) return invalid(formatMsg);

  try {
    const v = evaluateTokens(tokens, label, s);
    if (Math.abs(ratToNumber(v.r)) > MAX_MAGNITUDE) return invalid(bigMsg);
    return {
      valid: true,
      value: v.r,
      isDecimal: v.dec && !v.frac,
      isFraction: v.frac,
      isPower: s.includes('^'),
      isApprox: v.approx,
      floatValue: ratToNumber(v.r),
      raw: s,
    };
  } catch (err) {
    if (err instanceof InputError) return invalid(err.message);
    if (err instanceof SyntaxError) return invalid(formatMsg);
    return invalid(bigMsg);
  }
}

/* ----------------------------- Utilitas ---------------------------- */

function cleanNumber(value) {
  if (Math.abs(value) < 1e-12) return 0;
  const rounded = Number(value.toFixed(4));
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
}

function cleanFloat(value) {
  if (Math.abs(value) < 1e-12) return 0;
  return Number(value.toPrecision(12));
}

function opSymbol(op) {
  switch (op) {
    case '<': return '<';
    case '<=': return '≤';
    case '>': return '>';
    case '>=': return '≥';
    default: return op;
  }
}

function flipOp(op) {
  switch (op) {
    case '<': return '>';
    case '<=': return '>=';
    case '>': return '<';
    case '>=': return '<=';
    default: return op;
  }
}

function evalComparison(lhs, op, rhs) {
  const c = ratCmp(lhs, rhs);
  switch (op) {
    case '<': return c < 0;
    case '<=': return c <= 0;
    case '>': return c > 0;
    case '>=': return c >= 0;
    default: return false;
  }
}

function makeCtx(decimalMode, hasApprox) {
  return {
    decimalMode,
    hasApprox,
    fmt: (r) => formatRatMarked(r, decimalMode),
    // " (≈ -1,0003)" untuk pecahan tidak bulat (hanya pada mode pecahan)
    approxSuffix: (r) => (!decimalMode && !ratIsInt(r) ? ` (≈ ${formatDecimalComma(r)})` : ''),
  };
}

/** Besaran |nilai| dalam bentuk input mentah (pangkat) jika input memang berupa pangkat. */
function rawMagnitude(raw, value) {
  if (typeof raw !== 'string' || !raw.includes('^')) return null;
  let s = raw.trim();
  if (/^[+-]/.test(s)) s = s.slice(1).trim();
  const p = parseNumberInput(s);
  if (!p.valid || ratCmp(p.value, ratAbs(value)) !== 0) return null;
  return RAW(s);
}

function coeffTerm(ctx, a, rawMag) {
  if (ratIsZero(a)) return '0x';
  if (rawMag) return `${ratSign(a) < 0 ? '-' : ''}${rawMag}x`;
  if (a.num === 1n && a.den === 1n) return 'x';
  if (a.num === -1n && a.den === 1n) return '-x';
  const s = ctx.fmt(a);
  return ratIsInt(a) || ctx.decimalMode ? `${s}x` : `${MARK.PO}${s}${MARK.PC}x`;
}

function formatLinearExpression(ctx, a, b, rawA = null, rawB = null) {
  const term = coeffTerm(ctx, a, rawA);
  if (ratIsZero(b)) return term;
  if (ratSign(b) > 0) return `${term} + ${rawB || ctx.fmt(b)}`;
  return `${term} - ${rawB || ctx.fmt(ratAbs(b))}`;
}

function computeXRange(criticalPoints, fallbackCenter = 0) {
  if (criticalPoints.length >= 2) {
    const minPt = Math.min(...criticalPoints);
    const maxPt = Math.max(...criticalPoints);
    const span = maxPt - minPt;
    const padding = Math.max(cleanNumber(span * 0.6), 2);
    return { xMin: cleanNumber(minPt - padding), xMax: cleanNumber(maxPt + padding) };
  }
  if (criticalPoints.length === 1) {
    const center = criticalPoints[0];
    const padding = Math.max(cleanNumber(Math.abs(center) * 0.5), 5);
    return { xMin: cleanNumber(center - padding), xMax: cleanNumber(center + padding) };
  }
  const padding = Math.max(cleanNumber(Math.abs(fallbackCenter) * 0.5), 5);
  return { xMin: cleanNumber(fallbackCenter - padding), xMax: cleanNumber(fallbackCenter + padding) };
}

function validateInput({ type, a, b, op, c }) {
  if (!VALID_TYPES.has(type)) {
    throw new TypeError(`Invalid type "${type}". Expected "linear" or "absolute".`);
  }
  if (!VALID_OPS.has(op)) {
    throw new TypeError(`Invalid operator "${op}". Expected "<", "<=", ">", or ">=".`);
  }
  const parsed = { inputs: {} };
  let anyDecimal = false;
  let anyFraction = false;
  let anyApprox = false;
  for (const [name, label, raw] of [
    ['a', 'Koefisien a', a],
    ['b', 'Konstanta b', b],
    ['c', 'Konstanta c', c],
  ]) {
    const p = parseNumberInput(raw, label);
    if (!p.valid) throw new TypeError(p.message);
    parsed[name] = p.value;
    parsed.inputs[name] = p;
    anyDecimal = anyDecimal || p.isDecimal;
    anyFraction = anyFraction || p.isFraction;
    anyApprox = anyApprox || p.isApprox;
  }
  parsed.hasApprox = anyApprox;
  parsed.decimalMode = anyApprox || (anyDecimal && !anyFraction);
  return parsed;
}

/* ------------------------- Teks narasi pemula ---------------------- */

// Pembilang pecahan: kurung hanya di teks polos (di HTML urutannya sudah jelas: -12496/25 ÷ 500)
function wrapNumerator(s) {
  return s.includes(MARK.FS) ? `${MARK.PO}${s}${MARK.PC}` : s;
}

// Pembagi: kurung tetap untuk bilangan negatif; pecahan positif tanpa kurung di HTML
function wrapDivisor(s) {
  const hasFrac = s.includes(MARK.FS);
  if (s.startsWith('-')) return PAREN(s);
  return hasFrac ? `${MARK.PO}${s}${MARK.PC}` : s;
}

/**
 * Langkah menyelesaikan (a)x + b [op] c untuk a ≠ 0.
 * Semua teks bertipe "ber-penanda" (lihat MARK).
 */
function inequalitySteps(ctx, a, b, op, c) {
  const { fmt } = ctx;
  const term = coeffTerm(ctx, a);
  const sym = opSymbol(op);
  let rhs = c;
  let moveLine;

  if (ratIsZero(b)) {
    moveLine = 'Tidak ada konstanta di ruas kiri, jadi tidak perlu pindah ruas.';
  } else {
    rhs = ratSub(c, b);
    const absB = ratAbs(b);
    if (ratSign(b) < 0) {
      moveLine =
        `Tambahkan kedua ruas dengan ${M(fmt(absB))} (atau pindahkan ${M(fmt(b))} ke ruas kanan sehingga tandanya berubah menjadi ${NW(`${M(`+${fmt(absB)}`)}):`)} ` +
        `${M(`${term} ${sym} ${fmt(c)} + ${fmt(absB)}`)} → ${M(`${term} ${sym} ${fmt(rhs)}`)}.`;
    } else {
      moveLine =
        `Kurangi kedua ruas dengan ${M(fmt(b))} (atau pindahkan ${M(`+${fmt(b)}`)} ke ruas kanan sehingga tandanya berubah menjadi ${NW(`${M(`-${fmt(b)}`)}):`)} ` +
        `${M(`${term} ${sym} ${fmt(c)} - ${fmt(b)}`)} → ${M(`${term} ${sym} ${fmt(rhs)}`)}.`;
    }
  }

  const isOne = a.num === 1n && a.den === 1n;
  const flipped = ratSign(a) < 0;
  const finalOp = flipped ? flipOp(op) : op;
  const x0 = ratDiv(rhs, a);
  let divLine;

  if (isOne) {
    divLine = `Koefisien x sudah 1, sehingga tidak perlu dibagi: ${M(`x ${opSymbol(finalOp)} ${fmt(x0)}`)}.`;
  } else {
    let text =
      `Bagi kedua ruas dengan ${NW(`${M(fmt(a))}:`)} ` +
      `${M(`x ${opSymbol(finalOp)} ${wrapNumerator(fmt(rhs))}${MARK.DIV}${wrapDivisor(fmt(a))}`)} → ${M(`x ${opSymbol(finalOp)} ${fmt(x0)}`)}`;
    if (!ratIsInt(a) && !ctx.decimalMode) {
      text += ` ${PAREN(`membagi dengan ${M(fmt(a))} sama dengan mengalikan dengan kebalikannya, yaitu ${M(fmt(ratDiv(rat(1), a)))}`)}`;
    }
    text += flipped
      ? ` (karena dibagi bilangan negatif, tanda pertidaksamaan berbalik arah dari ${M(sym)} menjadi ${M(opSymbol(finalOp))}).`
      : ' (karena dibagi bilangan positif, tanda pertidaksamaan tetap / tidak berubah).';
    divLine = text;
  }

  return { moveLine, divLine, x0, finalOp, flipped, detail: `${moveLine}\n${divLine}` };
}

function bracketNote({ boundaries = [], hasInfinity = false, single = false, empty = false, approx = false }) {
  const lines = [];
  const uniq = (list) => [...new Set(list)].join(' dan ');
  const incl = uniq(boundaries.filter((b) => b.inclusive).map((b) => b.label));
  const excl = uniq(boundaries.filter((b) => !b.inclusive).map((b) => b.label));

  if (empty) lines.push(`Simbol ${M('∅')} berarti himpunan kosong: tidak ada bilangan real yang memenuhi.`);
  if (single) lines.push(`Kurung kurawal ${M('{ }')} menyatakan himpunan yang hanya beranggotakan satu bilangan.`);
  if (incl) {
    lines.push(
      `Kurung siku ${M('[')} atau ${M(']')} ${PAREN(`pada ${incl}`)} berarti angka batas tersebut termasuk dalam solusi (karena tanda ${M('≤')} atau ${M('≥')}).`
    );
  }
  if (excl) {
    lines.push(
      `Kurung biasa ${M('(')} atau ${M(')')} ${PAREN(`pada ${excl}`)} berarti angka batas tersebut tidak termasuk dalam solusi (karena tanda ${M('<')} atau ${M('>')}).`
    );
  }
  if (hasInfinity) {
    lines.push(`Simbol ${M('∞')} dan ${M('-∞')} selalu memakai kurung biasa karena tak terhingga bukan bilangan real yang bisa dicapai.`);
  }
  if (approx) {
    lines.push('Karena ada bilangan irasional pada input (misalnya akar yang tidak bulat), hasil dihitung sebagai nilai pendekatan desimal.');
  }
  return lines.join('\n');
}

const POSITION_PHRASE = {
  '>': 'di atas',
  '>=': 'di atas atau menyentuh',
  '<': 'di bawah',
  '<=': 'di bawah atau menyentuh',
};

function buildGraphExplanation(meta, status, op, pointLabels, aIsZero) {
  const pos = POSITION_PHRASE[op];
  const sym = opSymbol(op);
  let text = `Garis biru adalah grafik ${meta.curveLabel}, sedangkan garis oranye adalah ${meta.lineLabel}. `;
  if (aIsZero) {
    text += 'Karena a = 0, garis biru berupa garis datar (horizontal) yang sejajar dengan garis oranye. ';
  }

  if (status === 'EMPTY') {
    text +=
      `Untuk nilai x berapa pun, garis biru tidak pernah memenuhi syarat berada ${pos} garis oranye ` +
      `(tanda ${sym}), sehingga tidak ada daerah yang diarsir dan himpunan penyelesaiannya kosong (∅).`;
    return text;
  }
  if (status === 'ALL_REAL') {
    text +=
      `Untuk semua nilai x, garis biru selalu memenuhi syarat berada ${pos} garis oranye ` +
      `(tanda ${sym}), sehingga seluruh sumbu-x diarsir dari ujung kiri sampai ujung kanan: (-∞, ∞).`;
    return text;
  }

  text +=
    `Karena tandanya ${sym}, nilai x yang memenuhi adalah nilai x yang membuat garis biru berada ${pos} garis oranye. ` +
    'Bagian sumbu-x yang diarsir hijau menandai nilai-nilai x tersebut.';
  if (pointLabels.length > 0) {
    text +=
      ` Garis biru bertemu garis oranye di x = ${pointLabels.join(' dan x = ')}; titik ini menjadi batas daerah ` +
      '(lingkaran kosong: batas tidak termasuk, lingkaran penuh: batas termasuk).';
  }
  return text;
}

/* ------------------------- Pembangun hasil ------------------------- */

function buildResult(ctx, meta, o) {
  const num = (r) => (r === null ? null : ratToNumber(r));
  const intervals = (o.intervals || []).map((iv) => ({
    from: num(iv.from),
    to: num(iv.to),
    fromInclusive: !!iv.fromInclusive,
    toInclusive: !!iv.toInclusive,
  }));
  const shadedSource = o.shaded || (o.intervals || []).map((iv) => ({ from: iv.from, to: iv.to }));
  const shaded = shadedSource.map((iv) => ({ from: num(iv.from), to: num(iv.to) }));
  const pts = o.points || [];
  const critical = (o.critical || []).map(ratToNumber);
  const { xMin, xMax } = computeXRange(critical, o.fallbackCenter || 0);

  const steps = o.steps.map((st) => ({
    title: st.title,
    detail: toPlain(st.detail),
    html: formatMathHTML(st.detail),
  }));

  const noteMarked = bracketNote({ ...(o.note || {}), approx: ctx.hasApprox });

  // Nilai pendekatan desimal pendamping untuk batas berupa pecahan tidak bulat
  const approxBounds = ctx.decimalMode ? [] : (o.critical || []).filter((r) => !ratIsInt(r));
  const approxMarked = approxBounds
    .map((r) => `${M(ctx.fmt(r))} ≈ ${M(formatDecimalComma(r))}`)
    .join(';  ');

  const graphLabels =
    critical.length > 0 && o.status !== 'EMPTY' && o.status !== 'ALL_REAL' ? o.critical.map(ctx.fmt) : [];
  const graphExplanation = toPlain(
    buildGraphExplanation(meta, o.status, meta.op, graphLabels, meta.aIsZero)
  );

  return {
    status: o.status,
    notation: {
      interval: toPlain(o.interval),
      setBuilder: toPlain(o.setBuilder),
      intervalHTML: formatMathHTML(o.interval),
      setBuilderHTML: formatMathHTML(o.setBuilder),
      approxText: toPlain(approxMarked),
      approxHTML: formatMathHTML(approxMarked),
    },
    steps,
    intervalNote: toPlain(noteMarked),
    intervalNoteHTML: formatMathHTML(noteMarked),
    rawInput: meta.rawInput,
    graphExplanation,
    display: {
      expression: toPlain(meta.expression),
      expressionHTML: formatMathHTML(M(meta.expression)),
      curveLabel: toPlain(meta.curveLabel),
      lineLabel: toPlain(meta.lineLabel),
      lineValue: toPlain(ctx.fmt(meta.c)),
    },
    numberLine: {
      intervals,
      points: pts.map((p) => ({ x: ratToNumber(p.x), filled: p.filled })),
      labels: pts.map((p) => toPlain(ctx.fmt(p.x))),
    },
    graphData: {
      xMin,
      xMax,
      yLine: ratToNumber(meta.c),
      criticalPoints: critical,
      shadedXIntervals: shaded,
      evaluateY: meta.evaluateY,
      vertexX: meta.aIsZero ? null : ratToNumber(ratNeg(ratDiv(meta.b, meta.a))),
      curveConstant: meta.aIsZero
        ? ratToNumber(meta.type === 'absolute' ? ratAbs(meta.b) : meta.b)
        : null,
    },
  };
}

const ALL_INTERVAL = [{ from: null, to: null, fromInclusive: false, toInclusive: false }];

function constantResult(ctx, meta, steps, isTrue) {
  steps.push({
    title: 'Kesimpulan',
    detail: isTrue
      ? `Pernyataan bernilai BENAR untuk setiap x, sehingga semua bilangan real memenuhi: ${M('(-∞, ∞)')}.`
      : `Pernyataan bernilai SALAH untuk setiap x, sehingga tidak ada bilangan real yang memenuhi: ${M('∅')}.`,
  });
  return buildResult(ctx, meta, {
    status: isTrue ? 'ALL_REAL' : 'EMPTY',
    interval: isTrue ? '(-∞, ∞)' : '∅',
    setBuilder: isTrue ? '{ x ∈ ℝ }' : '∅',
    steps,
    intervals: isTrue ? ALL_INTERVAL : [],
    points: [],
    critical: [],
    fallbackCenter: 0,
    note: isTrue ? { hasInfinity: true } : { empty: true },
  });
}

/** Langkah 1: bentuk pertidaksamaan + catatan evaluasi / penyederhanaan input. */
function firstStep(ctx, meta) {
  const lines = [M(meta.expression)];
  for (const name of ['a', 'b', 'c']) {
    const inp = meta.inputs[name];
    const rawM = RAW(inp.raw);
    let note = null;
    // Kurung catatan dibuat besar jika input memuat pecahan bertumpuk
    const np = (text) => (inp.raw.includes('/') ? `${MARK.PAO}${text}${MARK.PAC}` : `(${text})`);
    if (inp.isPower) {
      note = inp.isApprox ? np(`hasil dari ${rawM}, nilai pendekatan`) : np(`hasil dari ${rawM}`);
    } else if (inp.isFraction && !ctx.decimalMode) {
      const normalized = inp.raw.replace(/\s+/g, '').replace(/^\((.*)\)$/, '$1').replace(/^\+/, '');
      if (normalized !== toPlain(ctx.fmt(inp.value))) note = np(`disederhanakan dari ${rawM}`);
    }
    if (note) {
      const sign = inp.isPower && inp.isApprox ? '≈' : '=';
      lines.push(`${M(`${name} ${sign} ${ctx.fmt(inp.value)}`)} ${note}`);
    }
  }
  return { title: 'Bentuk Pertidaksamaan', detail: lines.join('\n') };
}

/* ------------------------------ Linear ----------------------------- */

function solveLinear(ctx, meta) {
  const { a, b, op, c } = meta;
  const { fmt } = ctx;
  const sym = opSymbol(op);
  const steps = [firstStep(ctx, meta)];

  if (meta.aIsZero) {
    const isTrue = evalComparison(b, op, c);
    steps.push({
      title: 'Evaluasi Koefisien x (a = 0)',
      detail:
        `Karena a = 0, suku ${M('0x')} bernilai 0 untuk setiap x, jadi pertidaksamaan menjadi pernyataan konstan ` +
        `${M(`${fmt(b)} ${sym} ${fmt(c)}`)} yang bernilai ${isTrue ? 'BENAR' : 'SALAH'}. (Tidak ada pembagian dengan a.)`,
    });
    return constantResult(ctx, meta, steps, isTrue);
  }

  const res = inequalitySteps(ctx, a, b, op, c);
  steps.push({ title: 'Pindah Ruas', detail: res.moveLine });
  steps.push({
    title: res.flipped ? 'Bagi dengan Koefisien a (Balik Tanda)' : 'Bagi dengan Koefisien a',
    detail: res.divLine,
  });

  const x0 = res.x0;
  const finalOp = res.finalOp;
  const inclusive = finalOp === '<=' || finalOp === '>=';
  const isGreater = finalOp === '>' || finalOp === '>=';
  const x0Str = fmt(x0);
  const interval = isGreater
    ? `${inclusive ? '[' : '('}${x0Str}, ∞)`
    : `(-∞, ${x0Str}${inclusive ? ']' : ')'}`;

  steps.push({
    title: 'Himpunan Penyelesaian',
    detail: `${M(`x ${opSymbol(finalOp)} ${x0Str}`)}${ctx.approxSuffix(x0)}, ditulis dalam notasi interval: ${M(interval)}.`,
  });

  return buildResult(ctx, meta, {
    status: 'NORMAL',
    interval,
    setBuilder: `{ x ∈ ℝ | x ${opSymbol(finalOp)} ${x0Str} }`,
    steps,
    intervals: isGreater
      ? [{ from: x0, to: null, fromInclusive: inclusive, toInclusive: false }]
      : [{ from: null, to: x0, fromInclusive: false, toInclusive: inclusive }],
    points: [{ x: x0, filled: inclusive }],
    critical: [x0],
    note: { boundaries: [{ label: x0Str, inclusive }], hasInfinity: true },
  });
}

/* ------------------------------ Mutlak ----------------------------- */

function solveAbsolute(ctx, meta) {
  const { a, b, op, c } = meta;
  const { fmt } = ctx;
  const sym = opSymbol(op);
  const inner = meta.inner;
  const steps = [firstStep(ctx, meta)];

  // a = 0 -> |b| [op] c
  if (meta.aIsZero) {
    const absB = ratAbs(b);
    const isTrue = evalComparison(absB, op, c);
    steps.push({
      title: 'Evaluasi Koefisien x (a = 0)',
      detail:
        `Karena a = 0, ekspresi di dalam mutlak tinggal konstanta: ${M(`|${fmt(b)}| = ${fmt(absB)}`)}. ` +
        `Pernyataan ${M(`${fmt(absB)} ${sym} ${fmt(c)}`)} bernilai ${isTrue ? 'BENAR' : 'SALAH'}. (Tidak ada pembagian dengan a.)`,
    });
    return constantResult(ctx, meta, steps, isTrue);
  }

  const vertex = ratNeg(ratDiv(b, a));

  // c < 0
  if (ratSign(c) < 0) {
    const isAllReal = op === '>' || op === '>=';
    steps.push({
      title: 'Analisis Kasus Khusus (c < 0)',
      detail: `Nilai mutlak ${M(`|${inner}|`)} selalu ≥ 0 untuk setiap ${M('x ∈ ℝ')}, sedangkan ${M(`c = ${fmt(c)} < 0`)}.`,
    });
    steps.push({
      title: 'Kesimpulan',
      detail: isAllReal
        ? `Karena bilangan non-negatif selalu ${M(`${sym} ${fmt(c)}`)}, seluruh bilangan real memenuhi: ${M('(-∞, ∞)')}.`
        : `Tidak mungkin nilai mutlak (≥ 0) bernilai ${M(`${sym} ${fmt(c)}`)}, sehingga himpunan penyelesaian kosong: ${M('∅')}.`,
    });
    return buildResult(ctx, meta, {
      status: isAllReal ? 'ALL_REAL' : 'EMPTY',
      interval: isAllReal ? '(-∞, ∞)' : '∅',
      setBuilder: isAllReal ? '{ x ∈ ℝ }' : '∅',
      steps,
      intervals: isAllReal ? ALL_INTERVAL : [],
      points: [],
      critical: [],
      fallbackCenter: ratToNumber(vertex),
      note: isAllReal ? { hasInfinity: true } : { empty: true },
    });
  }

  // c = 0
  if (ratIsZero(c)) {
    const x0 = vertex;
    const x0Str = fmt(x0);
    const base = { critical: [x0] };

    if (op === '<') {
      steps.push({
        title: 'Analisis Kasus Khusus (c = 0, operator <)',
        detail: `Karena ${M(`|${inner}|`)} ≥ 0, tidak ada nilai x yang membuat ${M(`|${inner}| < 0`)}.`,
      });
      return buildResult(ctx, meta, {
        ...base,
        status: 'EMPTY',
        interval: '∅',
        setBuilder: '∅',
        steps,
        intervals: [],
        points: [],
        note: { empty: true },
      });
    }
    if (op === '<=') {
      steps.push({
        title: 'Analisis Kasus Khusus (c = 0, operator ≤)',
        detail: `Karena ${M(`|${inner}|`)} ≥ 0, kondisi ${M(`|${inner}| ≤ 0`)} hanya terpenuhi saat ${M(`${inner} = 0`)} → ${M(`x = ${x0Str}`)}${ctx.approxSuffix(x0)}.`,
      });
      return buildResult(ctx, meta, {
        ...base,
        status: 'SINGLE_POINT',
        interval: `{${x0Str}}`,
        setBuilder: `{ x ∈ ℝ | x = ${x0Str} }`,
        steps,
        intervals: [],
        shaded: [{ from: x0, to: x0 }],
        points: [{ x: x0, filled: true }],
        note: { single: true },
      });
    }
    if (op === '>=') {
      steps.push({
        title: 'Analisis Kasus Khusus (c = 0, operator ≥)',
        detail: `Nilai mutlak ${M(`|${inner}| ≥ 0`)} selalu bernilai benar untuk setiap ${M('x ∈ ℝ')}.`,
      });
      return buildResult(ctx, meta, {
        ...base,
        status: 'ALL_REAL',
        interval: '(-∞, ∞)',
        setBuilder: '{ x ∈ ℝ }',
        steps,
        intervals: ALL_INTERVAL,
        points: [],
        note: { hasInfinity: true },
      });
    }
    steps.push({
      title: 'Analisis Kasus Khusus (c = 0, operator >)',
      detail: `${M(`|${inner}| > 0`)} terpenuhi untuk semua x kecuali saat ${M(`${inner} = 0`)} (${M(`x = ${x0Str}`)}${ctx.approxSuffix(x0)}).`,
    });
    return buildResult(ctx, meta, {
      ...base,
      status: 'NORMAL',
      interval: `(-∞, ${x0Str}) ∪ (${x0Str}, ∞)`,
      setBuilder: `{ x ∈ ℝ | x ≠ ${x0Str} }`,
      steps,
      intervals: [
        { from: null, to: x0, fromInclusive: false, toInclusive: false },
        { from: x0, to: null, fromInclusive: false, toInclusive: false },
      ],
      points: [{ x: x0, filled: false }],
      note: { boundaries: [{ label: x0Str, inclusive: false }], hasInfinity: true },
    });
  }

  // c > 0 -> Kasus 1 / Kasus 2 / penggabungan
  const isIntersection = op === '<' || op === '<=';
  const inclusive = op === '<=' || op === '>=';
  const negA = ratNeg(a);
  const negB = ratNeg(b);
  const cStr = fmt(c);

  const distanceIdeas = {
    '>=': `berjarak minimal ${M(cStr)} dari 0 (mencapai atau melewati batas ${M(cStr)}, sehingga titik batas ikut masuk)`,
    '>': `berjarak lebih dari ${M(cStr)} dari 0 (melewati batas ${M(cStr)}, titik batas tidak termasuk)`,
    '<=': `berjarak maksimal ${M(cStr)} dari 0 (tidak melebihi batas ${M(cStr)}, sehingga titik batas ikut masuk)`,
    '<': `berjarak kurang dari ${M(cStr)} dari 0 (di dalam batas ${M(cStr)}, titik batas tidak termasuk)`,
  };

  steps.push({
    title: 'Ide Harga Mutlak',
    detail: isIntersection
      ? `${M(`|${inner}| ${sym} ${cStr}`)} berarti nilai ${M(inner)} ${distanceIdeas[op]}. Bentuk ini dipecah menjadi dua pertidaksamaan yang HARUS benar bersamaan: ${M(`${PAREN(inner)} ${sym} ${cStr}`)} DAN ${M(`-${PAREN(inner)} ${sym} ${cStr}`)}.`
      : `${M(`|${inner}| ${sym} ${cStr}`)} berarti nilai ${M(inner)} ${distanceIdeas[op]}. Bentuk ini dipecah menjadi dua pertidaksamaan yang CUKUP salah satu benar: ${M(`${PAREN(inner)} ${sym} ${cStr}`)} ATAU ${M(`-${PAREN(inner)} ${sym} ${cStr}`)}.`,
  });

  const case1 = inequalitySteps(ctx, a, b, op, c);
  const case2 = inequalitySteps(ctx, negA, negB, op, c);
  const expanded = formatLinearExpression(ctx, negA, negB);

  steps.push({
    title: 'Kasus 1: ax + b',
    detail: `Ambil ${M(inner)} apa adanya: ${M(`${inner} ${sym} ${cStr}`)}\n${case1.detail}`,
  });
  steps.push({
    title: 'Kasus 2: -(ax + b)',
    detail: `Ambil lawannya: ${M(`-${PAREN(inner)} ${sym} ${cStr}`)} → ${M(`${expanded} ${sym} ${cStr}`)}\n${case2.detail}`,
  });

  const x1 = case1.x0;
  const x2 = case2.x0;
  const left = ratCmp(x1, x2) <= 0 ? x1 : x2;
  const right = ratCmp(x1, x2) <= 0 ? x2 : x1;
  const leftStr = fmt(left);
  const rightStr = fmt(right);
  const caseSummary =
    `Hasil Kasus 1: ${M(`x ${opSymbol(case1.finalOp)} ${fmt(x1)}`)}${ctx.approxSuffix(x1)}. ` +
    `Hasil Kasus 2: ${M(`x ${opSymbol(case2.finalOp)} ${fmt(x2)}`)}${ctx.approxSuffix(x2)}.`;

  if (isIntersection) {
    const cmpSym = inclusive ? '≤' : '<';
    const interval = `${inclusive ? '[' : '('}${leftStr}, ${rightStr}${inclusive ? ']' : ')'}`;
    steps.push({
      title: 'Penggabungan (Irisan)',
      detail:
        `${caseSummary}\nKarena tandanya ${M(sym)}, kedua syarat harus benar sekaligus, maka diambil IRISAN (bagian yang sama-sama memenuhi): ` +
        `${M(`${leftStr} ${cmpSym} x ${cmpSym} ${rightStr}`)} → ${M(interval)}.`,
    });
    return buildResult(ctx, meta, {
      status: 'NORMAL',
      interval,
      setBuilder: `{ x ∈ ℝ | ${leftStr} ${cmpSym} x ${cmpSym} ${rightStr} }`,
      steps,
      intervals: [{ from: left, to: right, fromInclusive: inclusive, toInclusive: inclusive }],
      points: [
        { x: left, filled: inclusive },
        { x: right, filled: inclusive },
      ],
      critical: [left, right],
      note: {
        boundaries: [
          { label: leftStr, inclusive },
          { label: rightStr, inclusive },
        ],
      },
    });
  }

  const leftSym = inclusive ? '≤' : '<';
  const rightSym = inclusive ? '≥' : '>';
  const interval = `(-∞, ${leftStr}${inclusive ? ']' : ')'} ∪ ${inclusive ? '[' : '('}${rightStr}, ∞)`;
  steps.push({
    title: 'Penggabungan (Gabungan)',
    detail:
      `${caseSummary}\nKarena tandanya ${M(sym)}, cukup salah satu syarat benar, maka diambil GABUNGAN (semua bagian yang memenuhi salah satunya): ` +
      `${M(`x ${leftSym} ${leftStr}`)} atau ${M(`x ${rightSym} ${rightStr}`)} → ${M(interval)}.`,
  });
  return buildResult(ctx, meta, {
    status: 'NORMAL',
    interval,
    setBuilder: `{ x ∈ ℝ | x ${leftSym} ${leftStr} atau x ${rightSym} ${rightStr} }`,
    steps,
    intervals: [
      { from: null, to: left, fromInclusive: false, toInclusive: inclusive },
      { from: right, to: null, fromInclusive: inclusive, toInclusive: false },
    ],
    points: [
      { x: left, filled: inclusive },
      { x: right, filled: inclusive },
    ],
    critical: [left, right],
    note: {
      boundaries: [
        { label: leftStr, inclusive },
        { label: rightStr, inclusive },
      ],
      hasInfinity: true,
    },
  });
}

/* ------------------------------ Utama ------------------------------ */

function solveInequality(input) {
  const { a, b, c, decimalMode, hasApprox, inputs } = validateInput(input || {});
  const { type, op } = input;
  const ctx = makeCtx(decimalMode, hasApprox);

  const aF = ratToNumber(a);
  const bF = ratToNumber(b);
  const evaluateY = (x) => {
    if (typeof x !== 'number' || !Number.isFinite(x)) {
      throw new TypeError('x must be a finite number.');
    }
    const raw = type === 'linear' ? aF * x + bF : Math.abs(aF * x + bF);
    return cleanFloat(raw);
  };

  const aIsZero = ratIsZero(a);
  const inner = formatLinearExpression(ctx, a, b);
  const sym = opSymbol(op);

  // Ekspresi Langkah 1 / pratinjau: input pangkat ditampilkan apa adanya (dengan <sup>)
  const rawA = rawMagnitude(inputs.a.raw, a);
  const rawB = rawMagnitude(inputs.b.raw, b);
  const rawC = rawMagnitude(inputs.c.raw, c);
  const innerShown = formatLinearExpression(ctx, a, b, rawA, rawB);
  const cShown = rawC ? `${ratSign(c) < 0 ? '-' : ''}${rawC}` : ctx.fmt(c);
  const expression =
    type === 'linear' ? `${innerShown} ${sym} ${cShown}` : `|${innerShown}| ${sym} ${cShown}`;

  let curveLabel;
  if (aIsZero) {
    curveLabel =
      type === 'linear'
        ? `y = ${ctx.fmt(b)}`
        : `y = |${ctx.fmt(b)}| = ${ctx.fmt(ratAbs(b))}`;
  } else {
    curveLabel = type === 'linear' ? `y = ${inner}` : `y = |${inner}|`;
  }

  const rawInput = {};
  for (const name of ['a', 'b', 'c']) rawInput[name] = inputs[name].raw;

  const meta = {
    type, a, b, c, op, aIsZero, inner, expression, curveLabel, inputs, rawInput,
    lineLabel: `y = ${ctx.fmt(c)}`,
    evaluateY,
  };

  return type === 'linear' ? solveLinear(ctx, meta) : solveAbsolute(ctx, meta);
}

const Rational = {
  make: rat,
  add: ratAdd,
  sub: ratSub,
  mul: ratMul,
  div: ratDiv,
  neg: ratNeg,
  abs: ratAbs,
  cmp: ratCmp,
  gcd,
  toNumber: ratToNumber,
  format: formatRat,
};

if (typeof window !== 'undefined') {
  window.MathApp = window.MathApp || {};
  window.MathApp.solveInequality = solveInequality;
  window.MathApp.parseNumberInput = parseNumberInput;
  window.MathApp.formatMathHTML = formatMathHTML;
  window.MathApp.formatRawHTML = formatRawHTML;
  window.MathApp.Rational = Rational;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { solveInequality, parseNumberInput, formatMathHTML, formatRawHTML, Rational };
}
})();
