(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const slider = $('N');

  const plot = new Plot($('plot'), {
    x: [-Math.PI, Math.PI], y: [-4, 4], height: 330, xLabel: 't', yLabel: 'y',
    xTicks: [
      { at: -Math.PI, text: '−π' }, { at: -Math.PI / 2, text: '−π/2' }, { at: 0, text: '0' },
      { at: Math.PI / 2, text: 'π/2' }, { at: Math.PI, text: 'π' },
    ],
    readX: (t) => `t = ${t.toFixed(2)}`,
  });

  function partialSum(N) {
    return (t) => {
      let sum = 0;
      for (let n = 1; n <= N; n++) sum += ((n % 2 ? 2 : -2) / n) * Math.sin(n * t);
      return sum;
    };
  }

  function term(n) {
    const size = n === 1 ? '2' : `\\frac{2}{${n}}`;
    return `${n === 1 ? '' : n % 2 ? '+' : '-'} ${size}\\sin ${n === 1 ? '' : n}t`;
  }

  function show() {
    const N = Number(slider.value);
    $('N-out').textContent = N;
    for (const chip of $('N-chips').children) chip.setAttribute('aria-pressed', String(Number(chip.dataset.n) === N));
    plot.set({
      series: [
        { name: 'g(t) = t', tone: 'ref', fn: (t) => t },
        { name: `Sum of the first ${N} sine wave${N === 1 ? '' : 's'}`, tone: 's1', fn: partialSum(N) },
      ],
      label: `The line g(t) = t and the sum of the first ${N} terms of its Fourier sine series.`,
    });
    const terms = N <= 4
      ? Array.from({ length: N }, (_, i) => term(i + 1)).join(' ')
      : `${term(1)} ${term(2)} ${term(3)} - \\cdots ${term(N)}`;
    const tex = `S_{${N}}(t) = ${terms}`;
    if (window.katex) window.katex.render(tex, $('sum'), { displayMode: true, throwOnError: false });
  }

  for (const n of [1, 2, 3, 5, 10, 20]) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.n = n;
    chip.textContent = `N = ${n}`;
    chip.addEventListener('click', () => {
      slider.value = n;
      show();
    });
    $('N-chips').appendChild(chip);
  }
  slider.addEventListener('input', show);
  document.addEventListener('DOMContentLoaded', show);
})();
