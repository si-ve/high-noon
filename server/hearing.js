// What bots hear. A gunshot or a blast of the other side reaches every bot within range; running boots and hoofs only those close by
// (sneaking makes no sound, and neither does a bow). A noise close by is worth a look, one far off turns a head.
import { WEAPONS } from '../shared/weapons.js';

export const GUNSHOT = 45, BLAST = 60, STEPS = 9, HOOFS = 18, WORTH_A_LOOK = 18;
const RUNNING = 3, REMEMBERED = 2.5, AGAIN = 1, BLUR = 2.5;      // metres a second; seconds; seconds between two noises that change a bot's mind; metres
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function noise(game, by, at, reach) {
  if (game.phase !== 'live') return;
  for (const p of game.players.values()) {
    if (!p.brain || !p.alive || p.team === by?.team || flat(p, at) > reach) continue;
    p.brain.heard = { x: at.x, z: at.z, d: flat(p, at), until: game.time + REMEMBERED };
  }
}
// Boots and hoofs of the other side, listened for whenever the bot also looks around.
export function listen(game, p) {
  if (game.phase !== 'live') return;
  for (const q of game.players.values()) {
    if (q.team === p.team || !q.alive || q.sneaking || !q.onGround || Math.hypot(q.vx, q.vz) < RUNNING) continue;
    const d = flat(p, q);
    if (d <= (q.riding ? HOOFS : STEPS)) p.brain.heard = { x: q.x, z: q.z, d, until: game.time + REMEMBERED };
  }
}
// Where to go and see, with some doubt about the exact spot, or null.
export function alarm(game, p) {
  const { heard, hearAt = 0 } = p.brain;
  if (!heard || game.time > heard.until || heard.d > WORTH_A_LOOK || game.time < hearAt) return null;
  p.brain.heard = null; p.brain.hearAt = game.time + AGAIN;
  const off = () => (game.brainRandom() - 0.5) * 2 * BLUR;
  return { x: heard.x + off(), z: heard.z + off() };
}
export const farNoise = (game, p) => (p.brain.heard && game.time <= p.brain.heard.until ? p.brain.heard : null);
// A hissing stick that would hurt this bot, if one lies close by: the other side's, or its own with a short fuse.
export const hissing = (game, p) => [...game.dynamites.values()].find(d => WEAPONS[d.kind ?? 'dynamite'].effect === 'blast' && (d.team !== p.team || (d.hurtsOwner && d.owner === p.id))
  && flat(p, d) < (d.radius ?? WEAPONS.dynamite.radius) + 1 && Math.abs(d.y - p.y) < 3) ?? null;
