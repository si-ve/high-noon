// Stages appended after "join". Each is [name, async fn]; ctx comes from browser-check.js.
export function stages(ctx) {
  const { A, B, until, st, sleep, check, OUT } = ctx;
  return [
    ['render', async () => {
      await sleep(1000);
      const a = await st(A);
      check(a.render.remotePlayers === 1, 'A should render 1 remote player, got ' + a.render.remotePlayers);
      await A.screenshot({ path: `${OUT}/lobby-A.png` });
    }],
  ];
}
