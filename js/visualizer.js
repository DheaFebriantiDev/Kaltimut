(function () {
  'use strict';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, textContent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (textContent !== null) {
    node.textContent = textContent;
  }
  return node;
}

function formatTick(num) {
  if (Math.abs(num) < 1e-10) return '0';
  const rounded = Number(num.toFixed(2));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function niceStep(range, targetTicks = 8) {
  if (range <= 0) return 1;
  const rough = range / targetTicks;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const fraction = rough / pow10;
  let niceFraction;
  if (fraction <= 1.2) niceFraction = 1;
  else if (fraction <= 2.5) niceFraction = 2;
  else if (fraction <= 5.5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * pow10;
}

function generateTicks(min, max, targetTicks = 8) {
  const span = max - min;
  if (!(span > 0) || !Number.isFinite(span)) return { ticks: [0], step: 1 };
  const step = niceStep(span, targetTicks);
  const decimals = Math.min(15, Math.max(0, Math.ceil(-Math.log10(step))) + 2);
  const startIdx = Math.ceil(min / step - 1e-9);
  const endIdx = Math.floor(max / step + 1e-9);
  const ticks = [];
  if (endIdx - startIdx <= 60) {
    for (let k = startIdx; k <= endIdx; k++) {
      const v = k * step;
      const clean = Math.abs(v) < step * 1e-9 ? 0 : Number(v.toFixed(decimals));
      ticks.push(Object.is(clean, -0) ? 0 : clean);
    }
  }
  return { ticks, step };
}

// Format tick adaptif mengikuti orde dx / step (mis. dx < 0.01 -> -1.001, -1.000, -0.999)
function formatTickAdaptive(num, step, dx = null) {
  if (step < 0.01 || (dx !== null && dx < 0.01)) {
    const ref = step > 0 ? step : dx;
    const decimals = Math.min(12, Math.max(2, Math.ceil(-Math.log10(ref) - 1e-9)));
    const s = num.toFixed(decimals);
    return /^-0(\.0*)?$/.test(s) ? s.slice(1) : s;
  }
  return formatTick(num);
}

// Jika ada 2 titik kritis x1 < x2 (dx > 0), skala garis bilangan proporsional terhadap dx.
function computeNumberLineDomain(result) {
  const xs = [...new Set(result.numberLine.points.map((p) => p.x))]
    .filter((x) => Number.isFinite(x))
    .sort((u, v) => u - v);
  if (xs.length >= 2) {
    const x1 = xs[0];
    const x2 = xs[xs.length - 1];
    const dx = x2 - x1;
    if (dx > 0) {
      const pad = dx * 1.6;
      const xMin = x1 - pad;
      const xMax = x2 + pad;
      if (xMax > xMin) {
        return { xMin, xMax, dx, zoomed: true };
      }
    }
  }
  return {
    xMin: result.graphData.xMin,
    xMax: result.graphData.xMax,
    dx: null,
    zoomed: false,
  };
}

// Atur posisi label titik kritis agar tidak bertabrakan: geser horizontal ringan atau selang-seling vertikal.
function layoutPointLabels(items, width) {
  const gap = 8;
  const maxShift = 18;
  const clampCenter = (c, w) => Math.min(Math.max(c, w / 2 + 4), width - w / 2 - 4);
  const centers = items.map((it) => clampCenter(it.px, it.w));
  const rows = items.map(() => 0);
  if (items.length <= 1) {
    return { centers, rows, staggered: false };
  }

  const order = items.map((_, i) => i).sort((u, v) => items[u].px - items[v].px);
  const half = (i) => items[i].w / 2;

  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1];
    const cur = order[k];
    const need = centers[prev] + half(prev) + gap + half(cur) - centers[cur];
    if (need > 0 && need <= maxShift * 2) {
      centers[prev] = clampCenter(centers[prev] - need / 2, items[prev].w);
      centers[cur] = clampCenter(centers[cur] + need / 2, items[cur].w);
    }
  }

  let staggered = false;
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1];
    const cur = order[k];
    if (centers[cur] - half(cur) < centers[prev] + half(prev) + gap - 0.5) {
      centers[prev] = clampCenter(items[prev].px, items[prev].w);
      centers[cur] = clampCenter(items[cur].px, items[cur].w);
      rows[cur] = rows[prev] === 0 ? 1 : 0;
      staggered = true;
    }
  }
  return { centers, rows, staggered };
}

