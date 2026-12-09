(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs, textContent) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
      }
    }
    if (textContent !== undefined && textContent !== null) {
      node.textContent = textContent;
    }
    return node;
  }

  function formatDisplayNum(num) {
    const clean = Object.is(num, -0) ? 0 : Number(num.toFixed(2));
    return clean < 0 ? `\u2212${Math.abs(clean)}` : String(clean);
  }

  /* ------------------------------------------------------------------
     1. Simulasi Mini Interaktif: |x - 2| <= c
     ------------------------------------------------------------------ */
  function initSimulation() {
    const card = document.getElementById('simulasi');
    const slider = document.getElementById('sim-c-slider');
    const cOutput = document.getElementById('sim-c-output');
    const exprEl = document.getElementById('sim-expression');
    const intervalEl = document.getElementById('sim-interval');
    const hpEl = document.getElementById('sim-hp');
    const noteEl = document.getElementById('sim-note');
    const svgBox = document.getElementById('sim-svg-container');
    const solverLink = document.getElementById('sim-solver-link');
    const quickBtns = Array.from(document.querySelectorAll('.sim-tick-btn'));
    const scrollSimBtn = document.getElementById('btn-scroll-sim');

    if (!card || !slider || !svgBox) return;

    const minC = Number(slider.min);
    const maxC = Number(slider.max);

    function renderMiniNumberLine(c) {
      svgBox.innerHTML = '';

      const width = 520;
      const height = 108;
      const axisLeft = 30;
      const axisRight = width - 30;
      const axisY = 66;
      const xMin = -4;
      const xMax = 8;
      const mapX = (x) => axisLeft + ((x - xMin) / (xMax - xMin)) * (axisRight - axisLeft);

      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`,
        role: 'img',
        'aria-label': `Garis bilangan mini untuk |x - 2| <= ${c}`,
      });

      // Sumbu dasar & panah kiri-kanan
      svg.appendChild(
        svgEl('line', {
          x1: axisLeft,
          y1: axisY,
          x2: axisRight,
          y2: axisY,
          stroke: '#64748b',
          'stroke-width': 2.2,
        })
      );
      svg.appendChild(
        svgEl('polygon', {
          points: `${axisLeft - 9},${axisY} ${axisLeft + 2},${axisY - 4.5} ${axisLeft + 2},${axisY + 4.5}`,
          fill: '#64748b',
        })
      );
      svg.appendChild(
        svgEl('polygon', {
          points: `${axisRight + 9},${axisY} ${axisRight - 2},${axisY - 4.5} ${axisRight - 2},${axisY + 4.5}`,
          fill: '#64748b',
        })
      );

      // Tick bilangan bulat -3 .. 7
      for (let t = -3; t <= 7; t++) {
        const px = mapX(t);
        const isCenter = t === 2;
        svg.appendChild(
          svgEl('line', {
            x1: px,
            y1: axisY - (isCenter ? 6 : 4.5),
            x2: px,
            y2: axisY + (isCenter ? 6 : 4.5),
            stroke: isCenter ? '#475569' : '#94a3b8',
            'stroke-width': isCenter ? 2 : 1.4,
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: px,
              y: axisY + 22,
              'text-anchor': 'middle',
              fill: isCenter ? '#0f172a' : '#64748b',
              'font-size': 11.5,
              'font-weight': isCenter ? 700 : 500,
              'font-family': 'ui-monospace, SFMono-Regular, monospace',
            },
            formatDisplayNum(t)
          )
        );
      }

      if (c < 0) {
        // Kasus Himpunan Kosong
        svg.appendChild(
          svgEl('rect', {
            x: width / 2 - 165,
            y: 14,
            width: 330,
            height: 26,
            rx: 7,
            fill: '#fef2f2',
            stroke: '#fecaca',
            'stroke-width': 1,
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: width / 2,
              y: 31,
              'text-anchor': 'middle',
              fill: '#dc2626',
              'font-size': 12.2,
              'font-weight': 700,
              'font-family': 'system-ui, -apple-system, sans-serif',
            },
            '\u2205 (Himpunan Kosong) \u2014 Tidak ada solusi real'
          )
        );
      } else if (c === 0) {
        // Kasus Titik Tunggal {2}
        const px = mapX(2);
        const pillW = 40;
        const pillY = axisY - 38;

        svg.appendChild(
          svgEl('circle', {
            cx: px,
            cy: axisY,
            r: 8,
            fill: 'rgba(5, 150, 105, 0.22)',
          })
        );
        svg.appendChild(
          svgEl('circle', {
            cx: px,
            cy: axisY,
            r: 6.5,
            fill: '#059669',
            stroke: '#064e3b',
            'stroke-width': 2,
          })
        );
        svg.appendChild(
          svgEl('rect', {
            x: px - pillW / 2,
            y: pillY,
            width: pillW,
            height: 22,
            rx: 6,
            fill: '#ecfdf5',
            stroke: '#a7f3d0',
            'stroke-width': 1,
          })
        );
        svg.appendChild(
          svgEl(
            'text',
            {
              x: px,
              y: pillY + 15,
              'text-anchor': 'middle',
              fill: '#065f46',
              'font-size': 12,
              'font-weight': 700,
              'font-family': 'ui-monospace, SFMono-Regular, monospace',
            },
            '{2}'
          )
        );
      } else {
        // Kasus Normal c > 0: selang tertutup [2 - c, 2 + c]
        const x1 = 2 - c;
        const x2 = 2 + c;
        const px1 = mapX(x1);
        const px2 = mapX(x2);

        // Halo & arsiran hijau
        svg.appendChild(
          svgEl('line', {
            x1: px1,
            y1: axisY,
            x2: px2,
            y2: axisY,
            stroke: 'rgba(5, 150, 105, 0.24)',
            'stroke-width': 13,
          })
        );
        svg.appendChild(
          svgEl('line', {
            x1: px1,
            y1: axisY,
            x2: px2,
            y2: axisY,
            stroke: '#059669',
            'stroke-width': 5,
          })
        );

        // Bulatan penuh di x1 dan x2
        for (const px of [px1, px2]) {
          svg.appendChild(
            svgEl('circle', {
              cx: px,
              cy: axisY,
              r: 6.5,
              fill: '#059669',
              stroke: '#064e3b',
              'stroke-width': 2,
            })
          );
        }

        // Label pill di atas x1 & x2 (anti-tabrakan saat c kecil seperti 0.5)
        const lbl1 = formatDisplayNum(x1);
        const lbl2 = formatDisplayNum(x2);
        const w1 = Math.max(30, lbl1.length * 8 + 14);
        const w2 = Math.max(30, lbl2.length * 8 + 14);
        const minGap = (w1 + w2) / 2 + 8;
        let c1 = px1;
        let c2 = px2;
        if (c2 - c1 < minGap) {
          const shift = (minGap - (c2 - c1)) / 2;
          c1 -= shift;
          c2 += shift;
        }
        const pillY = axisY - 38;

        const endpoints = [
          { px: px1, cx: c1, w: w1, text: lbl1 },
          { px: px2, cx: c2, w: w2, text: lbl2 },
        ];

        for (const ep of endpoints) {
          if (Math.abs(ep.cx - ep.px) > 2) {
            svg.appendChild(
              svgEl('line', {
                x1: ep.cx,
                y1: pillY + 22,
                x2: ep.px,
                y2: axisY - 8,
                stroke: '#6ee7b7',
                'stroke-width': 1.4,
                'stroke-dasharray': '2.5 2',
              })
            );
          }
          svg.appendChild(
            svgEl('rect', {
              x: ep.cx - ep.w / 2,
              y: pillY,
              width: ep.w,
              height: 22,
              rx: 6,
              fill: '#ecfdf5',
              stroke: '#a7f3d0',
              'stroke-width': 1,
            })
          );
          svg.appendChild(
            svgEl(
              'text',
              {
                x: ep.cx,
                y: pillY + 15,
                'text-anchor': 'middle',
                fill: '#065f46',
                'font-size': 12,
                'font-weight': 700,
                'font-family': 'ui-monospace, SFMono-Regular, monospace',
              },
              ep.text
            )
          );
        }
      }

      svgBox.appendChild(svg);
    }

    function updateSimulation(rawVal) {
      const c = Number(rawVal);
      const cDisp = formatDisplayNum(c);
      const pct = ((c - minC) / (maxC - minC)) * 100;

      let trackColor = '#2563eb';
      if (c < 0) trackColor = '#dc2626';
      else if (c === 0) trackColor = '#b45309';

      slider.style.background = `linear-gradient(to right, ${trackColor} 0%, ${trackColor} ${pct}%, #dbe4f0 ${pct}%, #dbe4f0 100%)`;

      cOutput.textContent = `c = ${cDisp}`;
      exprEl.innerHTML = `|x \u2212 2| \u2264 <span class="sim-c-accent">${cDisp}</span>`;

      card.classList.remove('is-empty', 'is-single');

      if (c < 0) {
        card.classList.add('is-empty');
        intervalEl.textContent = '\u2205 (Himpunan Kosong)';
        hpEl.textContent = '\u2205';
        noteEl.textContent = 'Harga mutlak tidak pernah negatif, sehingga tidak ada nilai x real yang memenuhi.';
      } else if (c === 0) {
        card.classList.add('is-single');
        intervalEl.textContent = '{2}';
        hpEl.textContent = '{ x \u2208 \u211D | x = 2 } = {2}';
        noteEl.textContent = 'Saat c = 0, jarak ke titik 2 harus tepat nol sehingga solusinya titik tunggal {2}.';
      } else {
        const x1Disp = formatDisplayNum(2 - c);
        const x2Disp = formatDisplayNum(2 + c);
        intervalEl.textContent = `[${x1Disp}, ${x2Disp}]`;
        hpEl.textContent = `{ x \u2208 \u211D | ${x1Disp} \u2264 x \u2264 ${x2Disp} }`;
        noteEl.textContent = `Jarak titik x terhadap pusat 2 paling jauh ${cDisp} satuan ke kiri maupun ke kanan.`;
      }

      for (const btn of quickBtns) {
        btn.classList.toggle('is-selected', Number(btn.dataset.c) === c);
      }

      if (solverLink) {
        solverLink.href = `solver.html?type=absolute&a=1&b=-2&op=%3C%3D&c=${encodeURIComponent(String(c))}`;
      }

      renderMiniNumberLine(c);
    }

    slider.addEventListener('input', () => updateSimulation(slider.value));

    for (const btn of quickBtns) {
      btn.addEventListener('click', () => {
        slider.value = btn.dataset.c;
        updateSimulation(slider.value);
      });
    }

    if (scrollSimBtn) {
      scrollSimBtn.addEventListener('click', () => {
        setTimeout(() => slider.focus({ preventScroll: true }), 350);
      });
    }

    updateSimulation(slider.value);
  }

  /* ------------------------------------------------------------------
     2. Tab Ringkasan Konsep Interaktif (3 Kartu / Tab)
     ------------------------------------------------------------------ */
  function initConceptTabs() {
    const tabs = Array.from(document.querySelectorAll('.concept-tab-card'));
    if (tabs.length === 0) return;

    function activateTab(selectedTab, moveFocus) {
      const targetKey = selectedTab.dataset.concept;

      for (const tab of tabs) {
        const isMatch = tab === selectedTab;
        tab.classList.toggle('is-active', isMatch);
        tab.setAttribute('aria-selected', String(isMatch));
        tab.tabIndex = isMatch ? 0 : -1;

        const panelId = tab.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel) {
          panel.hidden = !isMatch;
          panel.classList.toggle('is-active', isMatch);
        }
      }

      if (moveFocus && targetKey) {
        selectedTab.focus();
      }
    }

    for (const [index, tab] of tabs.entries()) {
      tab.addEventListener('click', () => activateTab(tab, false));

      tab.addEventListener('keydown', (e) => {
        let nextIdx = null;
        if (e.key === 'ArrowRight') nextIdx = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;

        if (nextIdx !== null) {
          e.preventDefault();
          activateTab(tabs[nextIdx], true);
        }
      });
    }
  }

  /* ------------------------------------------------------------------
     3. Animasi Scroll Ringan (IntersectionObserver)
     ------------------------------------------------------------------ */
  function initScrollReveal() {
    const items = Array.from(document.querySelectorAll('.reveal-on-scroll'));
    if (items.length === 0) return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      for (const el of items) el.classList.add('is-visible');
      return;
    }

    document.documentElement.classList.add('js-ready');

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );

    for (const el of items) {
      observer.observe(el);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initSimulation();
    initConceptTabs();
    initScrollReveal();
  });
})();
