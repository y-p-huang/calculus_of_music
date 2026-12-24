(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const F0 = 261.63;
  const all = Fourier.PARTIALS;
  const { amps, step } = Fourier.toneSpectrum(F0);
  const slider = $('cutoff');
  const keptPartials = () => all.filter((p) => p.mult * F0 <= Number(slider.value));

  const wavePlot = new Plot($('plot-wave'), {
    x: [0, 20], y: [-1, 1], height: 250, xLabel: 'Time (milliseconds)', yLabel: 'Amplitude',
    readX: (ms) => `${ms.toFixed(2)} ms`,
  });
  const spectrumPlot = new Plot($('plot-spectrum'), {
    x: [0, 3000], y: [0, 0.7], height: 250, snapToPeaks: true, xLabel: 'Frequency (Hz)', yLabel: 'Amplitude',
    readX: (v) => `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })} Hz`,
  });

  Sound.button($('play-original'), () => Sound.richTone({ f: F0, partials: all }));
  const filtered = Sound.button($('play-filtered'), () => Sound.richTone({ f: F0, partials: keptPartials() }));

  function show() {
    const cutoff = Number(slider.value);
    const kept = keptPartials();
    $('cutoff-out').textContent = `${cutoff} Hz`;
    slider.setAttribute('aria-valuetext', `${cutoff} hertz`);
    for (const chip of document.querySelectorAll('[data-cutoff]')) {
      chip.setAttribute('aria-pressed', String(Number(chip.dataset.cutoff) === cutoff));
    }
    $('kept').textContent = kept.length === 0
      ? 'Every sine wave in this tone is above the cutoff, so nothing is left: the filtered sound is silent.'
      : `The filter keeps ${kept.length} of the ${all.length} sine waves in this tone.`;
    wavePlot.set({
      series: [
        { name: 'Original', tone: 's2', fn: (ms) => Fourier.toneAt(ms / 1000, F0) },
        { name: 'Filtered', tone: 's3', fn: (ms) => Fourier.toneAt(ms / 1000, F0, kept) },
      ],
      label: `Original waveform and the filtered waveform built from ${kept.length} of ${all.length} sine waves.`,
    });
    spectrumPlot.set({
      series: [
        { name: 'Original', tone: 's2', ys: amps, step, fill: true },
        { name: 'Filtered', tone: 's3', ys: amps.map((a, k) => (k * step > cutoff ? 0 : a)), step, fill: true },
      ],
      lines: [{ x: cutoff, text: `Cutoff = ${cutoff} Hz` }],
      label: `Spectrum with a cutoff at ${cutoff} hertz. Spikes above the cutoff are removed.`,
    });
    filtered.update({ f: F0, partials: kept });
  }

  slider.addEventListener('input', show);
  for (const chip of document.querySelectorAll('[data-cutoff]')) {
    chip.addEventListener('click', () => {
      slider.value = chip.dataset.cutoff;
      show();
    });
  }
  show();
})();
