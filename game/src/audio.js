// Synthesized sound for Akar Senja — no audio files, just WebAudio voices:
// soft footsteps on wet roots, a key chime, a creaking root-gate, a warden
// warning growl, the lantern flare whoosh, and a small victory fanfare.
// Ambient drips keep the mangrove night alive between actions.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let dripTimer = 2.5;

  const ensure = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  };

  const tone = (freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) => {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  };

  const noise = (dur, { vol = 0.15, freq = 800, q = 1, delay = 0, slideTo = 0 } = {}) => {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  };

  const sounds = {
    step() { noise(0.07, { vol: 0.05, freq: 300 + Math.random() * 120, q: 0.8 }); },
    path() { tone(660, 0.09, { type: 'triangle', vol: 0.08 }); },
    key() {
      tone(1046, 0.16, { type: 'triangle', vol: 0.16 });
      tone(1568, 0.24, { type: 'triangle', vol: 0.13, delay: 0.07 });
      tone(2093, 0.3, { type: 'sine', vol: 0.08, delay: 0.14 });
    },
    gem() { tone(1318, 0.12, { type: 'sine', vol: 0.1, slide: 500 }); },
    gate() {
      noise(0.5, { vol: 0.16, freq: 220, q: 2, slideTo: 90 });
      tone(98, 0.5, { type: 'sawtooth', vol: 0.05, slide: -30 });
      tone(523, 0.2, { type: 'triangle', vol: 0.1, delay: 0.32 });
    },
    locked() { tone(160, 0.14, { type: 'square', vol: 0.06 }); tone(140, 0.16, { type: 'square', vol: 0.05, delay: 0.1 }); },
    warn() { tone(196, 0.22, { type: 'sawtooth', vol: 0.09, slide: 60 }); },
    touch() {
      tone(392, 0.2, { type: 'sawtooth', vol: 0.12, slide: -220 });
      noise(0.18, { vol: 0.12, freq: 500, q: 1 });
    },
    flare() { noise(0.4, { vol: 0.14, freq: 600, q: 0.7, slideTo: 2400 }); tone(880, 0.3, { type: 'sine', vol: 0.06, slide: 300 }); },
    depthclear() {
      [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.12, delay: i * 0.09 }));
    },
    win() {
      [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
        tone(f, 0.34, { type: 'triangle', vol: 0.14, delay: i * 0.13 }));
      tone(261, 1.4, { type: 'sine', vol: 0.07, delay: 0.1 });
      tone(392, 1.4, { type: 'sine', vol: 0.06, delay: 0.1 });
    },
    start() { tone(440, 0.14, { type: 'triangle', vol: 0.1 }); tone(659, 0.2, { type: 'triangle', vol: 0.1, delay: 0.08 }); },
    pause() { tone(330, 0.12, { type: 'sine', vol: 0.08 }); },
    drip() { tone(1200 + Math.random() * 500, 0.09, { type: 'sine', vol: 0.035, slide: -500 }); },
  };

  return {
    play(name) { if (sounds[name]) sounds[name](); },
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    ambient(dt) {
      dripTimer -= dt;
      if (dripTimer <= 0) {
        dripTimer = 2 + Math.random() * 4;
        if (ctx && !muted) sounds.drip();
      }
    },
  };
}
