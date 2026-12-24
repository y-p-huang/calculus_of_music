/* Everything that makes a sound. One sound plays at a time. */
(function () {
  'use strict';

  const VOLUME = 0.35; // overall loudness, so A = 1 is comfortable on headphones
  let ctx = null;
  let output = null;
  let active = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      output = ctx.createGain();
      output.gain.value = VOLUME;
      output.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume();
    return ctx;
  }

  function stop() {
    if (active) active.stop();
  }

  /* Wraps a sound with a short fade in and out so it never clicks. */
  function voice(connect) {
    ensure();
    stop();
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, ctx.currentTime);
    env.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.02);
    env.connect(output);
    const v = { onstop: null, done: false };
    v.finish = () => {
      if (v.done) return;
      v.done = true;
      if (active === v) active = null;
      if (v.onstop) v.onstop();
    };
    const parts = connect(env, v);
    v.stop = () => {
      if (v.done) return;
      const now = ctx.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0, now, 0.012);
      for (const s of parts) s.stop(now + 0.08);
      v.finish();
    };
    active = v;
    return v;
  }

  const glide = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.015);

  /* A sin(2 pi f t + phi), adjustable while it plays. The phase is real: it is
     built from sin and cos via A sin(x + phi) = A cos(phi) sin x + A sin(phi) cos x. */
  function pureTone(settings) {
    let sinOsc, cosOsc, sinGain, cosGain;
    const v = voice((env) => {
      sinOsc = ctx.createOscillator();
      cosOsc = ctx.createOscillator();
      cosOsc.setPeriodicWave(
        ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true })
      );
      sinGain = ctx.createGain();
      cosGain = ctx.createGain();
      sinOsc.frequency.value = cosOsc.frequency.value = settings.f;
      sinGain.gain.value = settings.A * Math.cos(settings.phi);
      cosGain.gain.value = settings.A * Math.sin(settings.phi);
      sinOsc.connect(sinGain).connect(env);
      cosOsc.connect(cosGain).connect(env);
      const start = ctx.currentTime + 0.005;
      sinOsc.start(start);
      cosOsc.start(start);
      return [sinOsc, cosOsc];
    });
    v.update = (s) => {
      glide(sinOsc.frequency, s.f);
      glide(cosOsc.frequency, s.f);
      glide(sinGain.gain, s.A * Math.cos(s.phi));
      glide(cosGain.gain, s.A * Math.sin(s.phi));
    };
    return v;
  }

  function waveFrom(partials) {
    const real = new Float32Array(33);
    const imag = new Float32Array(33);
    for (const p of partials) {
      real[p.mult] = p.amp * Math.sin(p.phase);
      imag[p.mult] = p.amp * Math.cos(p.phase);
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
  }

  /* A fundamental plus harmonics, adjustable while it plays. */
  function richTone(settings) {
    let osc;
    const v = voice((env) => {
      osc = ctx.createOscillator();
      osc.setPeriodicWave(waveFrom(settings.partials));
      osc.frequency.value = settings.f;
      osc.connect(env);
      osc.start();
      return [osc];
    });
    v.update = (s) => {
      osc.setPeriodicWave(waveFrom(s.partials));
      glide(osc.frequency, s.f);
    };
    return v;
  }

  /* A recording or reconstruction, played once. */
  function recording(samples, rate) {
    return voice((env, v) => {
      const buffer = ctx.createBuffer(1, samples.length, rate);
      buffer.copyToChannel(samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(env);
      source.onended = () => v.finish();
      source.start();
      return [source];
    });
  }

  /* Turns a button into a Play/Stop switch. Returns { update, isPlaying }. */
  function button(el, make, options) {
    const opts = options || {};
    const text = el.querySelector('.play-text');
    const idle = text.textContent;
    let current = null;
    let timer = null;

    function reset() {
      current = null;
      clearTimeout(timer);
      el.classList.remove('is-playing');
      text.textContent = idle;
    }

    el.addEventListener('click', () => {
      if (current) {
        current.stop();
        return;
      }
      let v;
      try {
        v = make();
      } catch (err) {
        text.textContent = 'Sound is not available in this browser';
        return;
      }
      if (!v) return;
      current = v;
      v.onstop = reset;
      el.classList.add('is-playing');
      text.textContent = opts.stopText || 'Stop';
      if (opts.seconds) timer = setTimeout(() => v.stop(), opts.seconds * 1000);
      if (opts.onplay) opts.onplay();
    });

    return {
      update(settings) {
        if (current && current.update) current.update(settings);
      },
      get isPlaying() {
        return Boolean(current);
      },
    };
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  window.addEventListener('pagehide', stop);

  window.Sound = {
    ensure, stop, pureTone, richTone, recording, button,
    get output() { return output; },
  };
})();
