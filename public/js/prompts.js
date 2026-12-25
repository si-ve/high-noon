// The objective line, what can be done right here, and the name of that action for the phone's use button.
import { HORSE_REACH, PICKUP_RANGE } from '../../shared/constants.js';
import { plantSpot, siteNames } from '../../shared/sites.js';
import { LONG_GUNS, WEAPONS } from '../../shared/weapons.js';

// " at the Bank" once the bundle is planted on a map with named sites.
const planted = (level, bomb) => { const s = level.sites?.find(x => x.id === bomb.site); return s ? ` at the ${s.name}` : ''; };

// Texts for the dynamite objective, from what this player is allowed to know.
function objective({ me, bomb, body, level, phase, nameOf }) {
  const out = { objective: '', prompt: '', use: '' };
  if ((phase !== 'live' && phase !== 'freeze') || bomb.state === 'none') return out;      // (none: Team Deathmatch and Gun Game)
  const near = (p, r) => Math.hypot(body.x - p.x, body.z - p.z) <= r;
  if (me.team === 'outlaws') {
    if (bomb.state === 'planted') out.objective = `Planted${planted(level, bomb)}! Keep the Lawmen away`;
    else if (bomb.mine) out.objective = '🧨 You carry the dynamite – plant it in a red ring';
    else if (bomb.state === 'dropped') out.objective = 'The dynamite was dropped – pick it up!';
    else if (bomb.carrier !== null) out.objective = `Protect ${nameOf(bomb.carrier)}, who carries the dynamite`;
    if (phase === 'live' && me.alive && bomb.mine && plantSpot(level, body.x, body.z)) { out.prompt = bomb.progress > 0 ? 'Planting…' : 'Hold E to plant (stand still)'; out.use = 'Plant'; }
  } else {
    out.objective = bomb.state === 'planted' ? `🧨 Defuse the dynamite${planted(level, bomb)} before it blows!` : `Stop the Outlaws from planting in ${siteNames(level)}`;
    if (phase === 'live' && me.alive && bomb.state === 'planted' && near(bomb, 1.8)) { out.prompt = bomb.progress > 0 ? 'Defusing…' : 'Hold E to defuse (stand still)'; out.use = 'Defuse'; }
  }
  if (bomb.state === 'exploded' || bomb.state === 'defused') out.objective = '';
  return out;
}

// Plus what can be done right here. body: where I am (predicted); snap: the server's drops, horses and Gatling guns.
export function prompts(view) {
  const { me, snap, body: b, level } = view, out = objective(view);
  const offer = (prompt, use) => { out.prompt = prompt; out.use = use; };
  const gun = me.alive && LONG_GUNS.some(id => me.weapons[id]) && snap.drops.find(d => Math.hypot(b.x - d.x, b.z - d.z) <= PICKUP_RANGE);
  if (gun && !out.prompt) offer(`E: take the ${WEAPONS[gun.weapon].name}`, 'Take');
  if (me.gatling) offer(me.gatling.cooling ? 'Gatling cooling down… · E: leave it' : `Gatling: ${me.gatling.rounds} rounds · E: leave it`, 'Leave');
  else if (me.alive && !me.riding && !out.prompt && snap.horses?.some(h => h.by === null && Math.hypot(b.x - h.x, b.z - h.z) <= HORSE_REACH && Math.abs(b.y - h.y) < 0.8)) offer('E: ride the horse · E again to get off', 'Ride');
  else if (me.alive && !out.prompt && level.gatlings?.some((g, i) => snap.gatlings[i]?.by === null && Math.hypot(b.x - g.x, b.z - g.z) <= 1.6 && Math.abs(b.y - g.y) < 0.6)) offer('E: man the Gatling gun', 'Man');
  if (me.alive && me.riding && !out.use) out.use = 'Get off';
  return out;
}
