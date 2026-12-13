// Background music (CC0 tracks in /music/, see public/music/CREDITS.md). Cross-fades between tracks; silent while fighting.
export function createMusic() {
  const players = new Map();
  let wanted = null, volume = 0.5, unlocked = false, timer = null;
  const get = name => {
    if (!players.has(name)) { const a = new Audio(`/music/${name}.mp3`); a.loop = name !== 'failure'; a.volume = 0; a.preload = 'auto'; players.set(name, a); }
    return players.get(name);
  };
  function fade() {
    let busy = false;
    for (const [name, a] of players) {
      const target = name === wanted && unlocked ? volume : 0;
      if (Math.abs(a.volume - target) > 0.01) { a.volume = Math.max(0, Math.min(1, a.volume + Math.sign(target - a.volume) * Math.min(0.04, Math.abs(target - a.volume)))); busy = true; }
      else { a.volume = target; if (target === 0 && !a.paused && name !== wanted) a.pause(); }
    }
    if (!busy) { clearInterval(timer); timer = null; }
  }
  function apply() {
    if (unlocked && wanted && volume > 0) { const a = get(wanted); if (a.paused) { if (a.ended) a.currentTime = 0; a.play().catch(() => {}); } }
    if (!timer) timer = setInterval(fade, 60);
  }
  return {
    unlock() { if (unlocked) return; unlocked = true; apply(); },   // call from a click/keypress (browser autoplay rule)
    play(name) {
      if (name === wanted) return;
      wanted = name;
      if (name === 'failure') get(name).currentTime = 0;
      apply();
    },
    setVolume(v) { volume = v; apply(); },
    state: () => ({ track: wanted, playing: !!wanted && !!players.get(wanted) && !players.get(wanted).paused }),
  };
}
