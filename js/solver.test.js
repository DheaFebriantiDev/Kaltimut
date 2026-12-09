const assert = require('node:assert/strict');
const { solveInequality } = require('./solver.js');

function assertValidSchema(res) {
  assert.ok(['NORMAL', 'EMPTY', 'ALL_REAL', 'SINGLE_POINT'].includes(res.status), `Invalid status: ${res.status}`);
  assert.equal(typeof res.notation.interval, 'string');
  assert.equal(typeof res.notation.setBuilder, 'string');
  assert.ok(Array.isArray(res.steps) && res.steps.length > 0);
  for (const step of res.steps) {
    assert.equal(typeof step.title, 'string');
    assert.equal(typeof step.detail, 'string');
  }
  assert.ok(Array.isArray(res.numberLine.intervals));
  assert.ok(Array.isArray(res.numberLine.points));
  assert.equal(typeof res.graphData.xMin, 'number');
  assert.equal(typeof res.graphData.xMax, 'number');
  assert.ok(res.graphData.xMin < res.graphData.xMax, 'xMin must be < xMax');
  assert.equal(typeof res.graphData.yLine, 'number');
  assert.ok(Array.isArray(res.graphData.criticalPoints));
  assert.ok(Array.isArray(res.graphData.shadedXIntervals));
  assert.equal(typeof res.graphData.evaluateY, 'function');
}

// 1. Linear normal: 3x - 2 >= 4 -> interval "[2, ∞)", point x=2, filled=true
{
  const res = solveInequality({ type: 'linear', a: 3, b: -2, op: '>=', c: 4 });
  assertValidSchema(res);
  assert.equal(res.status, 'NORMAL');
  assert.equal(res.notation.interval, '[2, ∞)');
  assert.deepEqual(res.numberLine.points, [{ x: 2, filled: true }]);
  assert.deepEqual(res.numberLine.intervals, [
    { from: 2, to: null, fromInclusive: true, toInclusive: false },
  ]);
  assert.deepEqual(res.graphData.criticalPoints, [2]);
  assert.equal(res.graphData.yLine, 4);
  assert.equal(res.graphData.evaluateY(2), 4);
}

// 2. Linear negatif (balik tanda): -2x + 4 > 0 -> interval "(-∞, 2)", point x=2, filled=false
{
  const res = solveInequality({ type: 'linear', a: -2, b: 4, op: '>', c: 0 });
  assertValidSchema(res);
  assert.equal(res.status, 'NORMAL');
  assert.equal(res.notation.interval, '(-∞, 2)');
  assert.deepEqual(res.numberLine.points, [{ x: 2, filled: false }]);
  assert.deepEqual(res.numberLine.intervals, [
    { from: null, to: 2, fromInclusive: false, toInclusive: false },
  ]);
  assert.ok(res.steps.some((s) => /berbalik arah dari > menjadi </.test(s.detail)));
  assert.equal(res.graphData.evaluateY(2), 0);
}

// 3. Mutlak irisan: |x - 2| < 3 -> interval "(-1, 5)", points x=-1 (false), x=5 (false)
{
  const res = solveInequality({ type: 'absolute', a: 1, b: -2, op: '<', c: 3 });
  assertValidSchema(res);
  assert.equal(res.status, 'NORMAL');
  assert.equal(res.notation.interval, '(-1, 5)');
  assert.deepEqual(res.numberLine.points, [
    { x: -1, filled: false },
    { x: 5, filled: false },
  ]);
  assert.deepEqual(res.numberLine.intervals, [
    { from: -1, to: 5, fromInclusive: false, toInclusive: false },
  ]);
  assert.deepEqual(res.graphData.criticalPoints, [-1, 5]);
  assert.ok(res.steps.some((s) => s.title.includes('Kasus 1')));
  assert.ok(res.steps.some((s) => s.title.includes('Kasus 2')));
  assert.ok(res.steps.some((s) => /irisan/i.test(s.title) || /irisan/i.test(s.detail)));
  assert.equal(res.graphData.evaluateY(-1), 3);
  assert.equal(res.graphData.evaluateY(5), 3);
  assert.equal(res.graphData.evaluateY(2), 0);
}

