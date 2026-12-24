// Plays rounds of bots against bots on a map and reports who wins and where the dynamite goes: npm run map:balance -- gulch 100
// A map that follows the guidelines should be fair: neither side wins much more than 65 % of the rounds, and every site gets planted now and then.
import { Game } from '../server/game.js';
import { mapById, sitesOf } from '../shared/maps.js';
import { TICK_DT } from '../shared/constants.js';
import { createDeathLog } from '../server/deathlog.js';

// With --deaths every death goes into data/deaths.jsonl, for the heat map on /maps (as one of a bot).
const args = process.argv.slice(2).filter(a => a !== '--deaths'), keep = args.length < process.argv.length - 2;
const map = mapById(args[0] ?? 'gulch'), target = Number(args[1] ?? 100), perSide = Number(args[2] ?? 4);
const seed = n => () => (n = (n * 16807) % 2147483647) / 2147483647;     // the same rounds every time
const stats = { rounds: 0, outlaws: 0, lawmen: 0, planted: Object.fromEntries(sitesOf(map).map(s => [s.id, 0])), byReason: {}, plantsUnderTrain: 0, defuses: 0, defusesUnderTrain: 0, trainKills: 0, trainPasses: 0 };

const game = new Game({ config: { freezeTime: 1, roundTime: 120, roundEndTime: 0.5, matchEndTime: 0.5, bombTime: 40, roundsToWin: 1e9 }, map, rng: seed(12345) });
if (keep) game.onDeath = createDeathLog('data/deaths.jsonl').note;
for (let i = 0; i < perSide; i++) { game.addBot('outlaws'); game.addBot('lawmen'); }
game.startMatch();
let wasIn = false, liveAt = 0, lastPhase = '';
const plantTimes = [], roundTimes = [];
for (let guard = 0; stats.rounds < target && guard < target * 130 * 30; guard++) {
  game.tick(TICK_DT);
  if (game.phase === 'live' && lastPhase !== 'live') liveAt = game.time;
  lastPhase = game.phase;
  const inTown = game.train.x !== null;                       // a train is on the rails at this tick
  if (inTown && !wasIn) stats.trainPasses++;
  wasIn = inTown;
  for (const e of game.drainEvents()) {
    if (e.type === 'planted') { stats.planted[e.site] = (stats.planted[e.site] ?? 0) + 1; plantTimes.push(game.time - liveAt); if (inTown) stats.plantsUnderTrain++; }
    if (e.type === 'defused') { stats.defuses++; if (inTown) stats.defusesUnderTrain++; }
    if (e.type === 'kill' && e.weapon === 'train') stats.trainKills++;
    if (e.type === 'roundWon') { roundTimes.push(game.time - liveAt); stats.rounds++; stats[e.team]++; stats.byReason[e.reason] = (stats.byReason[e.reason] ?? 0) + 1; }
  }
}
const pct = n => `${Math.round(100 * n / Math.max(1, stats.rounds))} %`;
console.log(`${map.name}: ${stats.rounds} rounds, ${perSide} bots a side`);
console.log(`  Outlaws won ${stats.outlaws} (${pct(stats.outlaws)}), Lawmen won ${stats.lawmen} (${pct(stats.lawmen)})`);
console.log(`  how rounds ended: ${Object.entries(stats.byReason).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  dynamite planted: ${Object.entries(stats.planted).map(([k, v]) => `site ${k} ${v}`).join(', ')}`);
const median = a => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1].toFixed(0) : '-');
if (map.train) {
  const plants = Object.values(stats.planted).reduce((a, b) => a + b, 0);
  console.log(`  train: ${stats.trainPasses} passes, ${stats.trainKills} people run over; plants while a train was on the rails ${stats.plantsUnderTrain}/${plants}, defuses ${stats.defusesUnderTrain}/${stats.defuses}`);
  console.log(`  a round lasts ${median(roundTimes)} s (median) after it goes live; the dynamite goes down at ${median(plantTimes)} s (median)`);
}
