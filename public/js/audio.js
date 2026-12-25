// Sound effects are synthesized with WebAudio, except the gunshots (sounds/gun-*.mp3, see gunsounds.js) and the smoker's voice (sounds/smoke-*.mp3): a browser's own
// voice is not allowed to speak on a phone unless a tap started it, so the line is recorded. Every method is a safe no-op if audio is unavailable.
// Until its recording is here a gunshot is synthesized, layered: crack (sharp attack) + driven noise body + low thump + canyon echoes.
import { asset } from './asset.js';
import { onsetOf, takeNames, takesFor } from './gunsounds.js';
export const SHOTS = {
  revolver: { gain: 0.9, crack: 4200, body: { dur: 0.2, f0: 2600, f1: 380 }, thump: { f0: 190, f1: 48, dur: 0.2 }, echo: 0.22 },
  rifle: { gain: 1.0, crack: 5200, body: { dur: 0.32, f0: 3600, f1: 260 }, thump: { f0: 150, f1: 38, dur: 0.3 }, echo: 0.35 },
  shotgun: { gain: 1.3, crack: 3000, body: { dur: 0.45, f0: 2000, f1: 150 }, thump: { f0: 120, f1: 30, dur: 0.45 }, echo: 0.3 },
  gatling: { gain: 0.6, crack: 4600, body: { dur: 0.09, f0: 3000, f1: 420 }, thump: { f0: 170, f1: 60, dur: 0.08 }, echo: 0.08 },
  walker: { gain: 1.1, crack: 3600, body: { dur: 0.28, f0: 2200, f1: 250 }, thump: { f0: 150, f1: 36, dur: 0.3 }, echo: 0.28 },
  colts: { gain: 0.75, crack: 4600, body: { dur: 0.14, f0: 2900, f1: 450 }, thump: { f0: 200, f1: 60, dur: 0.13 }, echo: 0.14 },
  sawedoff: { gain: 1.35, crack: 2600, body: { dur: 0.38, f0: 1700, f1: 170 }, thump: { f0: 130, f1: 34, dur: 0.38 }, echo: 0.2 },
  carbine: { gain: 0.9, crack: 5600, body: { dur: 0.22, f0: 3400, f1: 380 }, thump: { f0: 170, f1: 48, dur: 0.2 }, echo: 0.28 },
  evans: { gain: 0.75, crack: 4800, body: { dur: 0.15, f0: 3100, f1: 400 }, thump: { f0: 175, f1: 55, dur: 0.13 }, echo: 0.16 },
  buffalo: { gain: 1.5, crack: 3800, body: { dur: 0.6, f0: 2600, f1: 120 }, thump: { f0: 105, f1: 24, dur: 0.6 }, echo: 0.55 },
};
// What the smoker says after the first long drag: the lines of tools/smoke-sayings.txt, recorded by tools/smoke-voice.py.
// Lighting up below 25 health he talks about dying instead: tools/smoke-sayings-dying.txt.
export const SAYINGS = 55, DYING_SAYINGS = 10;
export const SIGHS = Array.from({ length: SAYINGS }, (_, i) => `smoke-ahh-${i + 1}`);
export const DYING = Array.from({ length: DYING_SAYINGS }, (_, i) => `smoke-dying-${i + 1}`);

// Hands out names in a shuffled order, all of them before any comes again, and never the same one twice in a row.
// next(usable) skips names that cannot be played yet; null when none can. peek(n): the next n of this round, to load them ahead.
export function createBag(names, rng = Math.random) {
  let bag = [], last = null;
  function deal() {
    if (bag.length) return;
    bag = names.filter(n => n !== last);
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (last !== null) bag.push(last);
  }
  return {
    peek(n) { deal(); return bag.slice(0, n); },
    next(usable = _name => true) {
      deal();
      const i = bag.findIndex(usable); if (i < 0) return null;
      last = bag.splice(i, 1)[0];
      return last;
    },
  };
}
const attenuate = d => 1 / (1 + Math.max(0, d) / 15);
// A little saloon rag: bass note, chord, bass note, chord, with a melody on top.
const RAG = [[131, 659], [330, 392, 523], [98, 587], [294, 392, 494], [131, 523], [330, 392, 440], [98, 392], [294, 349, 494],
  [175, 698], [349, 440, 523], [131, 659], [330, 392, 523], [98, 587], [294, 392, 494], [131, 523], [330, 392, 523]];