function renderNumberLine(container, result) {
  container.innerHTML = '';

  const width = 720;
  const padX = 42;
  const axisLeft = padX;
  const axisRight = width - padX;
  const axisSpan = axisRight - axisLeft;

  const { xMin, xMax, dx, zoomed } = computeNumberLineDomain(result);
  const domainSpan = xMax - xMin || 10;
  const mapX = (x) => axisLeft + ((x - xMin) / domainSpan) * axisSpan;

  const targetTicks = dx !== null && dx < 0.1 ? 4 : zoomed ? 7 : 8;
  const { ticks, step: tickStep } = generateTicks(xMin, xMax, targetTicks);

  // Tata letak label titik kritis (anti-tabrakan)
  const pointLabels = result.numberLine.labels || [];
  const labelTexts = result.numberLine.points.map(
    (pt, idx) => pointLabels[idx] || formatTickAdaptive(pt.x, tickStep, dx)
  );
  const pillWidths = labelTexts.map((t) => Math.max(30, t.length * 8.6 + 14));
  const labelLayout = layoutPointLabels(
    result.numberLine.points.map((pt, idx) => ({ px: mapX(pt.x), w: pillWidths[idx] })),
    width
  );
  const height = labelLayout.staggered ? 156 : 126;
  const axisY = labelLayout.staggered ? 98 : 68;

  const svg = el('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Garis bilangan untuk ${result.notation.interval}`,
  });

  // Base axis line
  svg.appendChild(
    el('line', {
      x1: axisLeft,
      y1: axisY,
      x2: axisRight,
      y2: axisY,
      stroke: '#64748b',
      'stroke-width': 2.5,
    })
  );

  // Left & right arrows on base axis
  svg.appendChild(
    el('polygon', {
      points: `${axisLeft - 10},${axisY} ${axisLeft + 2},${axisY - 5} ${axisLeft + 2},${axisY + 5}`,
      fill: '#64748b',
    })
  );
  svg.appendChild(
    el('polygon', {
      points: `${axisRight + 10},${axisY} ${axisRight - 2},${axisY - 5} ${axisRight - 2},${axisY + 5}`,
      fill: '#64748b',
    })
  );

  // Ticks
  const criticalXs = result.numberLine.points.map((p) => p.x);
  let lastTickRightPx = -Infinity;

  for (const t of ticks) {
    const px = mapX(t);
    svg.appendChild(
      el('line', {
        x1: px,
        y1: axisY - 5,
        x2: px,
        y2: axisY + 5,
        stroke: '#94a3b8',
        'stroke-width': 1.5,
      })
    );

    const tickStr = formatTickAdaptive(t, tickStep, dx);
    const estHalfW = (tickStr.length * 7.2) / 2 + 4;
    const tooCloseToCritical = !zoomed && criticalXs.some((cx) => Math.abs(mapX(cx) - px) < 26);
    if (!tooCloseToCritical && px - estHalfW >= lastTickRightPx) {
      svg.appendChild(
        el(
          'text',
          {
            x: px,
            y: axisY + 24,
            'text-anchor': 'middle',
            fill: '#64748b',
            'font-size': 12,
            'font-family': 'ui-monospace, SFMono-Regular, monospace',
          },
          tickStr
        )
      );
      lastTickRightPx = px + estHalfW;
    }
  }

  if (result.status === 'EMPTY') {
    svg.appendChild(
      el(
        'text',
        {
          x: width / 2,
          y: 32,
          'text-anchor': 'middle',
          fill: '#dc2626',
          'font-size': 14,
          'font-weight': 700,
          'font-family': 'system-ui, sans-serif',
        },
        'Himpunan Kosong (∅) — Tidak ada nilai x yang memenuhi'
      )
    );
  } else {
    for (const seg of result.numberLine.intervals) {
      const fromInf = seg.from === null;
      const toInf = seg.to === null;
      const x1 = fromInf ? axisLeft + 1 : mapX(seg.from);
      const x2 = toInf ? axisRight - 1 : mapX(seg.to);

      // Soft halo under interval
      svg.appendChild(
        el('line', {
          x1,
          y1: axisY,
          x2,
          y2: axisY,
          stroke: 'rgba(5, 150, 105, 0.25)',
          'stroke-width': 14,
          'stroke-linecap': 'butt',
        })
      );

      // Main colored interval bar
      svg.appendChild(
        el('line', {
          x1,
          y1: axisY,
          x2,
          y2: axisY,
          stroke: '#059669',
          'stroke-width': 5.5,
          'stroke-linecap': 'butt',
        })
      );

      if (fromInf) {
        svg.appendChild(
          el('polygon', {
            points: `${axisLeft - 11},${axisY} ${axisLeft + 3},${axisY - 6.5} ${axisLeft + 3},${axisY + 6.5}`,
            fill: '#059669',
          })
        );
      }
      if (toInf) {
        svg.appendChild(
          el('polygon', {
            points: `${axisRight + 11},${axisY} ${axisRight - 3},${axisY - 6.5} ${axisRight - 3},${axisY + 6.5}`,
            fill: '#059669',
          })
        );
      }
    }
  }

  if (result.status === 'ALL_REAL') {
    svg.appendChild(
      el(
        'text',
        {
          x: width / 2,
          y: 30,
          'text-anchor': 'middle',
          fill: '#059669',
          'font-size': 13.5,
          'font-weight': 700,
          'font-family': 'system-ui, sans-serif',
        },
        'Semua Bilangan Real: (-∞, ∞)'
      )
    );
  }

  // Critical points
  for (const [idx, pt] of result.numberLine.points.entries()) {
    const px = mapX(pt.x);
    const labelText = labelTexts[idx];
    const pillWidth = pillWidths[idx];
    const center = labelLayout.centers[idx];
    const row = labelLayout.rows[idx];
    const pillY = axisY - 40 - row * 28;

    if (row > 0 || Math.abs(center - px) > 3) {
      svg.appendChild(
        el('line', {
          x1: center,
          y1: pillY + 22,
          x2: px,
          y2: axisY - 9,
          stroke: '#6ee7b7',
          'stroke-width': 1.5,
          'stroke-dasharray': '2.5 2',
        })
      );
    }

    svg.appendChild(
      el('circle', {
        cx: px,
        cy: axisY,
        r: 7,
        fill: pt.filled ? '#059669' : '#ffffff',
        stroke: pt.filled ? '#064e3b' : '#059669',
        'stroke-width': pt.filled ? 2 : 3,
      })
    );

    svg.appendChild(
      el('rect', {
        x: center - pillWidth / 2,
        y: pillY,
        width: pillWidth,
        height: 22,
        rx: 6,
        fill: '#ecfdf5',
        stroke: '#a7f3d0',
        'stroke-width': 1,
      })
    );
    svg.appendChild(
      el(
        'text',
        {
          x: center,
          y: pillY + 15,
          'text-anchor': 'middle',
          fill: '#065f46',
          'font-size': 12.5,
          'font-weight': 700,
          'font-family': 'ui-monospace, SFMono-Regular, monospace',
        },
        labelText
      )
    );
  }

  container.appendChild(svg);
}

