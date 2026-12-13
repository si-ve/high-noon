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
    ['buy', async () => {
      check((await admin('start', {})).ok, 'start match');
      await until(async () => (await st(A)).phase === 'freeze' && (await st(A)).buyMenuOpen, 3000, 'buy menu opens on freeze');
      const before = await st(A); check(before.hud.money === '$800', 'money before buy: ' + before.hud.money);
      await A.evaluate(() => window.__shoot.key('Digit3'));
      await until(async () => (await st(A)).hud.money === '$500', 1500, 'money $500 after buying dynamite');
      await A.screenshot({ path: `${OUT}/freeze-A.png` });
    }],
    ['move', async () => {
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
    ['feed', async () => {
      const a = await st(A), b = await st(B);
      await A.evaluate(([k, v]) => window.__shoot.feed([{ type: 'kill', killer: k, victim: v, weapon: 'revolver', headshot: true }]), [a.id, b.id]);
      const s = await st(A);
      check(s.killFeed.length === 1, 'kill feed should have 1 entry, has ' + s.killFeed.length);
      check(s.killFeed[0].includes('Alice') && s.killFeed[0].includes('Bob'), 'kill feed text: ' + s.killFeed[0]);
      await A.screenshot({ path: `${OUT}/live-A.png` });
    }],
    ['fire', async () => {
      const ammo0 = (await st(A)).hud.ammo;
      let sawEffect = false;
      await A.evaluate(() => window.__shoot.input({ fire: true, slot: 2 }));
      const end = Date.now() + 450;
      while (Date.now() < end) { if ((await st(A)).render.effects >= 1) sawEffect = true; await sleep(30); }
      await A.evaluate(() => window.__shoot.input(null));
      await sleep(500);
      const ammo = (await st(A)).hud.ammo, mag = parseInt(ammo, 10);
      check(Number.isInteger(mag) && mag <= 5 && ammo.includes('/'), `ammo should drop to <= 5 after firing (before ${ammo0}, after ${ammo})`);
      check(sawEffect, 'no effect (tracer/flash) was rendered while firing');
    }],
    ['keys', async () => {
      // Holding Tab (scoreboard) auto-repeats keydown; every repeat must be swallowed or focus escapes the page.
      const prevented = await A.evaluate(() => [false, true, true].map(repeat => {
        const e = new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', repeat, cancelable: true, bubbles: true });
        window.dispatchEvent(e); return e.defaultPrevented;
      }));
      check(prevented.every(Boolean), 'Tab keydown (incl. auto-repeat) must be preventDefault-ed, got ' + JSON.stringify(prevented));
      check(await A.evaluate(() => document.getElementById('team-switch').tabIndex === -1), 'team-switch button must not be tab-focusable');
      // Accidental Ctrl+W / reload while connected should ask for confirmation.
      const guarded = await A.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
      check(guarded, 'beforeunload must be guarded while connected');
    }],
    ['dead-view', async () => {
      const a = await st(A), b = await st(B);
      const game = ctx.game, victim = game.players.get(a.id), killer = game.players.get(b.id);
      check(victim.alive && killer.alive, 'both must be alive before the staged kill');
      game.applyDamage(killer, victim, 999, false, 'revolver');
      await until(async () => (await st(A)).me.alive === false, 2000, 'A dead');
      await sleep(400);
      const d = await st(A);
      check(/Spectating Bob/.test(d.hud.spectating ?? ''), 'A should spectate Bob, got: ' + d.hud.spectating);
      check(d.render.remotePlayers === 0, 'the watched player must not be drawn in front of the camera, visible models: ' + d.render.remotePlayers);
      await A.screenshot({ path: `${OUT}/dead-A.png` });
    }],
  ];
}
