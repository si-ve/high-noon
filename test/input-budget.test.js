import { test } from 'node:test'; import assert from 'node:assert/strict';
import { liveGame, cmd, advance } from './helpers.js';
import { TICK_DT, WALK_SPEED } from '../shared/constants.js';

const forward = seq => cmd(seq, { keys: { f: true, b: false, l: false, r: false, j: false } });

test('a client that sends far more inputs than ticks does not walk faster', () => {
  const { game, a } = liveGame(); a.z = 20;
  const z0 = a.z;
  for (let tick = 0; tick < 30; tick++) {                  // one second of ticks, three inputs queued for each
    for (let k = 0; k < 3; k++) game.queueInput(a.id, forward(tick * 3 + k + 1));
    game.tick(TICK_DT);
  }
  assert.ok(Math.abs(a.z - z0) < WALK_SPEED * 1.3, `walked ${Math.abs(a.z - z0).toFixed(1)} m in a second`);
});

test('a late input burst after a gap catches up, so a hiccup costs no distance', () => {
  const { game, a } = liveGame(); a.z = 20;
  const z0 = a.z;
  let seq = 0;
  for (let tick = 0; tick < 30; tick++) {
    if (tick === 10 || tick === 11) { game.tick(TICK_DT); continue; }       // two ticks with nothing arriving
    game.queueInput(a.id, forward(++seq));
    if (tick === 12) { game.queueInput(a.id, forward(++seq)); game.queueInput(a.id, forward(++seq)); }   // and the two late ones
    game.tick(TICK_DT);
  }
  const honest = (30 * TICK_DT) * WALK_SPEED;
  assert.ok(Math.abs(Math.abs(a.z - z0) - honest) < honest * 0.1, `walked ${Math.abs(a.z - z0).toFixed(2)} m, expected about ${honest.toFixed(2)}`);
});

test('a silent player still falls to the ground', () => {
  const { game, a } = liveGame(); Object.assign(a, { y: 3, vy: 0, onGround: false });
  advance(game, 1.5);
  assert.equal(a.y, 0);
});

test('a paused match is not given up on while everyone is away, only a running one is', () => {
  const { game, a, b, c, d } = liveGame();
  assert.ok(game.setPaused(true).ok ?? true);
  for (const p of [a, b, c, d]) { p.token = 't' + p.id; game.removePlayer(p.id); }
  assert.notEqual(game.emptyFor, null, 'the grace period has started');
  advance(game, 200);                                   // much longer than the grace
  assert.equal(game.phase !== 'lobby', true, 'the match is still there');
  game.setPaused(false);
  advance(game, 200);
  assert.equal(game.phase, 'lobby', 'after the pause the grace runs out as before');
});
