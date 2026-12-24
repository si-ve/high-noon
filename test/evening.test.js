import { test } from 'node:test'; import assert from 'node:assert/strict';
import { startServer } from '../server/index.js';

test('the hall of fame counts a win by the share of the match somebody was there for, also on the real server', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  try {
    srv.game.onMatchEnd([{ name: 'Late', token: 'l', team: 'outlaws', kills: 1, deaths: 0, rounds: 2 }, { name: 'All', token: 'a', team: 'outlaws', kills: 1, deaths: 0, rounds: 4 }], 'outlaws', 4);
    const board = await (await fetch(`http://127.0.0.1:${srv.port}/api/admin/leaderboard`)).json();
    assert.deepEqual(board.map(e => [e.name, e.wins]), [['All', 1], ['Late', 0.5]]);
  } finally { await srv.close(); }
});