function renderCartesianGraph(container, result, params) {
  container.innerHTML = '';

  const width = 720;
  const height = 400;
  const margin = { top: 24, right: 26, bottom: 40, left: 54 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const { xMin, xMax, yLine, criticalPoints, shadedXIntervals, evaluateY } = result.graphData;
  const xSpan = xMax - xMin || 10;
  const aIsZero = result.graphData.curveConstant !== null && result.graphData.curveConstant !== undefined;

  // Sample curve points (including exact V-vertex for absolute value)
  const sampleXs = [];
  const stepsCount = 160;
  for (let i = 0; i <= stepsCount; i++) {
    sampleXs.push(xMin + (xSpan * i) / stepsCount);
  }
  const vx = result.graphData.vertexX;
  if (params.type === 'absolute' && !aIsZero && Number.isFinite(vx) && vx > xMin && vx < xMax) {
    sampleXs.push(vx);
  }
  sampleXs.sort((u, v) => u - v);

  const curvePts = sampleXs
    .map((x) => ({ x, y: evaluateY(x) }))
    .filter((pt) => Number.isFinite(pt.y));

  // Compute y range keeping y=0, y=yLine (and the flat curve when a = 0) in view
  const flatY = aIsZero ? result.graphData.curveConstant : 0;
  let rawYMin = Math.min(0, yLine, flatY);
  let rawYMax = Math.max(0, yLine, flatY);
  for (const pt of curvePts) {
    if (pt.y < rawYMin) rawYMin = pt.y;
    if (pt.y > rawYMax) rawYMax = pt.y;
  }
  const rawYSpan = Math.max(rawYMax - rawYMin, 2);
  const yPad = rawYSpan * 0.16;
  const yMin = rawYMin - yPad;
  const yMax = rawYMax + yPad;
  const ySpan = yMax - yMin;

  const mapX = (x) => margin.left + ((x - xMin) / xSpan) * plotW;
  const mapY = (y) => margin.top + plotH - ((y - yMin) / ySpan) * plotH;

  const svg = el('svg', {
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': `Grafik Kartesius pertidaksamaan dengan interval ${result.notation.interval}`,
  });

  // Clip path for plot region
  const defs = el('defs');
  const clipId = `plot-clip-${Math.random().toString(36).slice(2, 8)}`;
  const clipPath = el('clipPath', { id: clipId });
  clipPath.appendChild(
    el('rect', { x: margin.left, y: margin.top, width: plotW, height: plotH })
  );
  defs.appendChild(clipPath);
  svg.appendChild(defs);

  // Plot background
  svg.appendChild(
    el('rect', {
      x: margin.left,
      y: margin.top,
      width: plotW,
      height: plotH,
      fill: '#ffffff',
      stroke: '#cbd5e1',
      'stroke-width': 1,
    })
  );

  // Grid lines
  const { ticks: xTicks } = generateTicks(xMin, xMax, 8);
  const { ticks: yTicks } = generateTicks(yMin, yMax, 6);

  const gridGroup = el('g', { 'clip-path': `url(#${clipId})` });

  for (const xt of xTicks) {
    const px = mapX(xt);
    gridGroup.appendChild(
      el('line', {
        x1: px,
        y1: margin.top,
        x2: px,
        y2: margin.top + plotH,
        stroke: '#e2e8f0',
        'stroke-width': 1,
      })
    );
  }
  for (const yt of yTicks) {
    const py = mapY(yt);
    gridGroup.appendChild(
      el('line', {
        x1: margin.left,
        y1: py,
        x2: margin.left + plotW,
        y2: py,
        stroke: '#e2e8f0',
        'stroke-width': 1,
      })
    );
  }

  // Shaded HP regions & x-axis highlight
  const yZeroPx = mapY(0);
  for (const seg of shadedXIntervals) {
    const x1Val = seg.from === null ? xMin : seg.from;
    const x2Val = seg.to === null ? xMax : seg.to;
    const x1Px = mapX(x1Val);
    const x2Px = mapX(x2Val);
    const segW = Math.max(0, x2Px - x1Px);

    if (segW > 0) {
      gridGroup.appendChild(
        el('rect', {
          x: x1Px,
          y: margin.top,
          width: segW,
          height: plotH,
          fill: 'rgba(5, 150, 105, 0.08)',
        })
      );
      gridGroup.appendChild(
        el('rect', {
          x: x1Px,
          y: yZeroPx - 6,
          width: segW,
          height: 12,
          fill: 'rgba(5, 150, 105, 0.3)',
        })
      );
      gridGroup.appendChild(
        el('line', {
          x1: x1Px,
          y1: yZeroPx,
          x2: x2Px,
          y2: yZeroPx,
          stroke: '#059669',
          'stroke-width': 4,
        })
      );
    }
  }

  // Main Axes (x=0, y=0)
  gridGroup.appendChild(
    el('line', {
      x1: margin.left,
      y1: yZeroPx,
      x2: margin.left + plotW,
      y2: yZeroPx,
      stroke: '#334155',
      'stroke-width': 1.6,
    })
  );

  if (xMin <= 0 && xMax >= 0) {
    const xZeroPx = mapX(0);
    gridGroup.appendChild(
      el('line', {
        x1: xZeroPx,
        y1: margin.top,
        x2: xZeroPx,
        y2: margin.top + plotH,
        stroke: '#334155',
        'stroke-width': 1.6,
      })
    );
  }

  // Horizontal line y = c
  const yLinePx = mapY(yLine);
  gridGroup.appendChild(
    el('line', {
      x1: margin.left,
      y1: yLinePx,
      x2: margin.left + plotW,
      y2: yLinePx,
      stroke: '#ea580c',
      'stroke-width': 2.2,
      'stroke-dasharray': '7 5',
    })
  );

  // Curve y = ax + b or y = |ax + b|
  const polyPoints = curvePts.map((pt) => `${mapX(pt.x).toFixed(2)},${mapY(pt.y).toFixed(2)}`).join(' ');
  gridGroup.appendChild(
    el('polyline', {
      points: polyPoints,
      fill: 'none',
      stroke: '#2563eb',
      'stroke-width': 3,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    })
  );

  // Vertical dashed lines from intersection points to x-axis + markers
  const pointMetaMap = new Map(result.numberLine.points.map((p) => [p.x, p.filled]));
  for (const cx of criticalPoints) {
    const px = mapX(cx);
    gridGroup.appendChild(
      el('line', {
        x1: px,
        y1: yLinePx,
        x2: px,
        y2: yZeroPx,
        stroke: '#059669',
        'stroke-width': 1.8,
        'stroke-dasharray': '4 4',
      })
    );

    // Intersection dot on y = c
    gridGroup.appendChild(
      el('circle', {
        cx: px,
        cy: yLinePx,
        r: 4.5,
        fill: '#ea580c',
        stroke: '#ffffff',
        'stroke-width': 1.8,
      })
    );

    // Marker on x-axis only when point belongs to numberLine.points
    if (pointMetaMap.has(cx)) {
      const isFilled = pointMetaMap.get(cx);
      gridGroup.appendChild(
        el('circle', {
          cx: px,
          cy: yZeroPx,
          r: 5.5,
          fill: isFilled ? '#059669' : '#ffffff',
          stroke: '#059669',
          'stroke-width': 2.5,
        })
      );
    }
  }

  svg.appendChild(gridGroup);

  // Axis numeric labels (outside clip)
  for (const xt of xTicks) {
    const px = mapX(xt);
    svg.appendChild(
      el(
        'text',
        {
          x: px,
          y: margin.top + plotH + 18,
          'text-anchor': 'middle',
          fill: '#475569',
          'font-size': 11.5,
          'font-family': 'ui-monospace, SFMono-Regular, monospace',
        },
        formatTick(xt)
      )
    );
  }

  for (const yt of yTicks) {
    const py = mapY(yt);
    svg.appendChild(
      el(
        'text',
        {
          x: margin.left - 8,
          y: py + 4,
          'text-anchor': 'end',
          fill: '#475569',
          'font-size': 11.5,
          'font-family': 'ui-monospace, SFMono-Regular, monospace',
        },
        formatTick(yt)
      )
    );
  }

  // Axis titles
  svg.appendChild(
    el(
      'text',
      {
        x: margin.left + plotW - 6,
        y: margin.top + plotH + 33,
        'text-anchor': 'end',
        fill: '#334155',
        'font-size': 12,
        'font-weight': 700,
      },
      'x'
    )
  );
  svg.appendChild(
    el(
      'text',
      {
        x: margin.left - 10,
        y: margin.top + 10,
        'text-anchor': 'end',
        fill: '#334155',
        'font-size': 12,
        'font-weight': 700,
      },
      'y'
    )
  );

  // Tag y = c near right edge
  const labelY = Math.min(Math.max(yLinePx - 7, margin.top + 14), margin.top + plotH - 8);
  svg.appendChild(
    el(
      'text',
      {
        x: margin.left + plotW - 8,
        y: labelY,
        'text-anchor': 'end',
        fill: '#c2410c',
        'font-size': 12,
        'font-weight': 700,
        'font-family': 'ui-monospace, SFMono-Regular, monospace',
      },
      `y = ${(result.display && result.display.lineValue) || formatTick(yLine)}`
    )
  );

  container.appendChild(svg);
}

if (typeof window !== 'undefined') {
  window.MathApp = window.MathApp || {};
  window.MathApp.renderNumberLine = renderNumberLine;
  window.MathApp.renderCartesianGraph = renderCartesianGraph;
}
})();
