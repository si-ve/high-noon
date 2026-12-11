// Stages appended after "join". Each is [name, async fn]; ctx comes from browser-check.js.
export function stages(ctx) {
  const { A, B, until, st, sleep, check, OUT, admin } = ctx;
  return [
    ['render', async () => {
      await sleep(1000);
      const a = await st(A);
      check(a.render.remotePlayers === 1, 'A should render 1 remote player, got ' + a.render.remotePlayers);
      await A.screenshot({ path: `${OUT}/lobby-A.png` });
    }],
    ['move', async () => {
      check((await admin('start', {})).ok, 'start match');
      await until(async () => (await st(A)).phase === 'live' && (await st(B)).phase === 'live', 8000, 'live phase');
      const start = (await st(A)).me;
      await A.evaluate(() => window.__shoot.input({ keys: { f: true } }));
      await sleep(1000);
      await A.evaluate(() => window.__shoot.input(null));
      await sleep(500);
      const a = await st(A);
      const moved = Math.hypot(a.me.x - start.x, a.me.z - start.z);
      check(moved >= 3, 'A should have moved >= 3 m, moved ' + moved.toFixed(2));
      check(Math.abs(a.predicted.x - a.me.x) < 0.3 && Math.abs(a.predicted.z - a.me.z) < 0.3, `prediction drifted: predicted (${a.predicted.x.toFixed(2)},${a.predicted.z.toFixed(2)}) server (${a.me.x.toFixed(2)},${a.me.z.toFixed(2)})`);
    }],
  ];
}