// 4. Mutlak gabungan: |2x + 1| >= 5 -> interval "(-∞, -3] ∪ [2, ∞)", points x=-3 (true), x=2 (true)
{
  const res = solveInequality({ type: 'absolute', a: 2, b: 1, op: '>=', c: 5 });
  assertValidSchema(res);
  assert.equal(res.status, 'NORMAL');
  assert.equal(res.notation.interval, '(-∞, -3] ∪ [2, ∞)');
  assert.deepEqual(res.numberLine.points, [
    { x: -3, filled: true },
    { x: 2, filled: true },
  ]);
  assert.deepEqual(res.numberLine.intervals, [
    { from: null, to: -3, fromInclusive: false, toInclusive: true },
    { from: 2, to: null, fromInclusive: true, toInclusive: false },
  ]);
  assert.deepEqual(res.graphData.criticalPoints, [-3, 2]);
  assert.ok(res.steps.some((s) => s.title.includes('Kasus 1')));
  assert.ok(res.steps.some((s) => s.title.includes('Kasus 2')));
  assert.ok(res.steps.some((s) => /gabungan/i.test(s.title) || /gabungan/i.test(s.detail)));
}

// 5. Mutlak khusus kosong: |x + 1| < -2 -> status "EMPTY", interval "∅"
{
  const res = solveInequality({ type: 'absolute', a: 1, b: 1, op: '<', c: -2 });
  assertValidSchema(res);
  assert.equal(res.status, 'EMPTY');
  assert.equal(res.notation.interval, '∅');
  assert.deepEqual(res.numberLine.intervals, []);
  assert.deepEqual(res.numberLine.points, []);
  assert.deepEqual(res.graphData.shadedXIntervals, []);
}

// 6. Mutlak khusus semua real: |x + 1| >= -2 -> status "ALL_REAL", interval "(-∞, ∞)"
{
  const res = solveInequality({ type: 'absolute', a: 1, b: 1, op: '>=', c: -2 });
  assertValidSchema(res);
  assert.equal(res.status, 'ALL_REAL');
  assert.equal(res.notation.interval, '(-∞, ∞)');
  assert.deepEqual(res.numberLine.intervals, [
    { from: null, to: null, fromInclusive: false, toInclusive: false },
  ]);
  assert.deepEqual(res.numberLine.points, []);
}

// 7a. Edge case c = 0 pada harga mutlak (semua 4 operator)
{
  // |2x - 6| < 0 -> EMPTY
  const lt = solveInequality({ type: 'absolute', a: 2, b: -6, op: '<', c: 0 });
  assertValidSchema(lt);
  assert.equal(lt.status, 'EMPTY');
  assert.equal(lt.notation.interval, '∅');

  // |2x - 6| <= 0 -> SINGLE_POINT {3}
  const lte = solveInequality({ type: 'absolute', a: 2, b: -6, op: '<=', c: 0 });
  assertValidSchema(lte);
  assert.equal(lte.status, 'SINGLE_POINT');
  assert.equal(lte.notation.interval, '{3}');
  assert.deepEqual(lte.numberLine.points, [{ x: 3, filled: true }]);
  assert.deepEqual(lte.numberLine.intervals, []);

  // |2x - 6| >= 0 -> ALL_REAL
  const gte = solveInequality({ type: 'absolute', a: 2, b: -6, op: '>=', c: 0 });
  assertValidSchema(gte);
  assert.equal(gte.status, 'ALL_REAL');
  assert.equal(gte.notation.interval, '(-∞, ∞)');

  // |2x - 6| > 0 -> (-∞, 3) ∪ (3, ∞)
  const gt = solveInequality({ type: 'absolute', a: 2, b: -6, op: '>', c: 0 });
  assertValidSchema(gt);
  assert.equal(gt.status, 'NORMAL');
  assert.equal(gt.notation.interval, '(-∞, 3) ∪ (3, ∞)');
  assert.deepEqual(gt.numberLine.points, [{ x: 3, filled: false }]);
  assert.deepEqual(gt.numberLine.intervals, [
    { from: null, to: 3, fromInclusive: false, toInclusive: false },
    { from: 3, to: null, fromInclusive: false, toInclusive: false },
  ]);
}

