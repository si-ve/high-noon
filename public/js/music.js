// Background music (CC0 tracks in /music/, see public/music/CREDITS.md). Cross-fades between tracks; silent while fighting.
// An iPhone ignores <audio>.volume (it always reads 1), so the level is counted here and, where
// there is Web Audio, applied by a gain node. `context` gives the AudioContext once there is one.
import { asset } from './asset.js';
export function createMusic(context = () => null) {
  const players = new Map();
  let wanted = null, volume = 0.5, unlocked = false, timer = null;
  const get = name => {
    if (!players.has(name)) {
      const audio = new Audio(asset(`music/${name}.mp3`)); audio.loop = name !== 'failure'; audio.volume = 0; audio.preload = 'auto';
      players.set(name, { audio, level: 0, gain: null });
    }
    return players.get(name);
  };
  function route(p) {
    const ctx = context(); if (p.gain || !ctx) return;
    try {
      const gain = ctx.createGain(); gain.gain.value = p.level;
      ctx.createMediaElementSource(p.audio).connect(gain); gain.connect(ctx.destination);
      p.gain = gain; p.audio.volume = 1;
    } catch { /* stays on the element's own volume */ }
  }
  function loudness(p, level) {
    p.level = level; route(p);
    if (p.gain) p.gain.gain.value = level; else p.audio.volume = level;
  }
  function fade() {
    let busy = false;
    for (const [name, p] of players) {
      const target = name === wanted && unlocked ? volume : 0, gap = target - p.level;
      if (Math.abs(gap) > 0.01) { loudness(p, Math.max(0, Math.min(1, p.level + Math.sign(gap) * Math.min(0.04, Math.abs(gap))))); busy = true; }
      else { loudness(p, target); if (target === 0 && !p.audio.paused) p.audio.pause(); }
    }
    if (!busy) { clearInterval(timer); timer = null; }
  }
  function apply() {
    if (unlocked && wanted && volume > 0) {
      const p = get(wanted); route(p);
      if (p.audio.paused) { if (p.audio.ended) p.audio.currentTime = 0; p.audio.play().catch(() => {}); }
    }
    if (!timer) timer = setInterval(fade, 60);
  }
  return {
    unlock() { if (unlocked) return; unlocked = true; apply(); },   // call from a click/keypress (browser autoplay rule)
    play(name) {
      if (name === wanted) return;
      wanted = name;
      if (name === 'failure') get(name).audio.currentTime = 0;
      apply();
    },
    setVolume(v) { volume = v; apply(); },
    state: () => ({ track: wanted, playing: !!wanted && !!players.get(wanted) && !players.get(wanted).audio.paused }),
  };
}
