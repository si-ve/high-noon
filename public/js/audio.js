// All sounds are synthesized with WebAudio – no audio files. Every method is a safe no-op if audio is unavailable.
const SHOTS = {
  revolver: { dur: 0.18, type: 'bandpass', f0: 1800, f1: 900, q: 0.8, gain: 0.6, thump: 140 },
  rifle: { dur: 0.3, type: 'lowpass', f0: 3200, f1: 500, q: 0.7, gain: 0.7, thump: 90 },
  shotgun: { dur: 0.38, type: 'lowpass', f0: 2400, f1: 250, q: 0.7, gain: 1.0, thump: 65 },
  knife: { dur: 0.12, type: 'bandpass', f0: 3500, f1: 1500, q: 1.2, gain: 0.18, thump: 0 },
  dynamite: { dur: 0.12, type: 'bandpass', f0: 3000, f1: 1200, q: 1.2, gain: 0.15, thump: 0 },
};
const attenuate = d => 1 / (1 + Math.max(0, d) / 15);

export function createAudio() {
  let ctx = null, master = null, noise = null;

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch { ctx = null; }
  }
  const ready = () => ctx && ctx.state === 'running';

  function burst({ dur, type = 'lowpass', f0, f1, q = 0.7, gain, delay = 0 }) {
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 0.5, dur + 0.05);
  }
  function tone({ freq, freq2, dur, gain, wave = 'sine', delay = 0, lp }) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(freq, t); if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = o; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  const safe = fn => (...a) => { if (!ready()) return; try { fn(...a); } catch { /* never let audio break the game */ } };

  return {
    unlock,
    shot: safe((weaponId, distance = 0) => {
      const s = SHOTS[weaponId] ?? SHOTS.revolver, v = attenuate(distance);
      burst({ ...s, gain: s.gain * v });
      if (s.thump) tone({ freq: s.thump, freq2: 35, dur: s.dur, gain: 0.7 * s.gain * v });
    }),
    hit: safe(headshot => {
      tone({ freq: 1200, dur: 0.05, gain: 0.25, wave: 'square', lp: 3000 });
      if (headshot) tone({ freq: 1900, dur: 0.18, gain: 0.25, delay: 0.04 });
    }),
    reload: safe(() => { burst({ dur: 0.04, type: 'bandpass', f0: 2500, f1: 2000, q: 2, gain: 0.35 }); burst({ dur: 0.05, type: 'bandpass', f0: 1800, f1: 1500, q: 2, gain: 0.4, delay: 0.25 }); }),
    footstep: safe((distance = 0) => burst({ dur: 0.07, type: 'lowpass', f0: 500, f1: 200, gain: 0.25 * attenuate(distance) })),
    explosion: safe((distance = 0) => {
      const v = attenuate(distance);
      burst({ dur: 1.3, type: 'lowpass', f0: 900, f1: 60, q: 0.5, gain: 1.4 * v });
      tone({ freq: 70, freq2: 25, dur: 1.0, gain: 1.0 * v });
    }),
    roundStart: safe(() => {
      tone({ freq: 392, dur: 0.22, gain: 0.3, wave: 'square', lp: 1500 });
      tone({ freq: 523, dur: 0.4, gain: 0.3, wave: 'square', lp: 1500, delay: 0.25 });
    }),
    roundEnd: safe(won => {
      const notes = won ? [392, 494, 587] : [440, 370, 294];
      notes.forEach((f, i) => tone({ freq: f, dur: 0.3, gain: 0.3, wave: 'triangle', delay: i * 0.18 }));
    }),
  };
}