// 7b. Edge case a = 0 pada linear dan harga mutlak
{
  // Linear: 0x + 5 > 3 -> ALL_REAL
  const linTrue = solveInequality({ type: 'linear', a: 0, b: 5, op: '>', c: 3 });
  assertValidSchema(linTrue);
  assert.equal(linTrue.status, 'ALL_REAL');
  assert.equal(linTrue.notation.interval, '(-∞, ∞)');

  // Linear: 0x + 2 <= 1 -> EMPTY
  const linFalse = solveInequality({ type: 'linear', a: 0, b: 2, op: '<=', c: 1 });
  assertValidSchema(linFalse);
  assert.equal(linFalse.status, 'EMPTY');
  assert.equal(linFalse.notation.interval, '∅');

  // Mutlak: |0x - 4| <= 5 -> | -4 | <= 5 -> ALL_REAL
  const absTrue = solveInequality({ type: 'absolute', a: 0, b: -4, op: '<=', c: 5 });
  assertValidSchema(absTrue);
  assert.equal(absTrue.status, 'ALL_REAL');
  assert.equal(absTrue.notation.interval, '(-∞, ∞)');

  // Mutlak: |0x + 3| > 3 -> 3 > 3 (false) -> EMPTY
  const absFalse = solveInequality({ type: 'absolute', a: 0, b: 3, op: '>', c: 3 });
  assertValidSchema(absFalse);
  assert.equal(absFalse.status, 'EMPTY');
  assert.equal(absFalse.notation.interval, '∅');

  // Mutlak: |0x + 0| <= 0 -> 0 <= 0 (true) -> ALL_REAL
  const absZero = solveInequality({ type: 'absolute', a: 0, b: 0, op: '<=', c: 0 });
  assertValidSchema(absZero);
  assert.equal(absZero.status, 'ALL_REAL');
}

// 8. Additional checks: negative a in absolute c > 0 & floating-point cleanup
{
  // |-2x + 4| <= 6 -> -1 <= x <= 5
  const negAbs = solveInequality({ type: 'absolute', a: -2, b: 4, op: '<=', c: 6 });
  assertValidSchema(negAbs);
  assert.equal(negAbs.status, 'NORMAL');
  assert.equal(negAbs.notation.interval, '[-1, 5]');
  assert.deepEqual(negAbs.numberLine.points, [
    { x: -1, filled: true },
    { x: 5, filled: true },
  ]);

  // Floating-point artifact test: 0.3x - 0.1 >= 0.2 -> x >= 1
  const fp = solveInequality({ type: 'linear', a: 0.3, b: -0.1, op: '>=', c: 0.2 });
  assertValidSchema(fp);
  assert.equal(fp.notation.interval, '[1, ∞)');
  assert.deepEqual(fp.numberLine.points, [{ x: 1, filled: true }]);

  // Exact fraction: 3x + 0 > 1 -> x > 1/3
  const frac = solveInequality({ type: 'linear', a: 3, b: 0, op: '>', c: 1 });
  assertValidSchema(frac);
  assert.equal(frac.notation.interval, '(1/3, ∞)');

  // Input validation
  assert.throws(() => solveInequality({ type: 'quadratic', a: 1, b: 2, op: '<', c: 3 }), TypeError);
  assert.throws(() => solveInequality({ type: 'linear', a: 'abc', b: 2, op: '<', c: 3 }), TypeError);
  assert.throws(() => solveInequality({ type: 'linear', a: '1/0', b: 2, op: '<', c: 3 }), TypeError);
  assert.throws(() => solveInequality({ type: 'linear', a: '', b: 2, op: '<', c: 3 }), TypeError);
  assert.throws(() => solveInequality({ type: 'linear', a: 1, b: 2, op: '==', c: 3 }), TypeError);
  assert.throws(() => solveInequality({ type: 'linear', a: 1, b: NaN, op: '<', c: 3 }), TypeError);
}

