import { Game } from '../server/game.js';
import { TICK_DT } from '../shared/constants.js';

const wall = (a, b) => ({ min: a, max: b, color: '#888888', kind: 'wall' });
export const TEST_MAP = {
  name: 'test',
  size: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 },
  boxes: [
    wall([-31, 0, -31], [-30, 6, 31]), wall([30, 0, -31], [31, 6, 31]),
    wall([-31, 0, -31], [31, 6, -30]), wall([-31, 0, 30], [31, 6, 31]),
    wall([-1, 0, 4], [1, 3, 5]),
  ],
  spawns: {
    outlaws: Array.from({ length: 8 }, (_, i) => [-10, 0, -7 + i * 2]),
    lawmen: Array.from({ length: 8 }, (_, i) => [10, 0, -7 + i * 2]),
  },
  overview: { pos: [0, 40, 30], yaw: 0, pitch: -1 },
  site: { x: 0, z: 0, radius: 7 },
};
export const cmd = (seq, o = {}) => ({ seq, keys: { f: false, b: false, l: false, r: false, j: false }, yaw: 0, pitch: 0, fire: false, reload: false, slot: 0, ...o });
export function place(p, x, z, yaw = 0, pitch = 0) { Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0, onGround: true, yaw, pitch }); }
export function advance(game, seconds) { const n = Math.round(seconds / TICK_DT); for (let i = 0; i < n; i++) game.tick(TICK_DT); }
export const FAST = { freezeTime: 0.1, roundTime: 30, roundEndTime: 0.1, matchEndTime: 0.1, roundsToWin: 2 };
export const newGame = (config = FAST) => new Game({ config, map: TEST_MAP, rng: () => 0.5 });
// a (outlaws) vs b (lawmen), plus bystanders c (outlaws) and d (lawmen) parked far away so rounds don't end when a or b dies.
export function liveGame(config = FAST) {
  const game = newGame(config);
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.2);
  assert(game.phase === 'live', 'liveGame must reach live, got ' + game.phase);
  place(c, -25, 25); place(d, 25, 25); place(a, 0, 0); place(b, 0, -10);
  return { game, a, b, c, d };
}
import assert from 'node:assert/strict';
