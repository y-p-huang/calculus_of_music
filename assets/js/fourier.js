/* The math behind the pages: Fourier transforms, the practice tone, and
   reading .wav files. Nothing here needs editing to run the project. */
(function () {
  'use strict';

  /* In-place FFT for lengths that are a power of two. */
  function fftPow2(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const cos = new Float64Array(n / 2);
    const sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0, w = 0; k < half; k++, w += step) {
          const a = start + k;
          const b = a + half;
          const xr = re[b] * cos[w] - im[b] * sin[w];
          const xi = re[b] * sin[w] + im[b] * cos[w];
          re[b] = re[a] - xr;
          im[b] = im[a] - xi;
          re[a] += xr;
          im[a] += xi;
        }
      }
    }
  }

  /* Bluestein's method: an exact transform for any length N, so the number of
     sine waves on the page matches what numpy.fft.rfft gives in the notebook. */
  const plans = new Map();
  function plan(n) {
    if (plans.has(n)) return plans.get(n);
    let m = 1;
    while (m < 2 * n - 1) m *= 2;
    const c = new Float64Array(n);
    const s = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const angle = (Math.PI * ((k * k) % (2 * n))) / n;
      c[k] = Math.cos(angle);
      s[k] = Math.sin(angle);
    }
    const kr = new Float64Array(m);
    const ki = new Float64Array(m);
    kr[0] = c[0];
    ki[0] = s[0];
    for (let k = 1; k < n; k++) {
      kr[k] = kr[m - k] = c[k];
      ki[k] = ki[m - k] = s[k];
    }
    fftPow2(kr, ki);
    const p = { m, c, s, kr, ki };
    if (plans.size > 3) plans.delete(plans.keys().next().value);
    plans.set(n, p);
    return p;
  }

  function dft(re, im) {
    const n = re.length;
    const { m, c, s, kr, ki } = plan(n);
    const ar = new Float64Array(m);
    const ai = new Float64Array(m);
    for (let k = 0; k < n; k++) {
      ar[k] = re[k] * c[k] + im[k] * s[k];
      ai[k] = im[k] * c[k] - re[k] * s[k];
    }
    fftPow2(ar, ai);
    for (let k = 0; k < m; k++) {
      const r = ar[k] * kr[k] - ai[k] * ki[k];
      const i = ar[k] * ki[k] + ai[k] * kr[k];
      ar[k] = r;
      ai[k] = -i; // conjugate, so the next forward FFT acts as an inverse
    }
    fftPow2(ar, ai);
    const outR = new Float64Array(n);
    const outI = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const r = ar[k] / m;
      const i = -ai[k] / m;
      outR[k] = r * c[k] + i * s[k];
      outI[k] = i * c[k] - r * s[k];
    }
    return { re: outR, im: outI };
  }

  /* Forward transform of a real signal: floor(N/2) + 1 components. */
  function rfft(signal) {
    const n = signal.length;
    const out = dft(Float64Array.from(signal), new Float64Array(n));
    const count = Math.floor(n / 2) + 1;
    return { re: out.re.slice(0, count), im: out.im.slice(0, count), n };
  }

  /* Rebuild the signal from only the first `keep` components (lowest frequencies). */
  function rebuildLowest(spectrum, keep) {
    const { re, im, n } = spectrum;
    const fr = new Float64Array(n);
    const fi = new Float64Array(n);
    const last = Math.min(keep, re.length);
    for (let k = 0; k < last; k++) {
      fr[k] = re[k];
      fi[k] = -im[k]; // conjugate in, conjugate out = inverse transform
      if (k > 0 && k < n - k) {
        fr[n - k] = re[k];
        fi[n - k] = im[k];
      }
    }
    const out = dft(fr, fi);
    const signal = new Float32Array(n);
    for (let i = 0; i < n; i++) signal[i] = out.re[i] / n;
    return signal;
  }

  /* Height of each spike = amplitude of that sine wave. */
  function amplitudes(spectrum) {
    const { re, im, n } = spectrum;
    const amps = new Float64Array(re.length);
    for (let k = 0; k < re.length; k++) {
      const single = k === 0 || 2 * k === n;
      amps[k] = ((single ? 1 : 2) * Math.hypot(re[k], im[k])) / n;
    }
    return amps;
  }

  /* The practice tone from the notebook: [amplitude, multiple of the
     fundamental, phase]. Shared by Sections 3, 4 and 5. */
  const RECIPE = [
    [1.0, 1, 0.0],
    [0.5, 2, 0.2],
    [0.33, 3, 0.4],
    [0.2, 4, 0.1],
    [0.15, 5, 0.3],
    [0.1, 6, 0.5],
    [0.08, 7, 0.6],
  ];

  function toneShape(x) {
    let sum = 0;
    for (const [amp, mult, phase] of RECIPE) sum += amp * Math.sin(mult * x + phase);
    return sum;
  }

  let peak = 0;
  for (let i = 0; i < 20000; i++) {
    peak = Math.max(peak, Math.abs(toneShape((2 * Math.PI * i) / 20000)));
  }
  const PARTIALS = RECIPE.map(([amp, mult, phase]) => ({ amp: (0.9 * amp) / peak, mult, phase }));

  function toneAt(t, fundamental, partials) {
    let sum = 0;
    for (const p of partials || PARTIALS) {
      sum += p.amp * Math.sin(2 * Math.PI * fundamental * p.mult * t + p.phase);
    }
    return sum;
  }

  /* Spectrum of the practice tone, measured over a whole number of cycles
     (about 1.5 s) so each spike's height is that component's true amplitude. */
  function toneSpectrum(fundamental) {
    const rate = 44100;
    const cycles = Math.round(1.5 * fundamental);
    const n = Math.round((cycles / fundamental) * rate);
    const samples = new Float64Array(n);
    for (let i = 0; i < n; i++) samples[i] = toneAt(i / rate, fundamental);
    return { amps: amplitudes(rfft(samples)), step: rate / n };
  }

  /* Local maxima at least `floor` tall and `gap` Hz apart, tallest first. */
  function findPeaks(amps, step, floor, gap) {
    const found = [];
    for (let k = 1; k < amps.length - 1; k++) {
      if (amps[k] >= floor && amps[k] > amps[k - 1] && amps[k] >= amps[k + 1]) {
        found.push({ freq: k * step, amp: amps[k] });
      }
    }
    found.sort((a, b) => b.amp - a.amp);
    const kept = [];
    for (const p of found) {
      if (kept.every((q) => Math.abs(q.freq - p.freq) >= gap)) kept.push(p);
    }
    return kept;
  }

  /* Read a .wav file at its own sample rate and mix it down to one channel. */
  function parseWav(buffer) {
    const v = new DataView(buffer);
    const tag = (o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    if (buffer.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
    let fmt = null;
    let offset = 12;
    while (offset + 8 <= buffer.byteLength) {
      const id = tag(offset);
      const size = v.getUint32(offset + 4, true);
      const body = offset + 8;
      if (id === 'fmt ') {
        fmt = {
          format: v.getUint16(body, true),
          channels: v.getUint16(body + 2, true),
          rate: v.getUint32(body + 4, true),
          bits: v.getUint16(body + 14, true),
        };
        if (fmt.format === 0xfffe && size >= 26) fmt.format = v.getUint16(body + 24, true);
      } else if (id === 'data' && fmt) {
        const bytes = fmt.bits / 8;
        const readers = {
          '1-8': (o) => (v.getUint8(o) - 128) / 128,
          '1-16': (o) => v.getInt16(o, true) / 32768,
          '1-24': (o) => ((v.getUint8(o) << 8) | (v.getUint8(o + 1) << 16) | (v.getUint8(o + 2) << 24)) / 2147483648,
          '1-32': (o) => v.getInt32(o, true) / 2147483648,
          '3-32': (o) => v.getFloat32(o, true),
          '3-64': (o) => v.getFloat64(o, true),
        };
        const read = readers[`${fmt.format}-${fmt.bits}`];
        if (!read || !fmt.channels) return null;
        const available = Math.min(size, buffer.byteLength - body);
        const frames = Math.floor(available / (bytes * fmt.channels));
        const samples = new Float64Array(frames);
        for (let i = 0; i < frames; i++) {
          let sum = 0;
          for (let c = 0; c < fmt.channels; c++) sum += read(body + (i * fmt.channels + c) * bytes);
          samples[i] = sum / fmt.channels;
        }
        return { samples, rate: fmt.rate };
      }
      offset = body + size + (size % 2);
    }
    return null;
  }

  window.Fourier = {
    rfft, rebuildLowest, amplitudes, findPeaks, parseWav, toneAt, toneSpectrum, PARTIALS,
  };
})();