// ---------------------------------------------------------------
// 9. Upgrade: pecahan eksak, edge case a = 0, langkah pemula, keterangan grafik
// ---------------------------------------------------------------

function assertNoBadNumbers(res) {
  const allText = [
    res.notation.interval,
    res.notation.setBuilder,
    res.graphExplanation,
    ...res.numberLine.labels,
    ...res.steps.map((s) => `${s.title} ${s.detail}`),
  ].join(' ');
  assert.ok(!/NaN|Infinity|undefined/.test(allText), 'NaN/Infinity/undefined in text');
  for (const v of [res.graphData.xMin, res.graphData.xMax, res.graphData.yLine, ...res.graphData.criticalPoints]) {
    assert.ok(Number.isFinite(v), 'non-finite numeric in graphData');
  }
  for (const p of res.numberLine.points) assert.ok(Number.isFinite(p.x));
  assert.ok(Number.isFinite(res.graphData.evaluateY(0)));
  assert.ok(Number.isFinite(res.graphData.evaluateY(res.graphData.xMax)));
  assert.equal(typeof res.graphExplanation, 'string');
  assert.ok(res.graphExplanation.length > 0);
}

const stepText = (res) => res.steps.map((s) => `${s.title}\n${s.detail}`).join('\n');

// V1. |(1/3)x - 2| <= 6 -> [-12, 24]
{
  const res = solveInequality({ type: 'absolute', a: '1/3', b: '-2', op: '<=', c: '6' });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.status, 'NORMAL');
  assert.equal(res.notation.interval, '[-12, 24]');
  assert.deepEqual(res.numberLine.points, [
    { x: -12, filled: true },
    { x: 24, filled: true },
  ]);
  assert.deepEqual(res.graphData.criticalPoints, [-12, 24]);
  assert.equal(res.graphData.evaluateY(24), 6);
  assert.equal(res.graphData.evaluateY(-12), 6);
  assert.match(res.display.expression, /\|\(1\/3\)x - 2\| ≤ 6/);
  assert.match(res.graphExplanation, /di bawah atau menyentuh/);
}

// V2. 0x + 2 >= 4 -> EMPTY
{
  const res = solveInequality({ type: 'linear', a: 0, b: 2, op: '>=', c: 4 });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.status, 'EMPTY');
  assert.equal(res.notation.interval, '∅');
  assert.equal(res.graphData.curveConstant, 2);
  assert.equal(res.graphData.vertexX, null);
  assert.match(res.graphExplanation, /tidak pernah/);
  assert.match(res.graphExplanation, /tidak ada daerah yang diarsir/);
}

// V3. |0x - 3| < 5 -> ALL_REAL
{
  const res = solveInequality({ type: 'absolute', a: 0, b: -3, op: '<', c: 5 });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.status, 'ALL_REAL');
  assert.equal(res.notation.interval, '(-∞, ∞)');
  assert.equal(res.graphData.curveConstant, 3);
  assert.equal(res.graphData.yLine, 5);
  assert.match(res.graphExplanation, /Untuk semua nilai x, garis biru selalu/);
  assert.match(res.graphExplanation, /di bawah garis oranye/);
}

