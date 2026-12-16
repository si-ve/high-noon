// How the held weapon moves: drawing, bobbing, trailing, kicking, working the action and reloading.
// Pure: it only turns what happened into numbers; renderer.js applies them to the model.
const REST = [0.23, -0.19, -0.6], AIM = [0, -0.128, -0.55];
const DRAW_TIME = 0.3, COCKED = -0.55, DOWN = 0;
const KICK = { revolver: 1, rifle: 1.3, shotgun: 2, knife: 0, dynamite: 0, bottle: 0, walker: 1.7, colts: 0.8, sawedoff: 2.2, carbine: 1.1, evans: 0.7, buffalo: 2.6, bow: 0.3 };
// Whose moving parts and reload a newer weapon borrows.
const FAMILY = { walker: 'revolver', colts: 'revolver', sawedoff: 'shotgun', carbine: 'rifle', evans: 'rifle', buffalo: 'rifle', smokepot: 'dynamite', firebottle: 'dynamite', beartrap: 'dynamite' };
const ACTION = { revolver: 0.4, rifle: 0.65, shotgun: 0.3, knife: 0.4, dynamite: 0.55, bow: 0.3 };
const kindOf = id => FAMILY[id] ?? id;

const clamp = v => Math.max(0, Math.min(1, v));
const ease = v => v * v * (3 - 2 * v);
// 0 → 1 → 0 between a and b.
const hump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI));
// Rises over a..b, stays, falls over c..d.
const hold = (t, a, b, c, d) => ease(clamp((t - a) / (b - a))) * (1 - ease(clamp((t - c) / (d - c))));

