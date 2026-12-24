(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LEVELS = [1, 2, 3, 4, 5, 10, 15, 25, 50, 100];
  const CLIP_COUNT = 7;
  const CLIP_SECONDS = 5;
  const STORE = 'calculus-of-music-results';
  const count = (n) => n.toLocaleString('en-US');
  const hz = (v) => `${v.toLocaleString('en-US', { maximumFractionDigits: 0 })} Hz`;

  let clip = null; // { key, name, samples, rate, spectrum, amps, step, cache }
  let loading = 0;

  /* ---- Saved results: one table per clip, kept in this browser ---- */
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORE)) || {};
  } catch (err) { /* storage is unavailable: the page still works */ }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch (err) { /* as above */ }
  }
  function record() {
    if (!saved[clip.key]) saved[clip.key] = { prediction: '', rows: {} };
    return saved[clip.key];
  }
  function row(level) {
    const rows = record().rows;
    if (!rows[level]) rows[level] = { heard: false, answer: '', notes: '' };
    return rows[level];
  }

  /* ---- Graphs ---- */
  const ms = (t) => `${(t * 1000).toFixed(2)} ms`;
  const time = { yLabel: 'Amplitude', y: [-1, 1] };
  const msTicks = [0, 5, 10, 15, 20, 25, 30].map((v) => ({ at: v / 1000, text: String(v) }));
  const fullPlot = new Plot($('plot-full'), {
    ...time, x: [0, 5], height: 190, xLabel: 'Time (seconds)', readX: (t) => `${t.toFixed(3)} s`,
  });
  const zoomPlot = new Plot($('plot-zoom'), {
    ...time, x: [0, 0.03], height: 230, xLabel: 'Time (milliseconds)', xTicks: msTicks, readX: ms,
  });
  const freq = {
    x: [0, 8000], y: [0, 1], xLabel: 'Frequency (Hz)', yLabel: 'Amplitude', snapToPeaks: true,
    readX: hz, readY: (v) => v.toFixed(4),
  };
  const spectrumPlot = new Plot($('plot-spectrum'), { ...freq, height: 260 });
  const reconWavePlot = new Plot($('plot-recon-wave'), {
    ...time, x: [0, 0.03], height: 230, xLabel: 'Time (milliseconds)', xTicks: msTicks, readX: ms,
  });
  const reconSpectrumPlot = new Plot($('plot-recon-spectrum'), { ...freq, height: 240 });

  /* ---- Step 6.1: choosing a clip ---- */
  const status = (text) => { $('status').textContent = text; };
  const pause = () => new Promise((done) => setTimeout(done, 30));

  async function load(key, name, getBuffer) {
    const mine = ++loading;
    Sound.stop();
    status(`Loading ${name}…`);
    let audio;
    try {
      const buffer = await getBuffer();
      audio = Fourier.parseWav(buffer);
      if (!audio) {
        const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const decoded = await new Offline(1, 1, 44100).decodeAudioData(buffer);
        const samples = new Float64Array(decoded.length);
        for (let c = 0; c < decoded.numberOfChannels; c++) {
          decoded.getChannelData(c).forEach((v, i) => { samples[i] += v / decoded.numberOfChannels; });
        }
        audio = { samples, rate: decoded.sampleRate };
      }
    } catch (err) {
      if (mine === loading) {
        status(location.protocol === 'file:'
          ? 'The built-in clips only load when this page is opened from the web, not from a file on your computer.'
          : `${name} could not be opened. Check your connection, or try a different .wav file.`);
      }
      return;
    }
    if (mine !== loading) return;

    // The built-in clips are already cut to the excerpt the notebook uses.
    const from = key.startsWith('clip-') ? 0 : Math.floor(audio.samples.length / 2);
    const samples = audio.samples.slice(from, from + CLIP_SECONDS * audio.rate);
    let peak = 0;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    if (samples.length < audio.rate / 10 || peak === 0) {
      status(`${name} is too short or silent. Try a different file.`);
      return;
    }
    for (let i = 0; i < samples.length; i++) samples[i] /= peak;

    status(`Finding the sine waves in ${name}…`);
    await pause();
    if (mine !== loading) return;
    const spectrum = Fourier.rfft(samples);
    clip = {
      key, name, samples, rate: audio.rate, spectrum,
      amps: Fourier.amplitudes(spectrum), step: audio.rate / samples.length, cache: {},
    };
    for (const chip of $('clips').children) chip.setAttribute('aria-pressed', String(chip.dataset.key === key));
    status(`${name} is ready: ${(samples.length / clip.rate).toFixed(1)} seconds of audio, made of ${count(spectrum.re.length)} sine waves.`);
    saved.last = key;
    save();
    for (const el of document.querySelectorAll('.needs-clip')) el.hidden = false;
    for (const el of document.querySelectorAll('.waiting')) el.hidden = true;
    showClip();
  }

  const loadBuiltIn = (i) => load(`clip-${i}`, `Clip ${i}`, async () => {
    const reply = await fetch(`assets/audio/clip-${i}.wav`);
    if (!reply.ok) throw new Error(`clip ${i}: ${reply.status}`);
    return reply.arrayBuffer();
  });

  for (let i = 1; i <= CLIP_COUNT; i++) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = `Clip ${i}`;
    chip.dataset.key = `clip-${i}`;
    chip.setAttribute('aria-pressed', 'false');
    chip.addEventListener('click', () => loadBuiltIn(i));
    $('clips').appendChild(chip);
  }
  $('file').addEventListener('change', () => {
    const file = $('file').files[0];
    if (file) load(`file:${file.name}`, file.name, () => file.arrayBuffer());
  });

  /* ---- Steps 6.2 and 6.3 ---- */
  function showClip() {
    const { samples, rate, amps, step, name } = clip;
    const seconds = samples.length / rate;
    $('full-title').textContent = `Full clip: ${seconds.toFixed(1)} seconds`;
    fullPlot.set({
      x: [0, seconds], series: [{ tone: 's1', ys: samples, step: 1 / rate, dense: true }],
      label: `Waveform of all ${seconds.toFixed(1)} seconds of ${name}.`,
    });
    zoomPlot.set({
      series: [{ tone: 's2', ys: samples, step: 1 / rate }],
      label: `Waveform of the first 30 milliseconds of ${name}. It is irregular, not a simple sine wave.`,
    });
    const order = Array.from(amps.keys()).sort((a, b) => amps[b] - amps[a]).slice(0, 10);
    clip.top = amps[order[0]] * 1.1;
    spectrumPlot.set({
      y: [0, clip.top], series: [{ tone: 's1', ys: amps, step, fill: true, dense: true }],
      label: `Spectrum of ${name} up to 8,000 hertz. The tallest spike is at ${hz(order[0] * step)}.`,
    });
    $('top-ten').replaceChildren(...order.map((k) => {
      const tr = document.createElement('tr');
      for (const text of [`${(k * step).toFixed(1)} Hz`, amps[k].toFixed(4)]) {
        const td = document.createElement('td');
        td.className = 'num';
        td.textContent = text;
        tr.appendChild(td);
      }
      return tr;
    }));
    $('level').value = 0;
    $('prediction').value = record().prediction;
    buildTable();
    unlock();
    showLevel();
  }

  /* ---- Step 6.4: the game ---- */
  const level = () => LEVELS[Number($('level').value)];
  const keepCount = (pct) => Math.max(1, Math.round((pct / 100) * clip.amps.length));

  function rebuild(pct) {
    if (!clip.cache[pct]) {
      const signal = Fourier.rebuildLowest(clip.spectrum, keepCount(pct));
      let peak = 0;
      for (const v of signal) peak = Math.max(peak, Math.abs(v));
      const loud = signal.map((v) => (0.9 * v) / (peak + 1e-9));
      clip.cache[pct] = { signal, loud };
    }
    return clip.cache[pct];
  }

  function unlock() {
    const ready = $('prediction').value !== '';
    $('play').disabled = !ready;
    $('play-hint').hidden = ready;
  }

  function showLevel() {
    const pct = level();
    const keep = keepCount(pct);
    const { signal } = rebuild(pct);
    const { samples, rate, amps, step } = clip;
    $('level-out').textContent = `${pct}%`;
    $('level').setAttribute('aria-valuetext', `${pct} percent`);
    $('kept').textContent = pct === 100
      ? `All ${count(keep)} sine waves. This is the original clip, rebuilt exactly.`
      : `${count(keep)} of ${count(amps.length)} sine waves: every frequency up to about ${hz((keep - 1) * step)}.`;
    reconWavePlot.set({
      series: [
        { name: 'Original', tone: 'ref', ys: samples, step: 1 / rate },
        { name: 'Reconstruction', tone: 's3', ys: signal, step: 1 / rate },
      ],
      label: `Original waveform and its reconstruction from the lowest ${pct} percent of frequencies.`,
    });
    reconSpectrumPlot.set({
      y: [0, clip.top],
      series: [
        { name: 'Original', tone: 'ref', ys: amps, step, fill: true, dense: true },
        { name: 'Kept', tone: 's3', ys: amps.map((a, k) => (k < keep ? a : 0)), step, fill: true, dense: true },
      ],
      label: `Spectrum with only the lowest ${pct} percent of frequencies kept.`,
    });
    showAnswer();
  }

  function showAnswer() {
    const entry = row(level());
    $('recognize').hidden = !entry.heard;
    for (const chip of document.querySelectorAll('[data-answer]')) {
      chip.setAttribute('aria-pressed', String(chip.dataset.answer === entry.answer));
    }
  }

  for (const pct of LEVELS) {
    const stop = document.createElement('span');
    stop.textContent = `${pct}%`;
    $('stops').appendChild(stop);
  }
  $('level').addEventListener('input', () => {
    Sound.stop();
    showLevel();
  });
  $('prediction').addEventListener('input', () => {
    record().prediction = $('prediction').value;
    save();
    unlock();
  });
  Sound.button($('play'), () => Sound.recording(rebuild(level()).loud, clip.rate), {
    onplay() {
      row(level()).heard = true;
      save();
      showAnswer();
      fillRow(level());
    },
  });
  for (const chip of document.querySelectorAll('[data-answer]')) {
    chip.addEventListener('click', () => {
      row(level()).answer = chip.dataset.answer;
      save();
      showAnswer();
      fillRow(level());
    });
  }

  /* ---- The results table ---- */
  const body = document.querySelector('#results-table tbody');

  function buildTable() {
    body.replaceChildren(...LEVELS.map((pct) => {
      const tr = document.createElement('tr');
      tr.dataset.pct = pct;
      const cells = Array.from({ length: 4 }, () => tr.appendChild(document.createElement('td')));
      cells[0].className = cells[1].className = 'num';
      cells[0].textContent = `${pct}%`;
      const pick = document.createElement('select');
      pick.setAttribute('aria-label', `Recognizable at ${pct}%?`);
      for (const option of ['', 'No', 'Yes']) pick.add(new Option(option, option));
      pick.addEventListener('change', () => {
        row(pct).answer = pick.value;
        save();
        showAnswer();
      });
      cells[2].appendChild(pick);
      const notes = document.createElement('input');
      notes.type = 'text';
      notes.setAttribute('aria-label', `Notes for ${pct}%`);
      notes.addEventListener('input', () => {
        row(pct).notes = notes.value;
        save();
      });
      cells[3].appendChild(notes);
      return tr;
    }));
    LEVELS.forEach(fillRow);
  }

  function fillRow(pct) {
    const tr = body.querySelector(`[data-pct="${pct}"]`);
    const entry = row(pct);
    tr.children[1].textContent = entry.heard ? count(keepCount(pct)) : '';
    tr.querySelector('select').value = entry.answer;
    tr.querySelector('input').value = entry.notes;
  }

  $('copy').addEventListener('click', async () => {
    const head = ['% of frequencies kept', '# of sine waves', 'Recognizable?', 'Notes'];
    const lines = LEVELS.map((pct) => {
      const e = row(pct);
      return [`${pct}%`, e.heard ? count(keepCount(pct)) : '', e.answer, e.notes];
    });
    const title = `${clip.name}. Prediction: ${record().prediction || '(none)'}%`;
    const safe = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const tr = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${safe(c)}</${tag}>`).join('')}</tr>`;
    const html = `<p>${safe(title)}</p><table border="1">${tr(head, 'th')}${lines.map((l) => tr(l, 'td')).join('')}</table>`;
    const text = [title, ...[head, ...lines].map((l) => l.join('\t'))].join('\n');
    try {
      if (window.ClipboardItem && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        })]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      $('copy-status').textContent = 'Copied. Paste it into your report.';
    } catch (err) {
      $('copy-status').textContent = 'Your browser blocked copying. Select the table and copy it by hand.';
    }
  });

  $('clear').addEventListener('click', () => {
    if (!window.confirm(`Clear your prediction, answers, and notes for ${clip.name}?`)) return;
    Sound.stop();
    saved[clip.key] = undefined;
    save();
    $('copy-status').textContent = '';
    $('prediction').value = '';
    $('level').value = 0;
    buildTable();
    unlock();
    showLevel();
  });

  /* Come back to the same clip after a reload. */
  const last = /^clip-([1-7])$/.exec(saved.last || '');
  if (last) loadBuiltIn(Number(last[1]));
})();