// V4. -2x + 4 > 0 -> (-∞, 2) + keterangan tanda berbalik
{
  const res = solveInequality({ type: 'linear', a: -2, b: 4, op: '>', c: 0 });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.notation.interval, '(-∞, 2)');
  const text = stepText(res);
  assert.match(text, /karena dibagi bilangan negatif, tanda pertidaksamaan berbalik arah dari > menjadi </);
  assert.match(text, /Kurangi kedua ruas dengan 4/);
  assert.match(text, /-2x > 0 - 4 → -2x > -4/);
  assert.match(text, /x < -4 \/ \(-2\) → x < 2/);
  assert.match(res.graphExplanation, /di atas garis oranye/);
}

// V5. |x - 2| < 3 -> (-1, 5) + Kasus 1 & 2 + irisan
{
  const res = solveInequality({ type: 'absolute', a: 1, b: -2, op: '<', c: 3 });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.notation.interval, '(-1, 5)');
  assert.ok(res.steps.some((s) => s.title.startsWith('Kasus 1')));
  assert.ok(res.steps.some((s) => s.title.startsWith('Kasus 2')));
  assert.ok(res.steps.some((s) => /IRISAN/.test(s.detail)));
  assert.match(stepText(res), /Tambahkan kedua ruas dengan 2/);
  // Catatan arti kurung kini terpisah dari steps (properti intervalNote)
  assert.match(res.intervalNote, /Kurung biasa/);
  assert.doesNotMatch(res.intervalNote, /Kurung siku/);
  assert.doesNotMatch(stepText(res), /Kurung biasa/);
  assert.match(res.graphExplanation, /di bawah garis oranye/);
}

// V6. |2x + 1| >= 5 -> gabungan
{
  const res = solveInequality({ type: 'absolute', a: 2, b: 1, op: '>=', c: 5 });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.notation.interval, '(-∞, -3] ∪ [2, ∞)');
  assert.ok(res.steps.some((s) => /GABUNGAN/.test(s.detail)));
  assert.match(res.intervalNote, /Kurung siku/);
  assert.match(res.intervalNote, /∞ dan -∞ selalu memakai kurung biasa/);
  assert.doesNotMatch(stepText(res), /Kurung siku/);
  assert.match(res.graphExplanation, /di atas atau menyentuh garis oranye/);
}

// V7. c < 0 pada harga mutlak
{
  const empty = solveInequality({ type: 'absolute', a: 1, b: 1, op: '<', c: -2 });
  assertValidSchema(empty);
  assertNoBadNumbers(empty);
  assert.equal(empty.status, 'EMPTY');
  assert.equal(empty.notation.interval, '∅');
  assert.deepEqual(empty.graphData.shadedXIntervals, []);

  const all = solveInequality({ type: 'absolute', a: 1, b: 1, op: '>=', c: -2 });
  assertValidSchema(all);
  assertNoBadNumbers(all);
  assert.equal(all.status, 'ALL_REAL');
  assert.equal(all.notation.interval, '(-∞, ∞)');
  assert.deepEqual(all.graphData.shadedXIntervals, [{ from: null, to: null }]);
}

// V8. Pecahan non-bulat, desimal, parser
{
  // 3x + 0 > 5 -> x > 5/3 (pecahan sederhana)
  const f = solveInequality({ type: 'linear', a: 3, b: 0, op: '>', c: 5 });
  assert.equal(f.notation.interval, '(5/3, ∞)');

  // (2/4)x - 1/2 >= 3/2 -> x >= 4
  const g = solveInequality({ type: 'linear', a: '2/4', b: '-1/2', op: '>=', c: '3/2' });
  assert.equal(g.notation.interval, '[4, ∞)');

  // -2/5 sebagai koefisien dibalik tanda
  const h = solveInequality({ type: 'linear', a: '-2/5', b: 0, op: '<', c: 1 });
  assert.equal(h.notation.interval, '(-5/2, ∞)');

  // Input desimal -> hasil desimal rapi
  const d = solveInequality({ type: 'linear', a: '3', b: '0', op: '>', c: '1.0' });
  assert.equal(d.notation.interval, '(0.3333, ∞)');
  const d2 = solveInequality({ type: 'linear', a: '0,5', b: '0', op: '<=', c: '2.25' });
  assert.equal(d2.notation.interval, '(-∞, 4.5]');

  const { parseNumberInput } = require('./solver.js');
  assert.equal(parseNumberInput('1/3').valid, true);
  assert.equal(parseNumberInput(' -2 / 5 ').valid, true);
  assert.equal(parseNumberInput('1/0').valid, false);
  assert.match(parseNumberInput('1/0', 'Koefisien a').message, /penyebut tidak boleh 0/);
  assert.equal(parseNumberInput('1/2/3').valid, false);
  assert.equal(parseNumberInput('abc').valid, false);
  assert.equal(parseNumberInput('').valid, false);
  assert.equal(parseNumberInput('1e3').valid, false);
}

