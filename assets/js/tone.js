/* Sections 3 and 4: the practice tone, with a slider for its fundamental. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const partials = Fourier.PARTIALS;
  const hasSpectrum = Boolean($('plot-spectrum'));
  const readX = (ms) => `${ms.toFixed(2)} ms`;
  const hz = (v) => `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })} Hz`;
  let f = 261.63;

  const wavePlot = new Plot($('plot') || $('plot-wave'), {
    x: [0, hasSpectrum ? 15 : 20], y: [-1, 1], height: 230,
    xLabel: 'Time (milliseconds)', yLabel: 'Amplitude', readX,
  });
  const spectrumPlot = hasSpectrum && new Plot($('plot-spectrum'), {
    x: [0, 4000], y: [0, 0.7], height: 260, snapToPeaks: true,
    xLabel: 'Frequency (Hz)', yLabel: 'Amplitude', readX: hz,
  });

  const player = Sound.button($('play'), () => Sound.richTone({ f, partials }));

  function showSpectrum() {
    const { amps, step } = Fourier.toneSpectrum(f);
    const peaks = Fourier.findPeaks(amps, step, 0.01, 20).sort((a, b) => a.freq - b.freq);
    const tallest = Math.max(...peaks.map((p) => p.amp));
    spectrumPlot.set({
      series: [{ tone: 's1', ys: amps, step, fill: true }],
      label: `Spectrum with ${peaks.length} spikes, at ${peaks.map((p) => hz(p.freq)).join(', ')}.`,
      notes: ({ svg, root, px, py }) => {
        for (const p of peaks.slice(0, 3)) {
          svg('text', { x: px(p.freq) + 6, y: py(p.amp) + 4, class: 'note' }, root).textContent = hz(p.freq);
        }
      },
    });
    $('peaks').replaceChildren(...peaks.map((p) => {
      const row = document.createElement('tr');
      for (const text of [hz(p.freq), p.amp.toFixed(3), `${Math.round((100 * p.amp) / tallest)}%`]) {
        const cell = document.createElement('td');
        cell.className = 'num';
        cell.textContent = text;
        row.appendChild(cell);
      }
      return row;
    }));
  }

  let pending = null;
  function show() {
    $('f').value = f;
    $('f-out').textContent = `${f.toFixed(2)} Hz`;
    $('f').setAttribute('aria-valuetext', `${f.toFixed(2)} hertz`);
    for (const chip of document.querySelectorAll('[data-f]')) {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.f) === f));
    }
    wavePlot.set({
      series: [{ tone: 's2', fn: (ms) => Fourier.toneAt(ms / 1000, f) }],
      label: `Bumpy waveform of a tone at ${f.toFixed(2)} hertz. It repeats every ${(1000 / f).toFixed(2)} milliseconds.`,
    });
    player.update({ f, partials });
    if (hasSpectrum) {
      clearTimeout(pending);
      pending = setTimeout(showSpectrum, 40);
    }
  }

  $('f').addEventListener('input', () => {
    f = Number($('f').value);
    show();
  });
  for (const chip of document.querySelectorAll('[data-f]')) {
    chip.addEventListener('click', () => {
      f = Number(chip.dataset.f);
      show();
    });
  }
  show();
})();
