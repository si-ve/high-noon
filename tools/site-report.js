// Where the dynamite goes wrong, per site: bot rounds, and for every site the Outlaws plan for: how often the carrier gets there alive, starts and finishes a plant, who kills
// him and from where. npm run map:sites -- gulch 300 [bots a side] [seed]
import { Game } from '../server/game.js';
import { plannedSite } from '../server/bots.js';
import { mapById, sitesOf } from '../shared/maps.js';
import { TICK_DT } from '../shared/constants.js';
import { spawnCentre, walkLength } from './map-analysis.js';

const map = mapById(process.argv[2] ?? 'gulch'), target = Number(process.argv[3] ?? 300), perSide = Number(process.argv[4] ?? 4), sd = Number(process.argv[5] ?? 12345);
const seed = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
const sites = sitesOf(map), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const game = new Game({ config: { freezeTime: 1, roundTime: 120, roundEndTime: 0.5, matchEndTime: 0.5, bombTime: 40, roundsToWin: 1e9 }, map, rng: seed(sd) });
for (let i = 0; i < perSide; i++) { game.addBot('outlaws'); game.addBot('lawmen'); }
game.startMatch();

const S = Object.fromEntries(sites.map(s => [s.id, { planned: 0, reached: 0, reachedAt: [], started: 0, plantedHere: 0, plantedAt: [], spots: {}, carrierDeaths: 0, deathsBeforeRing: 0, deathCells: {}, killerCells: {}, weapons: {}, killerSide: {}, won: 0, plantUnderTrain: 0 }]));
const cell = (x, z) => `${x < 0 ? 'W' : 'E'}${Math.floor(Math.abs(x) / 4) * 4}${z < 0 ? 'N' : 'S'}${Math.floor(Math.abs(z) / 4) * 4}`;
let R = null, rounds = 0, lastPhase = '', liveAt = 0, prevState = 'none', prevCarrier = null, byParity = { 1: {}, 0: {} };
for (let guard = 0; rounds < target && guard < target * 130 * 30; guard++) {
  game.tick(TICK_DT);
  if (game.phase === 'live' && lastPhase !== 'live') { liveAt = game.time; const site = plannedSite(game); R = { site, id: site.id, reached: false, started: false }; S[site.id].planned++; byParity[game.rounds.round % 2][site.id] = (byParity[game.rounds.round % 2][site.id] ?? 0) + 1; }
  lastPhase = game.phase;
  const b = game.bomb, carrier = game.players.get(b.carrier);
  if (R && game.phase === 'live') {
    const st = S[R.id];
    if (b.state === 'carried' && carrier?.alive) {
      if (!R.reached && flat(carrier, R.site) <= R.site.radius) { R.reached = true; st.reached++; st.reachedAt.push(game.time - liveAt); }
      if (!R.started && b.actor === carrier.id && b.progress > 0) { R.started = true; st.started++; }
    }
    if (prevState === 'carried' && b.state === 'dropped') {                       // the carrier died on this tick
      st.carrierDeaths++; if (!R.reached) st.deathsBeforeRing++;
      const k = cell(b.x, b.z); st.deathCells[k] = (st.deathCells[k] ?? 0) + 1;
    }
  }
  for (const e of game.drainEvents()) {
    if (e.type === 'kill' && R && prevCarrier !== null && e.victim === prevCarrier && game.phase === 'live') {
      const st = S[R.id], killer = game.players.get(e.killer);
      st.weapons[e.weapon] = (st.weapons[e.weapon] ?? 0) + 1;
      if (killer) { const k = cell(killer.x, killer.z); st.killerCells[k] = (st.killerCells[k] ?? 0) + 1; }
    }
    if (e.type === 'planted' && R) {
      const st = S[e.site], k = `${Math.round(e.pos[0])},${Math.round(e.pos[2])}`;
      st.plantedHere++; st.plantedAt.push(game.time - liveAt); st.spots[k] = (st.spots[k] ?? 0) + 1; if (game.train.x !== null) st.plantUnderTrain++;
      R.plantedAt = e.site;
    }
    if (e.type === 'roundWon') { rounds++; if (R) { if (e.team === 'outlaws') S[R.id].won++; R = null; } }
  }
  prevState = b.state; prevCarrier = b.state === 'carried' ? b.carrier : (prevState === 'carried' ? prevCarrier : null);
  if (b.state === 'carried') prevCarrier = b.carrier;
}

const pct = (n, d) => (d ? `${Math.round(100 * n / d)}%` : '-'), avg = a => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-');
const top = (o, n = 5) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}:${v}`).join(' ');
console.log(`${map.name}: ${rounds} rounds, ${perSide} bots a side, seed ${sd}`);
console.log(`  the Outlaws' plan by round parity (odd/even): ${sites.map(s => `${s.name} ${byParity[1][s.id] ?? 0}/${byParity[0][s.id] ?? 0}`).join(', ')}`);
for (const s of sites) {
  const t = S[s.id];
  console.log(`${s.name} (${s.id}): planned ${t.planned} rounds`);
  console.log(`  carrier reaches the ring alive ${t.reached} (${pct(t.reached, t.planned)}), at ${avg(t.reachedAt)} s; starts a plant ${t.started} (${pct(t.started, t.planned)}); dynamite goes down in it ${t.plantedHere} (${pct(t.plantedHere, t.planned)} of plans), at ${avg(t.plantedAt)} s, ${t.plantUnderTrain} under a train`);
  console.log(`  carrier killed ${t.carrierDeaths}x (${t.deathsBeforeRing} before the ring); where (4 m cells): ${top(t.deathCells)}; by whom, from (4 m cells): ${top(t.killerCells)}; with: ${top(t.weapons)}`);
  console.log(`  plant spots used: ${top(t.spots, 6)}; Outlaws won ${t.won} of ${t.planned} (${pct(t.won, t.planned)})`);
  const sp = ['outlaws', 'lawmen'].map(team => `${team} spawn centre ${walkLength(map, spawnCentre(map, team), [s.x, s.z]).toFixed(1)} m`);
  console.log(`  walking: ${sp.join(', ')}`);
}
