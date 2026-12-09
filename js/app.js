document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const {
    solveInequality,
    parseNumberInput,
    formatRawHTML,
    renderNumberLine,
    renderCartesianGraph,
  } = window.MathApp || {};

const OP_SYMBOLS = {
  '<': '<',
  '<=': '≤',
  '>': '>',
  '>=': '≥',
};

const STATUS_META = {
  NORMAL: { className: 'status-normal', label: 'Solusi Normal' },
  EMPTY: { className: 'status-empty', label: 'Himpunan Kosong (∅)' },
  ALL_REAL: { className: 'status-all-real', label: 'Semua Bilangan Real (ℝ)' },
  SINGLE_POINT: { className: 'status-single-point', label: 'Titik Tunggal' },
};

const state = {
  type: 'linear',
};

const els = {
  tabLinear: document.getElementById('tab-linear'),
  tabAbsolute: document.getElementById('tab-absolute'),
  form: document.getElementById('inequality-form'),
  inputA: document.getElementById('input-a'),
  inputB: document.getElementById('input-b'),
  inputOp: document.getElementById('input-op'),
  inputC: document.getElementById('input-c'),
  inputError: document.getElementById('input-error'),
  preview: document.getElementById('expression-preview'),
  presetsContainer: document.getElementById('presets-container'),
  hpCard: document.getElementById('hp-card'),
  hpInterval: document.getElementById('hp-interval'),
  hpSetBuilder: document.getElementById('hp-set-builder'),
  hpApprox: document.getElementById('hp-approx'),
  intervalNote: document.getElementById('interval-note'),
  intervalNoteBody: document.getElementById('interval-note-body'),
  stepsList: document.getElementById('steps-list'),
  numberLineContainer: document.getElementById('number-line-container'),
  cartesianGraphContainer: document.getElementById('cartesian-graph-container'),
  legendCurveLabel: document.getElementById('legend-curve-label'),
  legendLineLabel: document.getElementById('legend-line-label'),
  graphExplanation: document.getElementById('graph-explanation'),
};

const FIELDS = [
  { key: 'a', label: 'Koefisien a', input: els.inputA },
  { key: 'b', label: 'Konstanta b', input: els.inputB },
  { key: 'c', label: 'Konstanta c', input: els.inputC },
];

// Membaca input teks (bulat / desimal / pecahan). Nilai mentah dikirim ke solver
// yang melakukan perhitungan rasional eksak.
function readRawNumbers() {
  const values = {};
  const messages = [];

  for (const f of FIELDS) {
    const raw = f.input.value.trim();
    const parsed = parseNumberInput(raw, f.label);
    const bad = !parsed.valid;
    f.input.classList.toggle('is-invalid', bad);
    f.input.setAttribute('aria-invalid', String(bad));
    if (bad) messages.push(parsed.message);
    values[f.key] = raw;
  }

  if (messages.length > 0) {
    return { valid: false, message: messages.join(' ') };
  }

  return {
    valid: true,
    params: {
      type: state.type,
      a: values.a,
      b: values.b,
      op: els.inputOp.value,
      c: values.c,
    },
  };
}

