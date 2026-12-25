import { HABIT_NAMES, HABIT_PRICE, HABIT_SHAKE, TEAM_NAMES, habitLevel } from '../../shared/constants.js';
// Small pure helpers for the client (unit-tested in Node).
import { WEAPONS } from '../../shared/weapons.js';
import { mapById } from '../../shared/maps.js';
import { MODES } from '../../shared/modes.js';
import { predictThrow, trapSpot } from '../../shared/throwing.js';

export function nextSlot(weapons, current, dir) {
  const slots = Object.keys(weapons).map(id => WEAPONS[id].slot).sort((a, b) => a - b);
  const i = slots.indexOf(WEAPONS[current]?.slot);
  return slots[(i + dir + slots.length) % slots.length] ?? 0;
}

// Direction of incoming damage relative to where I look: 0 front, +PI/2 right, ±PI behind.
export function hitAngle(myYaw, me, from) {
  const toSource = Math.atan2(-(from[0] - me.x), -(from[2] - me.z));
  const d = myYaw - toSource;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

export function musicFor(screen, iWon = false) {
  switch (screen) {
    case 'menu': case 'lobby': return 'cowboys';
    case 'freeze': case 'roundEnd': return 'desert';
    case 'matchEnd': return iWon ? 'cowboys' : 'failure';
    default: return null;            // silent while fighting, so shots and footsteps stay audible
  }
}

// Mouse wheel and trackpad: every mouse notch is one step, one trackpad swipe (many small events) is one step.
export function wheelStep(state, deltaY, now) {
  const quiet = now - (state.seen ?? -1e9) > 180;
  state.seen = now;
  if (quiet) { state.sum = 0; state.done = false; }
  const notch = Math.abs(deltaY) >= 90;
  state.sum = (state.sum ?? 0) + deltaY;
  if (notch ? now - (state.stepped ?? -1e9) < 60 : state.done || Math.abs(state.sum) < 40) return 0;
  const dir = Math.sign(notch ? deltaY : state.sum);
  state.sum = 0; state.done = true; state.stepped = now;
  return dir;
}

// Which way the surface under a bullet hole faces, or null if the point is in thin air.
export function surfaceNormal(point, boxes, eps = 0.02) {
  for (const b of boxes) {
    if (![0, 1, 2].every(i => point[i] >= b.min[i] - eps && point[i] <= b.max[i] + eps)) continue;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(point[i] - b.min[i]) <= eps) return [0, 1, 2].map(k => (k === i ? -1 : 0));
      if (Math.abs(point[i] - b.max[i]) <= eps) return [0, 1, 2].map(k => (k === i ? 1 : 0));
    }
  }
  return point[1] <= eps ? [0, 1, 0] : null;
}
const STREAKS = ['', '', 'Double trouble!', 'Triple threat!', 'Gunslinger!', 'Legend of the West!'];
export const streakText = n => STREAKS[Math.min(n, STREAKS.length - 1)];

// The ballot on what comes next (server/vote.js), as rows of cards: [{ id, title, cards }]. The number keys count on through all of them.
const ASK = { mode: { title: 'Game', name: id => MODES[id].name, note: id => MODES[id].blurb }, map: { title: 'Map', name: id => mapById(id).name, note: () => '' } };
const NAMED = 3;                        // so many names on a card, then only how many more
export function ballotLines(vote, myId = null, nameOf = id => String(id)) {
  let key = 0;
  return (vote?.ask ?? []).map(({ id, options, now, votes, won }) => ({ id, title: ASK[id].title, cards: options.map((option, n) => {
    const mine = votes[n].includes(myId), names = [...(mine ? ['You'] : []), ...votes[n].filter(v => v !== myId).map(nameOf)];
    return { q: id, n, option, key: ++key, name: ASK[id].name(option), note: n === now ? 'as it is now' : ASK[id].note(option), votes: votes[n].length, share: vote.voters ? votes[n].length / vote.voters : 0, mine,
      who: names.slice(0, NAMED).join(', ') + (names.length > NAMED ? ` +${names.length - NAMED}` : ''), won: won === n, lost: won !== undefined && won !== n };
  }) }));
}
export function ballotTitle(vote) {
  const over = vote.ask.some(a => a.won !== undefined);
  if (!over) return { text: 'What do we play next?', side: `${vote.voted} of ${vote.voters} voted · ${vote.left} s`, over };
  return { text: `Next: ${vote.ask.map(a => ASK[a.id].name(a.options[a.won])).join(' on ')}`, side: '', over };
}
export const awardText = a => `${a.title}: ${a.name} — ${a.unit === '%' ? `${a.value}% of shots hit` : `${a.value} ${a.unit}${a.value === 1 ? '' : 's'}`}`;
// What somebody did in a match, for their own end screen (server/awards.js).
export function summaryLines(tale) {
  if (!tale) return [];
  const n = (count, what) => `${count} ${what}${count === 1 ? '' : 's'}`, gun = WEAPONS[tale.gun];
  return [`${n(tale.kills, 'kill')}, ${n(tale.deaths, 'death')}`, tale.streak > 1 && `Best streak: ${tale.streak} in one life`,
    tale.longest > 0 && `Longest shot: ${tale.longest} m${gun ? ` (${gun.short ?? gun.name})` : ''}`, tale.hits !== null && `${tale.hits}% of your shots hit`].filter(Boolean);
}
const ROUND_TEXT = {
  elimination: t => `${TEAM_NAMES[t]} win the round!`, timeout: t => `${TEAM_NAMES[t]} win the round! (time ran out)`,
  explosion: () => 'KABOOM! Outlaws win the round', defused: () => 'Dynamite defused – Lawmen win the round',
};
export const roundText = (reason, team) => ROUND_TEXT[reason](team);

