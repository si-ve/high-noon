// What you hear and from where: how far a sound is, which side it comes from, footsteps, splashes, the train and the fuse.
import { inWater } from '../../shared/physics.js';
import { locate, stepsHeard } from './soundscape.js';

// S: the state of the page (main.js); level(): the map; arcsOn(): the setting that also shows where sounds come from.
export function createHearing({ S, audio, renderer, predictor, soundArcs, level, arcsOn }) {
  const dist = p => Math.hypot(p[0] - S.cam[0], p[1] - S.cam[1], p[2] - S.cam[2]);
  const heard = p => locate(S.camYaw, S.cam, p);      // which side a sound comes from
  // The sound of something a player does: at their place, or right here if it is you.
  function soundAt(id, play) {
    if (id === S.id) { play(0); return; }
    const p = S.snap?.players.find(q => q.id === id);
    if (p) play(dist([p.x, p.y + 1.6, p.z]), heard([p.x, p.y + 1.6, p.z]));
  }
  // An arc on the side a sound of the other side comes from (your own side is on the map already).
  function hearFrom(kind, pos, id) {
    if (!arcsOn() || !S.snap?.me.alive || S.snap.players.find(p => p.id === id)?.team === S.team) return;
    soundArcs.note(kind, pos, performance.now(), S.cam);
  }

  const indoors = p => !!p && level().interiors.some(r => p.x >= r.min[0] && p.x <= r.max[0] && p.z >= r.min[2] && p.z <= r.max[2]);
  let chugIn = 0;
  function chug(dt) {
    const t = S.snap?.train;
    if (!t || (chugIn -= dt) > 0) return;
    chugIn = 0.22;
    const at = [t.x, 1, level().train.z]; audio.chug(dist(at), heard(at));
  }
  function playAmbientSounds(dt, me, others, bomb) {
    audio.ambient(dt, S.cam);
    const walkers = [...others].filter(([id, q]) => id !== S.id && q.alive && q.moving).map(([id, q]) => [id, dist([q.x, q.y + 1, q.z])]);
    const b = predictor.body, speed = Math.hypot(b.vx, b.vz);
    const mounted = id => (id === S.id ? me.riding : others.get(id)?.riding);
    const wading = who => who.y < 0.3 && inWater(level().boxes.water, who.x, who.z);
    if (me.alive && b.onGround && stepsHeard(speed, wading(b))) walkers.push([S.id, 0]);      // sneaking is silent
    for (const [id, d] of walkers) {
      const left = (S.stepTimers.get(id) ?? 0) - dt;
      if (left <= 0) {
        const who = id === S.id ? predictor.body : others.get(id);
        const place = id === S.id ? undefined : heard([who.x, who.y, who.z]);
        if (wading(who)) { audio.splash(d, place); renderer.splash(who.x, who.z, mounted(id) ? 1.6 : 1); } else audio.footstep(d, indoors(who), place);
        if (id === S.id) { if (!mounted(id)) audio.spur(); } else hearFrom('step', [who.x, who.y, who.z], id);
        S.stepTimers.set(id, mounted(id) ? (S.hoof = !S.hoof) ? 0.11 : 0.24 : 0.4);            // hooves: da-dum, da-dum
      } else S.stepTimers.set(id, left);
    }
    if (bomb.state === 'planted') {
      S.fuseTimer -= dt;
      if (S.fuseTimer <= 0) { const urgent = bomb.timeLeft < 10; audio.fuse(urgent, bomb.x === undefined ? 0 : dist([bomb.x, bomb.y, bomb.z])); S.fuseTimer = urgent ? 0.4 : 1; }
    }
  }
  return { dist, heard, soundAt, hearFrom, chug, playAmbientSounds };
}