function escapeHTML(text) {
  return String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

// Pratinjau: pecahan bertumpuk & pangkat (<sup>) lewat formatRawHTML dari solver.
function updateExpressionPreview(result) {
  if (result && result.display) {
    els.preview.innerHTML = result.display.expressionHTML;
    return;
  }
  const part = (value, fallback) => (value.trim() ? formatRawHTML(value) : escapeHTML(fallback));
  const aHTML = part(els.inputA.value, 'a');
  const bHTML = part(els.inputB.value, 'b');
  const cHTML = part(els.inputC.value, 'c');
  const opSym = escapeHTML(OP_SYMBOLS[els.inputOp.value] || els.inputOp.value);
  const rawInner = `${aHTML}x + ${bHTML}`;
  els.preview.innerHTML =
    state.type === 'absolute' ? `|${rawInner}| ${opSym} ${cHTML}` : `${rawInner} ${opSym} ${cHTML}`;
}

function setActiveType(type) {
  state.type = type === 'absolute' ? 'absolute' : 'linear';
  const isLinear = state.type === 'linear';

  els.tabLinear.classList.toggle('is-active', isLinear);
  els.tabLinear.setAttribute('aria-selected', String(isLinear));

  els.tabAbsolute.classList.toggle('is-active', !isLinear);
  els.tabAbsolute.setAttribute('aria-selected', String(!isLinear));
}

function classifyStep(index, total) {
  // Semua langkah sebelumnya abu-abu netral; hanya langkah terakhir (hasil akhir / Penggabungan) berwarna hijau
  return index === total - 1 ? 'step--combine' : '';
}

function renderSolution(result, params) {
  // Update HP Card
  const meta = STATUS_META[result.status] || STATUS_META.NORMAL;
  els.hpCard.classList.remove('status-normal', 'status-empty', 'status-all-real', 'status-single-point');
  els.hpCard.classList.add(meta.className);
  els.hpInterval.innerHTML = result.notation.intervalHTML;
  els.hpSetBuilder.innerHTML = result.notation.setBuilderHTML;
  if (result.notation.approxText) {
    els.hpApprox.innerHTML = `Nilai pendekatan desimal: ${result.notation.approxHTML}`;
    els.hpApprox.hidden = false;
  } else {
    els.hpApprox.innerHTML = '';
    els.hpApprox.hidden = true;
  }

  // Update Graph Legend, preview & graph explanation
  updateExpressionPreview(result);
  els.legendCurveLabel.textContent = result.display.curveLabel;
  els.legendLineLabel.textContent = result.display.lineLabel;
  els.graphExplanation.textContent = result.graphExplanation;

  // Render Steps
  els.stepsList.innerHTML = '';
  for (const [idx, step] of result.steps.entries()) {
    const li = document.createElement('li');
    li.className = `step-item ${classifyStep(idx, result.steps.length)}`.trim();

    const body = document.createElement('div');
    const titleEl = document.createElement('div');
    titleEl.className = 'step-title';
    titleEl.textContent = step.title;

    const detailEl = document.createElement('div');
    detailEl.className = 'step-detail';
    detailEl.innerHTML = step.html;

    body.appendChild(titleEl);
    body.appendChild(detailEl);
    li.appendChild(body);
    els.stepsList.appendChild(li);
  }

  // Catatan arti tanda kurung (kotak info, tanpa nomor langkah)
  if (result.intervalNote) {
    els.intervalNoteBody.innerHTML = result.intervalNoteHTML;
    els.intervalNote.hidden = false;
  } else {
    els.intervalNoteBody.innerHTML = '';
    els.intervalNote.hidden = true;
  }

  // Render Visualizations
  renderNumberLine(els.numberLineContainer, result);
  renderCartesianGraph(els.cartesianGraphContainer, result, params);
}

function solveAndRender() {
  const parsed = readRawNumbers();
  if (!parsed.valid) {
    updateExpressionPreview(null);
    els.inputError.textContent = parsed.message;
    els.inputError.hidden = false;
    return;
  }

  els.inputError.hidden = true;

  try {
    const result = solveInequality(parsed.params);
    renderSolution(result, parsed.params);
  } catch (err) {
    els.inputError.textContent = err instanceof Error ? err.message : 'Terjadi kesalahan saat menghitung.';
    els.inputError.hidden = false;
  }
}

// Event Listeners
els.tabLinear.addEventListener('click', () => {
  setActiveType('linear');
  solveAndRender();
});

els.tabAbsolute.addEventListener('click', () => {
  setActiveType('absolute');
  solveAndRender();
});

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  solveAndRender();
});

for (const inputEl of [els.inputA, els.inputB, els.inputOp, els.inputC]) {
  inputEl.addEventListener('input', solveAndRender);
  inputEl.addEventListener('change', solveAndRender);
}

els.presetsContainer.addEventListener('click', (e) => {
  const btn = e.target.closest('.preset-btn');
  if (!btn) return;

  const { type, a, b, op, c } = btn.dataset;
  setActiveType(type);
  els.inputA.value = a;
  els.inputB.value = b;
  els.inputOp.value = op;
  els.inputC.value = c;
  solveAndRender();
});

const OP_ALIASES = {
  '<': '<',
  '<=': '<=',
  '>': '>',
  '>=': '>=',
  '≤': '<=',
  '≥': '>=',
  lt: '<',
  lte: '<=',
  le: '<=',
  gt: '>',
  gte: '>=',
  ge: '>=',
};

function applyQueryParams() {
  if (!window.location.search) return;
  const params = new URLSearchParams(window.location.search);

  const typeParam = params.get('type');
  if (typeParam === 'linear' || typeParam === 'absolute') {
    setActiveType(typeParam);
  }

  if (params.has('a') && params.get('a').trim() !== '') {
    els.inputA.value = params.get('a').trim();
  }
  if (params.has('b') && params.get('b').trim() !== '') {
    els.inputB.value = params.get('b').trim();
  }
  if (params.has('op')) {
    const mappedOp = OP_ALIASES[params.get('op').trim()];
    if (mappedOp) {
      els.inputOp.value = mappedOp;
    }
  }
  if (params.has('c') && params.get('c').trim() !== '') {
    els.inputC.value = params.get('c').trim();
  }
}

// Initial render (otomatis terisi bila ada URL query params)
applyQueryParams();
solveAndRender();
});