// What the death screen says. `kill` is the event; killer is null for explosions, kegs without a shooter and the train.
export function deathRecap(kill, killer, weapon) {
  if (killer === null) return { keg: 'Blown up by a powder keg', train: 'Run over by the train', firebottle: 'Burnt in your own side’s fire', beartrap: 'Caught in a bear trap', pinata: 'You went off like a piñata' }[kill.weapon] ?? 'Blown up by the dynamite';
  const far = kill.dist === undefined ? '' : ` · ${kill.dist} m away · they had ${kill.killerHp} health left`;
  return `Killed by ${killer} with ${weapon}${kill.headshot ? ' (headshot)' : ''}${far}`;
}
// What the helper shows for the thing in your hand: the flight of a throw, the spot for a trap, or nothing.
export function throwPreview({ alive, current, weapons }, eye, { yaw, pitch }, body, boxes) {
  const w = WEAPONS[current];
  if (!alive || !(weapons[current]?.count > 0)) return null;
  if (w?.kind === 'trap') return { spot: trapSpot(body, yaw, boxes), radius: w.radius };
  return w?.kind === 'throw' ? { ...predictThrow(eye, yaw, pitch, w, boxes), radius: w.radius } : null;
}
// Which picture of the loaded rounds the HUD draws: a cylinder, a few fat shells, or a row of cartridges.
export function ammoStyle(id) {
  if (id === 'revolver' || id === 'walker') return 'revolver';
  const w = WEAPONS[id];
  return w.pellets > 1 ? 'shotgun' : w.mag >= 10 ? 'rifle many' : 'rifle';
}

