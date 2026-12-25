// The snapshot as it travels: players as short rows of integers, numbers rounded, and only the parts that changed
// since the last one on this connection. A WebSocket never loses or reorders a message, so the other end can keep
// what it was told. The server encodes, every client decodes back to the shape the game code works with.
import { TEAMS } from './constants.js';
import { WEAPONS } from './weapons.js';

const HELD = [...Object.keys(WEAPONS), 'gatling'];
const CM = 100, MRAD = 1000;

// Every number to `places` decimals, right through arrays and objects.
function round(v, places) {
  if (typeof v === 'number') return Math.round(v * places) / places;
  if (Array.isArray(v)) return v.map(x => round(x, places));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x, places)]));
  return v;
}

const row = p => [p.id, TEAMS.indexOf(p.team) | p.alive << 1 | +!!p.wanted << 2 | +!!p.riding << 3 | +!!p.moving << 4 | +!!p.smoking << 5 | +!!p.burning << 6 | +!!p.low << 7 | +!!p.safe << 8 | +!!p.mega << 9,
  Math.round(p.x * CM), Math.round(p.y * CM), Math.round(p.z * CM), Math.round(p.yaw * MRAD), Math.round(p.pitch * MRAD),
  HELD.indexOf(p.weapon), p.hat, p.scarf];

const player = ([id, bits, x, y, z, yaw, pitch, weapon, hat, scarf]) => ({
  id, team: TEAMS[bits & 1], alive: !!(bits & 2), x: x / CM, y: y / CM, z: z / CM, yaw: yaw / MRAD, pitch: pitch / MRAD,
  weapon: HELD[weapon], wanted: !!(bits & 4), hat, scarf, riding: !!(bits & 8), moving: !!(bits & 16),
  ...(bits & 32 && { smoking: true }), ...(bits & 64 && { burning: true }), ...(bits & 128 && { low: true }), ...(bits & 256 && { safe: true }), ...(bits & 512 && { mega: true }),      // a cigarette in the mouth, flames (Burning Habit)
});

// Copies into `out` the entries of `from` that differ from what was last sent. Gone counts as null.
// `ready` holds what was already written this tick (the same object goes to everybody): value -> its JSON.
function changes(from, sent, places, out, ready) {
  for (const [key, value] of Object.entries(from)) {
    const shared = ready && value !== null && typeof value === 'object';
    let text = shared ? ready.get(value) : undefined;
    if (text === undefined) { text = JSON.stringify(round(value ?? null, places)); if (shared) ready.set(value, text); }
    if (sent.get(key) === text) continue;
    sent.set(key, text); out.push([key, text]);
  }
  return out;
}
const object = parts => `{${parts.map(([key, text]) => `"${key}":${text}`).join()}}`;

export function createEncoder() {
  const top = new Map(), mine = new Map();           // key -> the JSON last sent for it
  // The message as text, put together from what is already written. `ready`: a Map that lives for one tick and is handed to
  // every connection, so that the world is rounded and written once and not sixteen times.
  const text = (snap, ready) => {
    const { t, players, me, ev, ...rest } = snap;
    let rows = ready?.get(players); if (rows === undefined) { rows = JSON.stringify(players.map(row)); ready?.set(players, rows); }
    const out = changes(rest, top, 1000, [['t', JSON.stringify(t)], ['P', rows]], ready);
    if (me) {
      const changed = changes(me, mine, 10000, []);  // finer: the client predicts its own movement from these
      if (changed.length) out.push(['me', object(changed)]);
    }
    if (ev?.length) out.push(['ev', JSON.stringify(round(ev, 1000))]);
    return object(out);
  };
  return Object.assign(snap => JSON.parse(text(snap)), { text });
}

// What did not change is the same object as in the snapshot before (a copy of it all, 30 times a second, made phones stutter), so
// a snapshot is only to be read.
export function createDecoder() {
  const top = {}, mine = {};
  return message => {
    if (message?.t !== 'snap') return message;
    const { t, P, me, ev = [], ...changed } = message;
    Object.assign(top, changed); Object.assign(mine, me);
    /** @type {any} */
    const snap = { t, ...top, players: P.map(player), ev };
    if (Object.keys(mine).length) snap.me = { ...mine };
    return snap;
  };
}
