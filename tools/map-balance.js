// Plays rounds of bots against bots on a map and reports who wins and where the dynamite goes: npm run map:balance -- gulch 100
// A map that follows the guidelines should be fair: neither side wins much more than 65 % of the rounds, and every site gets planted now and then.
import { Game } from '../server/game.js';
import { mapById, sitesOf } from '../shared/maps.js';
import { TICK_DT } from '../shared/constants.js';

const map = mapById(process.argv[2] ?? 'gulch'), target = Number(process.argv[3] ?? 100), perSide = Number(process.argv[4] ?? 4);
const seed = n => () => (n = (n * 16807) % 2147483647) / 2147483647;     // the same rounds every time
const stats = { rounds: 0, outlaws: 0, lawmen: 0, planted: Object.fromEntries(sitesOf(map).map(s => [s.id, 0])), byReason: {} };

const game = new Game({ config: { freezeTime: 1, roundTime: 120, roundEndTime: 0.5, matchEndTime: 0.5, bombTime: 40, roundsToWin: 1e9 }, map, rng: seed(12345) });
for (let i = 0; i < perSide; i++) { game.addBot('outlaws'); game.addBot('lawmen'); }
game.startMatch();
for (let guard = 0; stats.rounds < target && guard < target * 130 * 30; guard++) {
  game.tick(TICK_DT);
  for (const e of game.drainEvents()) {
    if (e.type === 'planted') stats.planted[e.site] = (stats.planted[e.site] ?? 0) + 1;
    if (e.type === 'roundWon') { stats.rounds++; stats[e.team]++; stats.byReason[e.reason] = (stats.byReason[e.reason] ?? 0) + 1; }
  }
}
const pct = n => `${Math.round(100 * n / Math.max(1, stats.rounds))} %`;
console.log(`${map.name}: ${stats.rounds} rounds, ${perSide} bots a side`);
console.log(`  Outlaws won ${stats.outlaws} (${pct(stats.outlaws)}), Lawmen won ${stats.lawmen} (${pct(stats.lawmen)})`);
console.log(`  how rounds ended: ${Object.entries(stats.byReason).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  dynamite planted: ${Object.entries(stats.planted).map(([k, v]) => `site ${k} ${v}`).join(', ')}`);