// V9. Semua kombinasi (a = 0, c = 0, c < 0, pecahan) tidak menghasilkan NaN/Infinity
{
  const values = ['0', '1/3', '-2/5', '2', '-3', '1.5'];
  for (const type of ['linear', 'absolute']) {
    for (const op of ['<', '<=', '>', '>=']) {
      for (const a of values) {
        for (const b of values) {
          for (const c of values) {
            const res = solveInequality({ type, a, b, op, c });
            assertValidSchema(res);
            assertNoBadNumbers(res);
          }
        }
      }
    }
  }
}

// ---------------------------------------------------------------
// 10. Upgrade: pangkat, pecahan bertumpuk, judul langkah, catatan, desimal pendamping
// ---------------------------------------------------------------

const { parseNumberInput, formatMathHTML, formatRawHTML } = require('./solver.js');

// P1. Pangkat bulat & pecahan -> pecahan eksak
{
  const expectExact = (input, num, den) => {
    const p = parseNumberInput(input, 'Koefisien a');
    assert.equal(p.valid, true, `${input} harus valid: ${p.message}`);
    assert.equal(p.isApprox, false, `${input} harus eksak`);
    assert.deepEqual(p.value, { num: BigInt(num), den: BigInt(den) }, `${input} salah nilai`);
  };
  expectExact('2^3', 8, 1);
  expectExact('3^-2', 1, 9);
  expectExact('(1/2)^2', 1, 4);
  expectExact('-2^3', -8, 1);
  expectExact('4^(1/2)', 2, 1);
  expectExact('8^(2/3)', 4, 1);
  expectExact('27^(1/3)', 3, 1);
  expectExact('(9/16)^(1/2)', 3, 4);
  expectExact('16^(-1/2)', 1, 4);
  expectExact('(-8)^(1/3)', -2, 1);
  expectExact('2 ^ 3', 8, 1);

  // Irasional -> pendekatan float, isApprox: true
  const r2 = parseNumberInput('2^(1/2)');
  assert.equal(r2.valid, true);
  assert.equal(r2.isApprox, true);
  assert.ok(Math.abs(r2.floatValue - Math.SQRT2) < 1e-10);

  // Validasi error
  const neg = parseNumberInput('(-4)^(1/2)', 'Koefisien a');
  assert.equal(neg.valid, false);
  assert.match(neg.message, /bukan bilangan real/);
  const zeroNeg = parseNumberInput('0^-1', 'Konstanta b');
  assert.equal(zeroNeg.valid, false);
  assert.match(zeroNeg.message, /0 tidak boleh dipangkatkan/);
  assert.equal(parseNumberInput('2^3^2').valid, false);
  assert.equal(parseNumberInput('2^').valid, false);
  assert.equal(parseNumberInput('2^(1/0)').valid, false);
  assert.equal(parseNumberInput('10^20').valid, false);
  assert.throws(
    () => solveInequality({ type: 'linear', a: '(-4)^(1/2)', b: 0, op: '<', c: 1 }),
    (e) => e instanceof TypeError && /bukan bilangan real/.test(e.message)
  );

  // Solver memakai nilai pangkat: 2^3 x + 0 >= 16 -> x >= 2
  const s = solveInequality({ type: 'linear', a: '2^3', b: 0, op: '>=', c: 16 });
  assertValidSchema(s);
  assert.equal(s.notation.interval, '[2, ∞)');
  assert.match(s.steps[0].detail, /\(hasil dari 2\^3\)/);
  assert.match(s.display.expressionHTML, /<sup class="math-sup">3<\/sup>/);

  // Pangkat pecahan di HTML memakai pecahan kecil di dalam <sup>
  const html = formatRawHTML('8^(2/3)');
  assert.match(html, /<sup class="math-sup"><span class="math-frac math-frac--sm"><span class="num">2<\/span><span class="den">3<\/span><\/span><\/sup>/);

  // Hasil irasional memberi hasil pendekatan desimal tanpa NaN
  const irr = solveInequality({ type: 'linear', a: '2^(1/2)', b: 0, op: '>', c: 1 });
  assertValidSchema(irr);
  assertNoBadNumbers(irr);
  assert.match(irr.steps[0].detail, /nilai pendekatan/);
}

