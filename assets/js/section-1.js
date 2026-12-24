(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MIDDLE_C = 261.63;
  const wave = (s) => (ms) => s.A * Math.sin((2 * Math.PI * s.f * ms) / 1000 + s.phi);
  const readX = (ms) => `${ms.toFixed(2)} ms`;

  /* Step 1: middle C */
  const middleC = { A: 1, f: MIDDLE_C, phi: 0 };
  new Plot($('plot-c'), {
    x: [0, 20], y: [-1.2, 1.2], height: 220, xLabel: 'Time (milliseconds)', yLabel: 'Amplitude', readX,
    label: 'Graph of middle C: a smooth sine wave of height 1 that repeats about five times in 20 milliseconds.',
  }).set({ series: [{ tone: 's1', fn: wave(middleC) }] });
  Sound.button($('play-c'), () => Sound.pureTone(middleC), { seconds: 1.5 });

  /* Step 2: the sliders. phi is stored in steps of pi/12. */
  const start = { A: 1, f: MIDDLE_C, phi: 0 };
  const state = { ...start };
  const settings = () => ({ A: state.A, f: state.f, phi: (state.phi * Math.PI) / 12 });

  function piText(k) {
    if (k === 0) return '0';
    let a = k;
    let b = 12;
    while (b) [a, b] = [b, a % b];
    const top = k / a;
    const bottom = 12 / a;
    return `${top === 1 ? '' : top}π${bottom === 1 ? '' : `/${bottom}`}`;
  }

  const plot = new Plot($('plot'), {
    x: [0, 20], y: [-1.5, 1.5], height: 260, xLabel: 'Time (milliseconds)', yLabel: 'Amplitude', readX,
  });

  function measure(s) {
    return ({ svg, root, px, py, right }) => {
      if (s.A < 0.05) return;
      const T = 1000 / s.f;
      const turn = s.phi / (2 * Math.PI);
      const wrap = (v) => ((v % 1) + 1) % 1;
      const arrow = (x1, y1, x2, y2) => {
        svg('line', { x1, y1, x2, y2, class: 'dimension' }, root);
        for (const [x, y] of [[x1, y1], [x2, y2]]) {
          const line = x1 === x2 ? { x1: x - 4, x2: x + 4, y1: y, y2: y } : { x1: x, x2: x, y1: y - 5, y2: y + 5 };
          svg('line', { ...line, class: 'dimension' }, root);
        }
      };
      const peak = wrap(0.25 - turn) * T;
      arrow(px(peak), py(0), px(peak), py(s.A));
      svg('text', { x: px(peak) + 7, y: py(s.A) - 7, class: 'note' }, root).textContent = `A = ${s.A.toFixed(2)}`;
      const zero = wrap(-turn) * T;
      const y = py(-s.A - 0.2);
      arrow(px(zero), y, px(zero + T), y);
      const text = `T = 1/f = ${T.toFixed(2)} ms`;
      const fits = px(zero + T) + 130 < right;
      svg('text', { x: fits ? px(zero + T) + 8 : px(zero) - 8, y: y + 5, class: 'note', 'text-anchor': fits ? 'start' : 'end' }, root)
        .textContent = text;
    };
  }

  const player = Sound.button($('play'), () => Sound.pureTone(settings()));

  function show() {
    const s = settings();
    $('A').value = state.A;
    $('f').value = state.f;
    $('phi').value = state.phi;
    $('A-out').textContent = s.A.toFixed(2);
    $('f-out').textContent = `${s.f.toFixed(2)} Hz`;
    const phiText = state.phi === 0 ? '0 radians' : `${piText(state.phi)} ≈ ${s.phi.toFixed(4)} radians`;
    $('phi-out').textContent = phiText;
    $('phi').setAttribute('aria-valuetext', phiText);
    $('f').setAttribute('aria-valuetext', `${s.f.toFixed(2)} hertz`);
    $('equation').textContent = `g(t) = ${s.A.toFixed(2)} · sin(2π · ${s.f.toFixed(2)} · t${state.phi ? ` + ${piText(state.phi)}` : ''})`;

    plot.set({
      series: [
        { name: 'Same wave with φ = 0', tone: 'ref', fn: wave({ ...s, phi: 0 }) },
        { name: 'Your wave', tone: 's1', fn: wave(s) },
      ],
      notes: measure(s),
      label: `Graph of your wave: amplitude ${s.A.toFixed(2)}, period ${(1000 / s.f).toFixed(2)} milliseconds, phase ${phiText}.`,
    });
    player.update(s);
  }

  for (const id of ['A', 'f', 'phi']) {
    $(id).addEventListener('input', () => {
      state[id] = Number($(id).value);
      show();
    });
  }
  for (const chip of document.querySelectorAll('[data-set]')) {
    chip.addEventListener('click', () => {
      Object.assign(state, JSON.parse(chip.dataset.set));
      show();
    });
  }
  $('reset').addEventListener('click', () => {
    Object.assign(state, start);
    show();
  });
  show();
})();