export function createAudio() {
  let ambient = { piano: null, horses: [] }, town = false, ctx = null, master = null, noise = null, drive = null, volume = 0.8, wind = null, beat = 0, beatIn = 0, gustIn = 0, neighIn = 10;
  let muffle = null, comp = null, heartIn = 0, announcer = true, said = '';
  const clips = {}, onsets = {};                          // name -> AudioBuffer, once loaded; where a gunshot begins in it
  const sayings = createBag(SIGHS), dying = createBag(DYING);
  // Only the lines that come next: all 65 sayings would be a megabyte to fetch and some 40 MB of memory once decoded.
  function loadClips(more = []) {
    for (const name of [...more, 'smoke-line', 'smoke-horse', ...sayings.peek(3), ...dying.peek(2)]) {
      if (clips[name] !== undefined) continue;
      clips[name] = null;
      fetch(asset(`sounds/${name}.mp3`)).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(buf => { if (name.startsWith('gun-')) onsets[name] = onsetOf(buf.getChannelData(0), buf.sampleRate); clips[name] = buf; }).catch(() => { clips[name] = undefined; });
    }
  }
  // A recorded clip, `delay` seconds from now; how long it lasts, or 0 when it is not loaded (yet).
  function clip(name, { delay = 0, gain = 1, out = master, rate = 1 } = {}) {
    const buf = clips[name]; if (!buf) return 0;
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;     // rate: a voice a little higher or lower
    const g = ctx.createGain(); g.gain.value = gain; src.connect(g); g.connect(out); src.start(ctx.currentTime + delay, onsets[name] ?? 0);
    return buf.duration / rate;
  }
  // A breath: noise that swells and fades through a sweeping filter. In through the cigarette is brighter, out is duller.
  function breath({ dur, f0, f1, gain, delay = 0, attack = 0.35, q = 0.9, out = master }) {
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random(), dur + 0.05);
  }
  // A drag on the cigarette: the ember crackles while the smoke goes in, then it comes out slow.
  function drag({ delay = 0, v = 1, out = master, deep = false }) {
    const inDur = deep ? 1.3 : 0.8, outDur = deep ? 2 : 1.3;
    breath({ dur: inDur, f0: 900, f1: 1700, gain: 0.32 * v, delay, attack: 0.6, out });
    for (let i = 0; i < (deep ? 9 : 5); i++)
      burst({ dur: 0.012 + Math.random() * 0.02, type: 'highpass', f0: 3500 + Math.random() * 2500, gain: (0.15 + Math.random() * 0.2) * v, delay: delay + 0.1 + Math.random() * (inDur - 0.2), out });
    const exhale = delay + inDur + (deep ? 0.45 : 0.25);
    breath({ dur: outDur, f0: 1300, f1: 260, gain: 0.4 * v, delay: exhale, attack: 0.15, q: 0.6, out });
    return exhale;
  }

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); master = ctx.createGain(); master.gain.value = volume * 0.6;
        comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
        muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000;   // closes when badly hurt
        master.connect(muffle); muffle.connect(comp); comp.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        drive = ctx.createWaveShaper();                       // soft clipping gives the shots their grit
        const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); }
        drive.curve = curve; drive.connect(master);
      }
      loadClips(takeNames());
      if (ctx.state !== 'running') ctx.resume();     // an iPhone also says 'interrupted'
    } catch { ctx = null; }
  }
  const ready = () => ctx && ctx.state === 'running';

  function burst({ dur, type = 'lowpass', f0, f1 = f0, q = 0.7, gain, delay = 0, out = master }) {
    const t = ctx.currentTime + delay, src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;   // some bursts outlast the 2 s buffer
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.001, gain), t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random(), dur + 0.05);
  }
  // Where a sound goes into the mix so that it comes from the right side; duller from behind.
  function from(place) {
    if (!place || !ctx.createStereoPanner) return master;
    const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, place.pan * 0.85)); pan.connect(master);
    if (place.behind < 0.25) return pan;
    const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 6000 - 4200 * place.behind; dull.connect(pan);
    return dull;
  }
  function tone({ freq, freq2 = 0, dur, gain, wave = 'sine', delay = 0, lp = 0, out = master }) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(freq, t); if (freq2) o.frequency.exponentialRampToValueAtTime(freq2, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.001, gain), t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let node = o; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function startWind() {
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.02;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    wind = { f, g };
  }
  const safe = fn => (...a) => { if (!ready()) return; try { fn(...a); } catch { /* never let audio break the game */ } };

  return {
    unlock,
    context: () => ctx,                       // the music plays through it too
    setVolume(v) { volume = v; if (master) master.gain.value = v * 0.6; },
    shot: safe((weaponId, distance = 0, place) => {
      const s = SHOTS[weaponId], out = from(place);
      if (weaponId === 'bow') {                                // a twang that does not carry
        const near = Math.max(0, 1 - distance / 14);
        if (near) { tone({ freq: 190, freq2: 120, dur: 0.18, gain: 0.45 * near, wave: 'triangle', out }); burst({ dur: 0.1, type: 'bandpass', f0: 2400, f1: 900, q: 2, gain: 0.25 * near, out }); }
        return;
      }
      if (!s) { burst({ dur: 0.14, type: 'bandpass', f0: 3500, f1: 1200, q: 1.2, gain: 0.25 * attenuate(distance), out }); return; }  // knife / throw whoosh
      const takes = takesFor(weaponId, distance);
      if (takes?.every(t => clips[t.name])) {
        for (const t of takes) clip(t.name, { gain: attenuate(distance) * t.gain, rate: t.rate, out });
        burst({ dur: 0.45, f0: 700, f1: 120, gain: s.echo * 0.5 * attenuate(distance) * s.gain, delay: 0.29 });       // the canyon answers from all round
        return;
      }
      const v = attenuate(distance) * s.gain, dim = 1 / (1 + distance / 30), body = from(place);
      burst({ dur: 0.018, type: 'highpass', f0: s.crack, gain: 1.1 * v * dim, out });
      // The driven part loses its side in the shaper, so far shots skip it.
      burst({ ...s.body, f0: s.body.f0 * dim + 200, gain: 1.2 * v, out: distance < 3 ? drive : body });
      tone({ freq: s.thump.f0, freq2: s.thump.f1, dur: s.thump.dur, gain: 1.1 * v, out });
      tone({ freq: s.thump.f1 * 1.5, freq2: 28, dur: s.thump.dur * 1.3, gain: 0.7 * v, wave: 'triangle', out });
      burst({ dur: 0.3, f0: 1100, f1: 200, gain: s.echo * v, delay: 0.13 });       // the canyon answers from all round
      burst({ dur: 0.45, f0: 700, f1: 120, gain: s.echo * 0.55 * v, delay: 0.29 });
    }),
    cough: safe((distance = 0, place) => {                 // two short barks and a long one
      const v = attenuate(distance), out = from(place);
      for (const [delay, dur] of [[0, 0.15], [0.22, 0.12], [0.4, 0.24]]) {
        burst({ dur, type: 'bandpass', f0: 1000, f1: 320, q: 1.4, gain: 1.3 * v, delay, out });
        tone({ freq: 190, freq2: 90, dur, gain: 0.35 * v, wave: 'sawtooth', lp: 900, delay, out });
      }
    }),
    flame: safe((distance = 0, place) => {                 // a whoosh of burning breath
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.7, f0: 2600, f1: 220, gain: 0.9 * v, out });
      tone({ freq: 120, freq2: 55, dur: 0.5, gain: 0.3 * v, wave: 'triangle', out });
    }),
    hiss: safe((distance = 0, place) => {                  // a fuse in a barrel
      const v = attenuate(distance), out = from(place);
      burst({ dur: 3, type: 'highpass', f0: 3800, f1: 5200, gain: 0.45 * v, out });
    }),
    steam: safe((distance = 0, place) => {                // the locomotive's two-note whistle
      const v = attenuate(distance / 3), out = from(place);
      for (const freq of [587, 740, 880]) tone({ freq, freq2: freq * 0.97, dur: 1.4, gain: 0.16 * v, wave: 'sawtooth', out });
      burst({ dur: 1.2, type: 'bandpass', f0: 2400, f1: 1600, q: 1.5, gain: 0.3 * v, out });
    }),
    chug: safe((distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.14, type: 'lowpass', f0: 900, f1: 160, gain: 1.1 * v, out });
      tone({ freq: 70, freq2: 40, dur: 0.12, gain: 0.6 * v, out });
    }),
    whiz: safe(place => {
      const out = from(place);
      burst({ dur: 0.16, type: 'bandpass', f0: 5200, f1: 900, q: 6, gain: 1.4, out });
      tone({ freq: 2600, freq2: 700, dur: 0.14, gain: 0.12, wave: 'sawtooth', out });
    }),
    impact: safe((material, distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      if (material === 'wood') { tone({ freq: 190, freq2: 80, dur: 0.09, gain: 0.7 * v, wave: 'triangle', out }); burst({ dur: 0.06, type: 'bandpass', f0: 1300, q: 2, gain: 0.8 * v, out }); }
      else if (material === 'metal') { [1870, 2790, 4120].forEach((freq, i) => tone({ freq, dur: 0.4 - i * 0.08, gain: (0.3 - i * 0.07) * v, out })); }
      else if (material === 'stone') { burst({ dur: 0.02, type: 'highpass', f0: 3200, gain: 0.8 * v, out }); tone({ freq: 2900, freq2: 900, dur: 0.22, gain: 0.18 * v, delay: 0.02, out }); }
      else if (material === 'sand') burst({ dur: 0.1, f0: 650, f1: 160, gain: 0.6 * v, out });
      else if (material === 'water') { burst({ dur: 0.2, type: 'bandpass', f0: 1900, f1: 380, q: 0.8, gain: 0.9 * v, out }); burst({ dur: 0.08, type: 'highpass', f0: 3000, gain: 0.2 * v, delay: 0.09, out }); }
    }),
    // Call every frame with 0 (fine) … 1 (nearly dead): a heartbeat, and the rest of the world goes dull.
    heartbeat: safe((dt, intensity) => {
      const open = intensity > 0 ? 5000 - 4200 * intensity : 20000;
      muffle.frequency.setTargetAtTime(open, ctx.currentTime, 0.2);
      if (!intensity) { heartIn = 0; return; }
      if ((heartIn -= dt) > 0) return;
      heartIn = 1.05 - 0.55 * intensity;
      for (const [delay, gain] of [[0, 1], [0.17, 0.65]]) tone({ freq: 68, freq2: 38, dur: 0.13, gain: gain * (0.6 + intensity * 0.6), delay, out: comp });
    }),
    // The announcer: the browser's own voice, low and slow.
    say(text) {
      said = text;
      try {
        const speech = window.speechSynthesis; if (!announcer || !speech || volume <= 0) return;
        const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 0.95; u.pitch = 0.6; u.volume = Math.min(1, volume);
        speech.cancel(); speech.speak(u);
      } catch { /* no voice on this machine */ }
    },
    // Pressing Z: the match is struck and catches.
    match: safe((distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.06, type: 'bandpass', f0: 3200, q: 2, gain: 0.5 * v, out });
      burst({ dur: 0.35, f0: 1800, f1: 500, gain: 0.18 * v, delay: 0.07, out });
    }),
    // It is lit: the smoker's line, a deep drag, and the long satisfied breath out. `horse`: the horse has this one; `low`: the
    // smoker is nearly dead, and says something about that; `pitch`: his own voice (voicePitch), the line and the saying alike.
    // onSay(name, at, seconds) is told what is spoken and when, for the subtitles.
    smoke(text, { horse = false, low = false, distance = 0, place = undefined, pitch = 1, onSay = (..._) => {} } = {}) {
      said = text;
      if (ready()) try {
        const v = attenuate(distance), out = from(place);
        const spoken = clip(horse ? 'smoke-horse' : 'smoke-line', { gain: 1.3 * v, out, rate: pitch });
        if (spoken) {
          onSay(horse ? 'smoke-horse' : 'smoke-line', 0, spoken);
          const exhale = drag({ delay: spoken + 0.05, v, out, deep: true });
          const said = horse ? null : (low ? dying : sayings).next(n => clips[n]);
          if (said) { onSay(said, exhale + 0.1, clip(said, { delay: exhale + 0.1, gain: 1.1 * v, out, rate: pitch })); delete clips[said]; }
          loadClips();
          return;
        }
      } catch { /* never let audio break the game */ }
      onSay(horse ? 'smoke-horse' : 'smoke-line', 0, 2);
      try {                                                   // the clip has not loaded: the browser's voice, where it may speak
        const speech = window.speechSynthesis; if (!speech || volume <= 0 || distance > 0) return;
        const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.rate = 0.85; u.pitch = 0.5; u.volume = Math.min(1, volume);
        speech.cancel(); speech.speak(u);
      } catch { /* no voice on this machine */ }
    },
    // Another drag while it burns, quieter.
    drag: safe((distance = 0, place) => { drag({ v: 0.6 * attenuate(distance), out: from(place) }); }),
    setAnnouncer(on) { announcer = on; },
    clipsHeld: () => Object.values(clips).filter(Boolean).length,
    get said() { return said; },
    hit: safe(headshot => {
      tone({ freq: 1200, dur: 0.05, gain: 0.25, wave: 'square', lp: 3000 });
      if (headshot) tone({ freq: 1900, dur: 0.2, gain: 0.3, delay: 0.04 });
    }),
    pain: safe(() => {
      tone({ freq: 210, freq2: 105, dur: 0.22, gain: 0.6, wave: 'sawtooth', lp: 900 });
      burst({ dur: 0.08, f0: 900, f1: 200, gain: 0.6 });
    }),
    reload: safe(() => {
      [0, 0.28, 0.5].forEach((delay, i) => burst({ dur: 0.045, type: 'bandpass', f0: 2600 - i * 500, q: 3, gain: 0.7, delay }));
    }),
    footstep: safe((distance = 0, wooden = false, place) => {
      const out = from(place);
      burst({ dur: 0.08, f0: wooden ? 1100 : 520, f1: wooden ? 300 : 180, gain: 0.3 * attenuate(distance), out });
      if (wooden) tone({ freq: 140, freq2: 90, dur: 0.07, gain: 0.22 * attenuate(distance), wave: 'triangle', out });
    }),
    splash: safe((distance = 0, place) => {                // a step in the creek
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.16, type: 'bandpass', f0: 1500, f1: 420, q: 0.8, gain: 0.5 * v, out });
      for (const delay of [0.07, 0.13]) burst({ dur: 0.05, type: 'highpass', f0: 3200, gain: 0.1 * v, delay: delay + Math.random() * 0.03, out });
    }),
    spur: safe(() => { tone({ freq: 4700, dur: 0.07, gain: 0.035, delay: 0.03 }); tone({ freq: 6100, dur: 0.05, gain: 0.025, delay: 0.06 }); }),
    ding: safe(() => { tone({ freq: 1760, dur: 0.5, gain: 0.35 }); tone({ freq: 2637, dur: 0.35, gain: 0.2 }); }),
    fanfare: safe(() => { [392, 523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.16, gain: 0.25, wave: 'square', lp: 2200, delay: i * 0.07 })); }),
    // The piano and the horses are where the map says (its `ambient`); a map without any is silent of them.
    setAmbient(a) { ambient = { piano: a?.piano ?? null, horses: a?.horses ?? [] }; town = !!(a?.piano || a?.horses?.length); },
    // Wind, the piano in the saloon and the horses; call every frame with the camera position.
    ambient: safe((dt, at) => {
      if (!wind) startWind();
      if ((gustIn -= dt) <= 0) {
        gustIn = 1.5 + Math.random() * 3;
        wind.g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.035, ctx.currentTime + gustIn);
        wind.f.frequency.linearRampToValueAtTime(300 + Math.random() * 400, ctx.currentTime + gustIn);
      }
      if (!town) return;
      const piano = ambient.piano ? Math.hypot(at[0] - ambient.piano[0], at[2] - ambient.piano[1]) : Infinity;
      if ((beatIn -= dt) <= 0) {
        beatIn = 0.24;
        if (piano < 30) RAG[beat % RAG.length].forEach(freq => tone({ freq: freq * (1 + Math.random() * 0.006), dur: 0.3, gain: 0.09 * (1 - piano / 30), wave: 'triangle' }));
        beat++;
      }
      const horse = Math.min(Infinity, ...ambient.horses.map(h => Math.hypot(at[0] - h[0], at[2] - h[1])));
      if ((neighIn -= dt) <= 0) {
        neighIn = 14 + Math.random() * 20;
        if (horse < 35) for (let i = 0; i < 6; i++) tone({ freq: 950 - i * 90 + (i % 2) * 160, freq2: 700 - i * 80, dur: 0.14, gain: 0.12 * (1 - horse / 40), wave: 'sawtooth', lp: 2200, delay: i * 0.11 });
      }
    }),
    // The piñata: a small tune when it is hung up, cardboard and rattling sweets when it is hit, and all of them at once when it breaks.
    pinata: safe((what, distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      if (what === 'up') { [523, 659, 784, 1047, 784, 1047].forEach((freq, i) => tone({ freq, dur: 0.2, gain: 0.22, wave: 'sawtooth', lp: 2600, delay: i * 0.11 })); return; }
      burst({ dur: 0.12, f0: 700, f1: 140, gain: 1.1 * v, out }); tone({ freq: 150, freq2: 70, dur: 0.12, gain: 0.6 * v, wave: 'triangle', out });
      for (let i = 0; i < (what === 'hit' ? 5 : 24); i++) tone({ freq: 1800 + Math.random() * 2600, dur: 0.05, gain: 0.1 * v, wave: 'triangle', delay: 0.05 + Math.random() * (what === 'hit' ? 0.2 : 0.8), out });
      if (what === 'pop') [523, 659, 784, 1047, 1319].forEach((freq, i) => tone({ freq, dur: 0.3, gain: 0.25 * (0.4 + 0.6 * v), wave: 'square', lp: 2600, delay: 0.1 + i * 0.07 }));
    }),
    explosion: safe((distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.05, type: 'highpass', f0: 2500, gain: 0.8 * v, out });
      burst({ dur: 1.4, f0: 1200, f1: 60, q: 0.5, gain: 1.6 * v, out: drive });
      tone({ freq: 80, freq2: 24, dur: 1.1, gain: 1.2 * v, out });
    }),
    // A pot or a bottle bursting; dynamite makes its own noise.
    cloud: safe((kind, distance = 0, place) => {
      if (kind !== 'smoke' && kind !== 'fire') return;
      const v = attenuate(distance), out = from(place);
      for (let i = 0; i < 6; i++) tone({ freq: 2000 + Math.random() * 2600, dur: 0.08, gain: 0.12 * v, delay: Math.random() * 0.08, out });     // shards
      burst({ dur: 0.09, type: 'highpass', f0: 2600, gain: 0.7 * v, out });
      if (kind === 'smoke') burst({ dur: 2.4, type: 'bandpass', f0: 4200, f1: 1800, q: 0.8, gain: 0.5 * v, delay: 0.05, out });
      else {
        burst({ dur: 0.9, f0: 900, f1: 220, gain: 1.1 * v, delay: 0.04, out });
        for (let i = 0; i < 40; i++) burst({ dur: 0.03, type: 'bandpass', f0: 900 + Math.random() * 2200, q: 2, gain: (0.15 + Math.random() * 0.3) * v, delay: 0.3 + Math.random() * 5, out });   // crackling
      }
    }),
    trap: safe((sprung, distance = 0, place) => {
      const v = attenuate(distance), out = from(place);
      burst({ dur: 0.04, type: 'highpass', f0: 2200, gain: (sprung ? 1.2 : 0.4) * v, out });
      [620, 1310, 2150].forEach((freq, i) => tone({ freq, freq2: freq * 0.92, dur: sprung ? 0.4 : 0.09, gain: (sprung ? 0.4 : 0.14) * v / (i + 1), wave: 'square', lp: 4000, delay: sprung ? 0 : i * 0.06, out }));
    }),
    bigExplosion: safe(() => {                                 // heard everywhere at full force
      burst({ dur: 0.08, type: 'highpass', f0: 2000, gain: 1.4 });
      burst({ dur: 2.2, f0: 1600, f1: 45, q: 0.5, gain: 2.2, out: drive });
      burst({ dur: 3.5, f0: 420, f1: 30, gain: 1.6, delay: 0.1 });
      tone({ freq: 95, freq2: 20, dur: 2.6, gain: 1.8 });
      tone({ freq: 55, freq2: 18, dur: 3.2, gain: 1.4, wave: 'triangle', delay: 0.05 });
      for (let i = 0; i < 14; i++) burst({ dur: 0.05, type: 'bandpass', f0: 800 + Math.random() * 2500, q: 2, gain: 0.5 * Math.random(), delay: 0.4 + Math.random() * 1.8 });
    }),
    bell: safe(() => {                                          // church bell for the showdown
      [0, 1.1, 2.2].forEach(delay => [[196, 0.55], [392, 0.3], [523, 0.22], [787, 0.1]].forEach(([freq, gain]) => tone({ freq, dur: 1.6, gain, delay, wave: 'sine' })));
    }),
    whistle: safe(() => { tone({ freq: 900, freq2: 1500, dur: 0.18, gain: 0.35 }); tone({ freq: 1500, freq2: 700, dur: 0.45, gain: 0.35, delay: 0.18 }); }),
    coins: safe(() => { [0, 0.07, 0.15, 0.24].forEach((delay, i) => tone({ freq: 2100 + i * 260, dur: 0.12, gain: 0.22, delay, wave: 'triangle' })); }),
    gulp: safe(() => { [0, 0.3, 0.6].forEach(delay => tone({ freq: 340, freq2: 130, dur: 0.14, gain: 0.4, delay })); }),
    fuse: safe((urgent, distance = 0) => {
      const v = 0.4 + 0.6 * attenuate(distance);
      burst({ dur: urgent ? 0.1 : 0.18, type: 'highpass', f0: 3800, gain: 0.3 * v });
      tone({ freq: urgent ? 1500 : 900, dur: 0.06, gain: 0.35 * v, wave: 'square', lp: 3000 });
    }),
    planted: safe(() => { [0, 0.12, 0.24].forEach(d => tone({ freq: 440, dur: 0.09, gain: 0.4, wave: 'square', lp: 2000, delay: d })); burst({ dur: 1.0, type: 'highpass', f0: 3200, gain: 0.35, delay: 0.3 }); }),
    defused: safe(() => { [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.25, gain: 0.4, wave: 'triangle', delay: i * 0.12 })); }),
    roundStart: safe(() => {
      tone({ freq: 392, dur: 0.22, gain: 0.3, wave: 'square', lp: 1500 });
      tone({ freq: 523, dur: 0.4, gain: 0.3, wave: 'square', lp: 1500, delay: 0.25 });
    }),
    roundEnd: safe(won => {
      (won ? [392, 494, 587] : [440, 370, 294]).forEach((f, i) => tone({ freq: f, dur: 0.3, gain: 0.3, wave: 'triangle', delay: i * 0.18 }));
    }),
  };
}