// P2. Catatan penyederhanaan di Langkah 1
{
  const res = solveInequality({ type: 'absolute', a: 500, b: 500, op: '>=', c: '8/50' });
  assert.match(res.steps[0].detail, /c = 4\/25 \(disederhanakan dari 8\/50\)/);
  assert.equal(res.rawInput.c, '8/50');
  assert.match(res.steps[0].html, /<span class="num">8<\/span><span class="den">50<\/span>/);

  // Tidak ada catatan jika pecahan sudah sederhana
  const simple = solveInequality({ type: 'linear', a: '1/3', b: '-2/5', op: '<', c: 1 });
  assert.doesNotMatch(simple.steps[0].detail, /disederhanakan/);

  // Catatan hasil pangkat
  const pw = solveInequality({ type: 'linear', a: '4^(1/2)', b: 0, op: '>', c: 4 });
  assert.match(pw.steps[0].detail, /a = 2 \(hasil dari 4\^\(1\/2\)\)/);
}

// P3. Pecahan besar: |500x + 500| >= 8/50 -> batas eksak + desimal pendamping
{
  const res = solveInequality({ type: 'absolute', a: 500, b: 500, op: '>=', c: '8/50' });
  assertValidSchema(res);
  assertNoBadNumbers(res);
  assert.equal(res.notation.interval, '(-∞, -3126/3125] ∪ [-3124/3125, ∞)');
  assert.deepEqual(res.numberLine.labels, ['-3126/3125', '-3124/3125']);
  const combine = res.steps.find((s) => /^Penggabungan/.test(s.title));
  assert.match(combine.detail, /-3126\/3125 \(≈ -1,0003\)/);
  assert.match(combine.detail, /-3124\/3125 \(≈ -0,9997\)/);
  assert.match(res.notation.approxText, /-3126\/3125 ≈ -1,0003/);
  assert.match(res.notation.approxText, /-3124\/3125 ≈ -0,9997/);

  // HTML: pecahan bertumpuk dengan tanda minus sejajar di kiri garis pecahan
  assert.match(
    res.notation.intervalHTML,
    /<span class="math-expr"><span class="math-sign">−<\/span><span class="math-frac"><span class="num">3126<\/span><span class="den">3125<\/span><\/span><\/span>/
  );
  assert.doesNotMatch(res.notation.intervalHTML, /3126\/3125/);
  assert.doesNotMatch(combine.html, /\d+\/\d{2,}/);
  assert.match(combine.html, /class="math-expr"/);

  // Desimal pendamping juga muncul di langkah linear
  const lin = solveInequality({ type: 'linear', a: 3, b: 0, op: '>', c: 1 });
  assert.match(lin.steps[lin.steps.length - 1].detail, /x > 1\/3 \(≈ 0,3333\)/);
}