// ---- Burning Habit (server/cigarette.js, server/habit.js) ----
// The line under the crosshair: what the cigarette is doing, or what the habit costs. '' for nothing to say.
export function habitNote(me) {
  if (!me?.alive) return '';
  if (me.burning) return '🔥 You are on fire! Water or a Smoke Pot';
  if (me.bottle > 0) return `🔥 Burning bottle ${Math.ceil(me.bottle)}s: throw it!`;
  if (me.lighting) return '🚬 Lighting up…';
  const level = habitLevel(me.habit ?? 0);
  if (me.smoke > 0) return `🚬 ${Math.ceil(me.smoke)}s${me.deadCalm ? ' · DEAD CALM' : ''}`;
  if (me.calm > 0) return `🚬 Steady hand ${Math.ceil(me.calm)}s`;
  if (level > 0) return `${HABIT_NAMES[level]}: shaky hands · next smoke −${HABIT_PRICE[level]} health`;
  return '';
}
// What the 🚬 button says: the price of the next one, once there is one.
export function smokeLabel(me) {
  const cost = HABIT_PRICE[habitLevel(me?.habit ?? 0)];
  return me?.smoke > 0 ? '🚬↗' : cost > 0 ? `🚬−${cost}` : '🚬';
}
// How far smoke has drifted with the round's wind (radians, downwind along [cos, 0, sin] as fire jumps) after the share `f`
// of its life, `strength` metres at the end: [dx, dz].
export const windDrift = (angle, f, strength) => [Math.cos(angle) * strength * f, Math.sin(angle) * strength * f];
// The way of one puff of smoke from `from`: share of its life -> place. It rises, strays a little, and goes with the wind of the
// moment it was made: when the wind turns, only new smoke goes the new way.
export const puffPath = ([x, y, z], { stray = 0, rise, blow, wind }) => f => { const [wx, wz] = windDrift(wind, f, blow); return [x + stray * f + wx, y + f * rise, z + stray * f + wz]; };
// An angle turned towards another by at most `step`, the short way round.
export function turnToward(from, to, step) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
}
// How bright the ember of your own cigarette is: 1 while it burns, a flicker between 2.2 and 3 once the Dead Calm shot is ready.
export const emberGlow = (flare, t) => (flare ? 2.6 + 0.4 * Math.sin(t * 18) : 1);
// One voice per gunfighter: Christoph a little lower or higher by player number (playback rate), the same every time.
export const voicePitch = id => [1, 0.94, 1.06][((id % 3) + 3) % 3];
// How much the view sways: whiskey, or the shaking hand of a smoker without a cigarette.
export function swayOf(me) {
  const shake = me?.smoke > 0 ? 1 : HABIT_SHAKE[habitLevel(me?.habit ?? 0)];
  return Math.min(1, Math.max((me?.tipsy ?? 0) / 2, (shake - 1) / 0.7 * 0.6));
}
// While the page tries to get back, and once it is back.
export function reconnectText(tries, { stopping = false } = {}) {
  if (stopping) return `The server is restarting – back in a moment${tries ? ` (try ${tries})` : ''}`;
  return tries ? `Reconnecting… (try ${tries})` : 'Connection lost – trying to get back…';
}
// How smoothly it runs on somebody's device (public/js/framerate.js), for the host; below this a fight is hard to follow.
const CHOPPY = { fps: 28, low: 15 };
export const framesText = f => (f ? `${f.fps < CHOPPY.fps || f.low < CHOPPY.low ? '⚠ ' : ''}${f.fps} / ${f.low}${f.quality === 'low' ? ' (low graphics)' : ''}` : '–');
// A name on the scoreboard and in the admin page, with what the others should know about it.
export const scoreName = p => `${p.asleep ? '💤 ' : p.alive ? '' : '☠ '}${p.touch ? '📱 ' : ''}${p.name}${p.away ? ' (reconnecting…)' : p.asleep ? ' (asleep)' : ''}`;
// For somebody whose page had gone quiet and is back; `comesBack`: a fight in which the dead stand up again.
export const wakeText = ({ playing, comesBack = false }) => `Welcome back!${playing ? '' : comesBack ? ' You stand up in a moment' : ' You play again in the next round'}`;
export const awayText = seconds => (seconds < 2 ? '' : `You were away ${seconds < 100 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`}`);
// What the bar in the middle of the screen says about the connection, or null when all is well.
export const SLOW_PING_MS = 250, LOST_AFTER_MS = 4000;
export function connectionNote({ silentMs, ping }) {
  if (silentMs >= LOST_AFTER_MS) return { slow: false, text: reconnectText(0) };
  return ping >= SLOW_PING_MS ? { slow: true, text: `Slow connection: ${ping} ms` } : null;
}
// Would the server let you change sides now? In the warm-up it answers itself; in buy time only to a side with two fewer, or against a bot.
export function mayChangeSides(roster, id, phase) {
  if (phase === 'lobby') return true;
  const me = roster.find(p => p.id === id); if (phase !== 'freeze' || !me) return false;
  const own = roster.filter(p => p.team === me.team).length, others = roster.filter(p => p.team !== me.team);
  return own - others.length >= 2 || others.some(p => p.bot);
}
// ---- hits, impacts, wind ----
// How far the upper body of somebody who was just hit leans away from the shot: { x: back (+) or forward, z: left (+) or right }.
const FLINCH_TIME = 0.28;
export function flinchLean(yaw, at, from, damage, age) {
  const dx = from ? at.x - from[0] : 0, dz = from ? at.z - from[2] : 0, len = Math.hypot(dx, dz);
  if (len < 1e-6 || age < 0 || age >= FLINCH_TIME) return { x: 0, z: 0 };
  const force = Math.min(0.42, 0.12 + damage * 0.005) * Math.sin(Math.PI * Math.sqrt(age / FLINCH_TIME)) / len;      // quick there, slower back
  const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw), right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { x: -ahead * force, z: -right * force };
}
// What flies off when a bullet lands (materialAt in soundscape.js): solid bits, sparks that shine, puffs of dust.
const IMPACTS = {
  sand: { pieces: 0, puffs: 3, dust: '#d9bd8b', size: 0.42 },
  wood: { pieces: 4, piece: '#c9a06a', puffs: 1, dust: '#94714a', size: 0.2 },
  metal: { pieces: 6, piece: '#ffdc7d', sparks: true, puffs: 0 },
  stone: { pieces: 4, piece: '#8b877f', puffs: 2, dust: '#bdb8ae', size: 0.28 },
};
export const impactLook = material => IMPACTS[material] ?? IMPACTS.wood;
// The wind on the map, which has north at the top: an arrow through [x, y], pointing where fire and smoke go.
export const vane = (wind, x, y, r) => ({ tip: [x + Math.cos(wind) * r, y + Math.sin(wind) * r], tail: [x - Math.cos(wind) * r, y - Math.sin(wind) * r] });
export const subtitleOf = (who, german, english) => `${who}: “${german}” – ${english}`;