export function createGunAnim() {
  let weapon = null, drawn = 0, kick = 0, shotAt = null, chambers = 0, turn = 0, bobPhase = 0, bobAmount = 0, swayX = 0, swayY = 0, aim = 0;
  let reload = null, clock = 0;
  const events = { ejected: false };

  return {
    shot(id) {
      shotAt = 0; events.ejected = false; kick = Math.max(kick, KICK[id] ?? 0);
      if (kindOf(id) === 'revolver') chambers++;
    },
    update(dt, s) {
      clock += dt;
      const kind = kindOf(s.weapon);
      if (s.weapon !== weapon) { if (weapon !== null) drawn = 0; else drawn = DRAW_TIME; weapon = s.weapon; shotAt = null; reload = null; kick = 0; }
      drawn = Math.min(DRAW_TIME, drawn + dt);
      kick = Math.max(0, kick - dt * 7);
      aim += ((s.aiming ? 1 : 0) - aim) * Math.min(1, dt * 14);
      bobAmount += (s.moving - bobAmount) * Math.min(1, dt * 8); bobPhase += dt * 11 * Math.max(0.3, s.moving);
      const trail = Math.min(1, dt * 10);
      swayX += (Math.max(-0.07, Math.min(0.07, s.yawRate * 0.022)) - swayX) * trail;
      swayY += (Math.max(-0.05, Math.min(0.05, -s.pitchRate * 0.022)) - swayY) * trail;
      turn += (chambers * Math.PI / 3 - turn) * Math.min(1, dt * 20); if (Math.abs(chambers * Math.PI / 3 - turn) < 1e-9) turn = chambers * Math.PI / 3;

      const lower = 1 - ease(drawn / DRAW_TIME), steady = 1 - aim * 0.75;
      // Two guns stay where they are: aiming brings neither to the middle.
      const sights = weapon === 'colts' ? REST : AIM;
      const pos = REST.map((v, i) => v + (sights[i] - v) * aim), rot = [0, 0.04 * (1 - aim), 0];
      pos[0] += (swayX + Math.sin(bobPhase * 0.5) * 0.016 * bobAmount) * steady;
      pos[1] += (swayY + Math.sin(bobPhase) * 0.016 * bobAmount + Math.sin(clock * 1.6) * 0.0015) * steady - lower * 0.32;
      pos[2] += kick * 0.085;
      rot[0] += kick * 0.16 - lower * 0.9; rot[1] += swayX * 0.8 * steady; rot[2] += swayX * -0.6 * steady;

      const pose = { pos, rot, cylinder: turn, hammer: COCKED, lever: 0, barrels: 0, shells: false, eject: 0, leftHand: { visible: false, push: 0, offset: [0, 0, 0] } };

      // ---- the action after a shot ----
      if (shotAt !== null) {
        shotAt += dt;
        const t = shotAt;
        if (kind === 'revolver') pose.hammer = t < 0.16 ? DOWN : DOWN + (COCKED - DOWN) * ease(clamp((t - 0.16) / 0.2));
        if (kind === 'shotgun') pose.hammer = DOWN;
        if (kind === 'rifle') {
          pose.lever = hold(t, 0.12, 0.3, 0.36, 0.58) * 0.85;
          pose.rot[2] += hump(t, 0.12, 0.6) * 0.12; pose.rot[0] += hump(t, 0.15, 0.55) * 0.08;
          if (t >= 0.3 && !events.ejected) { events.ejected = true; pose.eject = 1; }
        }
        if (weapon === 'knife') {
          const swing = hump(t, 0, 0.38);
          pose.rot[0] -= swing * 0.55; pose.rot[1] += swing * 0.9; pose.pos[0] -= swing * 0.22; pose.pos[2] -= swing * 0.2;
        }
        if (kind === 'dynamite') {
          const back = hump(t, 0, 0.18), forward = hump(t, 0.12, 0.55);
          pose.rot[0] += back * 0.5 - forward * 1.1; pose.pos[2] += back * 0.12 - forward * 0.35; pose.pos[1] += forward * 0.12;
        }
        if (t > ACTION[kind]) shotAt = null;
      }

      // ---- reloading ----
      if (s.reloading) {
        reload ??= { t: 0, dumped: false, rounds: Math.max(1, Math.min(6, s.rounds)), time: s.reloadTime || 2.2 };     // a long magazine goes in by the handful
        reload.t += dt;
        const f = clamp(reload.t / reload.time), tilt = hold(f, 0, 0.12, 0.9, 1), hand = pose.leftHand;
        hand.visible = true;
        if (kind === 'shotgun') {
          // The hand lets go of the fore-end first (down off it, then out to the left), so the barrels fall open
          // without swinging through it; it fetches two shells to the side of the open breech, and comes back
          // under the fore-end only once the gun has snapped shut.
          pose.barrels = -0.75 * hold(f, 0.12, 0.24, 0.78, 0.9);
          pose.rot[0] += tilt * 0.3; pose.rot[2] += tilt * 0.25; pose.pos[0] -= tilt * 0.08;
          if (f >= 0.26 && !reload.dumped) { reload.dumped = true; pose.eject = 2; }
          pose.shells = f >= 0.58 && f < 0.86;
          hand.push = hump(f, 0.46, 0.76);
          const down = hold(f, 0, 0.06, 0.95, 1), out = hold(f, 0.05, 0.12, 0.9, 0.95), belt = hump(f, 0.24, 0.48);
          hand.offset = [-0.15 * out, -0.1 * down - 0.12 * belt + 0.16 * hand.push, 0.12 * hand.push];
        } else {
          // One trip per round: down to the belt and back up into the gun.
          const beat = clamp((f - 0.12) / 0.78) * reload.rounds, step = beat % 1, loading = f > 0.12 && f < 0.9;
          hand.push = loading ? hump(step, 0.3, 0.95) : 0;
          const drop = loading ? 1 - hand.push : 1;
          if (kind === 'rifle' || kind === 'bow') {
            pose.rot[2] -= tilt * 0.5; pose.rot[0] += tilt * 0.15; pose.pos[0] -= tilt * 0.06;
            // the hand on the fore-end leaves it and comes back smoothly, down off it before it moves sideways
            const off = loading ? drop : tilt;
            hand.offset = [-0.04 * off * off, -0.05 * hand.push - 0.16 * off, 0.24 * tilt - 0.11 * hand.push];   // back along under the fore-end, up to the receiver
          } else {
            pose.rot[1] += tilt * 0.5; pose.rot[2] -= tilt * 0.45; pose.rot[0] += tilt * 0.2; pose.pos[0] -= tilt * 0.08;
            pose.cylinder += Math.floor(beat) * Math.PI / 3;
            hand.offset = [0.045 * hand.push - 0.03 * drop, 0.028 * hand.push - 0.15 * drop, -0.015 * hand.push];
          }
          pose.pos[1] -= hand.push * 0.006;
        }
      } else reload = null;
      return pose;
    },
  };
}