// P4. Judul langkah tanpa prefiks "Langkah" & intervalNote terpisah
{
  const cases = [];
  for (const type of ['linear', 'absolute']) {
    for (const op of ['<', '<=', '>', '>=']) {
      for (const a of ['0', '2', '-2', '1/3']) {
        for (const b of ['0', '1', '-3']) {
          for (const c of ['-1', '0', '4', '8/50']) cases.push({ type, a, b, op, c });
        }
      }
    }
  }
  for (const input of cases) {
    const res = solveInequality(input);
    assert.ok(res.steps.every((s) => !/^Langkah /.test(s.title)), `judul berawalan "Langkah": ${JSON.stringify(input)}`);
    assert.ok(res.steps.every((s) => !/Arti Tanda Kurung/.test(s.title)));
    assert.equal(typeof res.intervalNote, 'string');
    assert.ok(res.intervalNote.length > 0);
    assert.equal(typeof res.intervalNoteHTML, 'string');
    for (const s of res.steps) {
      assert.equal(typeof s.html, 'string');
      assert.doesNotMatch(s.html, /[\uE000-\uE0FF]/, 'penanda internal bocor ke HTML');
      assert.doesNotMatch(s.detail, /[\uE000-\uE0FF]/, 'penanda internal bocor ke teks');
    }
    assert.doesNotMatch(res.intervalNoteHTML, /[\uE000-\uE0FF]/);
    assert.doesNotMatch(res.notation.intervalHTML, /[\uE000-\uE0FF]/);
  }

  const lin = solveInequality({ type: 'linear', a: -2, b: 4, op: '>', c: 0 });
  assert.deepEqual(lin.steps.map((s) => s.title), [
    'Bentuk Pertidaksamaan',
    'Pindah Ruas',
    'Bagi dengan Koefisien a (Balik Tanda)',
    'Himpunan Penyelesaian',
  ]);
  const abs = solveInequality({ type: 'absolute', a: 2, b: 1, op: '>=', c: 5 });
  assert.deepEqual(abs.steps.map((s) => s.title), [
    'Bentuk Pertidaksamaan',
    'Ide Harga Mutlak',
    'Kasus 1: ax + b',
    'Kasus 2: -(ax + b)',
    'Penggabungan (Gabungan)',
  ]);
  assert.match(abs.intervalNoteHTML, /class="math-expr"/);
}

// P5. Pembungkus .math-expr & HTML aman
{
  const res = solveInequality({ type: 'absolute', a: 500, b: 500, op: '>=', c: 4 });
  const caseCard = res.steps.find((s) => /^Kasus 2/.test(s.title));
  assert.match(caseCard.html, /<span class="math-expr">−\(500x \+ 500\) ≥ 4<\/span>/);
  assert.doesNotMatch(res.steps.map((s) => s.html).join(''), /<(?!\/?(span|sup)\b)/);
  assert.match(res.steps[0].html, /&lt;|≥/);
  assert.equal(formatMathHTML('a<b'), 'a&lt;b');
}

// P6. Ketepatan redaksi "Ide Harga Mutlak" (inklusif vs eksklusif)
{
  const ideaDetail = (op, c = 5) =>
    solveInequality({ type: 'absolute', a: 2, b: 1, op, c }).steps.find(
      (s) => s.title === 'Ide Harga Mutlak'
    ).detail;

  assert.match(
    ideaDetail('>='),
    /berjarak minimal 5 dari 0 \(mencapai atau melewati batas 5, sehingga titik batas ikut masuk\)/
  );
  assert.match(
    ideaDetail('>'),
    /berjarak lebih dari 5 dari 0 \(melewati batas 5, titik batas tidak termasuk\)/
  );
  assert.match(
    ideaDetail('<='),
    /berjarak maksimal 5 dari 0 \(tidak melebihi batas 5, sehingga titik batas ikut masuk\)/
  );
  assert.match(
    ideaDetail('<'),
    /berjarak kurang dari 5 dari 0 \(di dalam batas 5, titik batas tidak termasuk\)/
  );
}

console.log('ALL TESTS PASSED!');
