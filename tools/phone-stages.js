// A phone in the match: an emulated 844×390 touch screen, driven by real (multi-)touch events.
export function stages(ctx) {
  const { until, st, sleep, check, OUT, admin } = ctx;
  let P, cdp;
  const fingers = new Map();
  const touch = () => cdp.send('Input.dispatchTouchEvent', { type: fingers.size ? (fingers.fresh ? 'touchStart' : 'touchMove') : 'touchEnd', touchPoints: [...fingers].map(([id, p]) => ({ id, ...p })) });
  const down = async (id, x, y) => { fingers.set(id, { x, y }); fingers.fresh = true; await touch(); fingers.fresh = false; };
  const move = async (id, x, y) => { fingers.set(id, { x, y }); await touch(); };
  const up = async id => { fingers.delete(id); await touch(); };
  const box = selector => P.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, selector);
  const tap = async (selector, id = 9) => { const at = await box(selector); check(at, 'no button ' + selector); await down(id, at.x, at.y); await sleep(60); await up(id); };
  const button = name => `#touch [data-act="${name}"]`;
  // Whatever can be touched or must be read may not lie on top of each other, and nothing may hang off the screen.
  const layout = (more = '') => P.evaluate(more => {
    const shown = [...document.querySelectorAll('#touch [data-act], #weapons div, #hp, #ammo, #money, #minimap, #timer, #score' + more)]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && e.textContent.length + e.offsetWidth > 0)
      .map(e => ({ name: e.dataset.act ?? (e.id || e.parentElement.id || 'slot'), r: e.getBoundingClientRect() })).filter(e => e.r.width > 0);
    const bad = [];
    for (const [i, a] of shown.entries()) {
      if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) bad.push(`${a.name} off screen`);
      for (const b of shown.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 2 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 2) bad.push(`${a.name} over ${b.name}`);
    }
    if (more.includes('#combo') && !shown.some(e => e.name === 'combo')) bad.push('no pop-up was on screen');
    return bad;
  }, more);
  const me =async () => (await st(P)).me;
  return [
    ['phone-join', async () => {
      await admin('stop', {});
      P = await ctx.newPhone('phone'); cdp = await P.context().newCDPSession(P);
      check(await P.evaluate(() => document.body.classList.contains('touch')), 'a phone gets the touch controls');
      await P.fill('#name', 'Fone'); await P.tap('#join-btn');
      await until(async () => (await st(P)).connected, 5000, 'the phone joins');
      check((await admin('state')).players.find(p => p.name === 'Fone')?.touch === true, 'the server knows it is a phone');
      await until(async () => !!(await box(button('fire'))), 3000, 'fire button');
      check(!(await box('#help')), 'the keyboard line is hidden on a phone');
      // In the warm-up, where the shop has no time limit (a new page's first frames can outlast a freeze time here).
      await until(async () => !!(await box(button('shop'))), 3000, 'shop button');
      await tap(button('shop'));
      await until(async () => (await st(P)).buyMenuOpen, 3000, 'shop by tapping');
      await tap('#buymenu .item:nth-of-type(1)');
      await until(async () => !!(await me()).weapons.rifle, 3000, 'a rifle by tapping');
      await tap('#buymenu .item:last-of-type');
      await until(async () => !(await st(P)).buyMenuOpen, 3000, 'shop closed by tapping');
      check((await admin('start', {})).ok, 'start with the phone');
    }],
    ['phone-play', async () => {
      await until(async () => (await st(P)).phase === 'live' && (await me()).alive, 15000, 'live round');
      check((await layout()).length === 0, 'layout: ' + (await layout()).join(', '));
      const start = await me();
      await down(1, 130, 290); await move(1, 130, 200);                       // left thumb pushes the stick up
      await until(async () => { const m = await me(); return Math.hypot(m.x - start.x, m.z - start.z) >= 2; }, 6000, 'walking with the stick');
      const ammo = (await st(P)).hud.ammo;
      await tap(button('fire'), 2);                                           // second thumb, while still walking
      await until(async () => (await st(P)).hud.ammo !== ammo, 4000, 'a tap on fire shoots');
      await up(1);
      const yaw = (await st(P)).look.yaw;
      await down(3, 560, 130); await move(3, 620, 130); await move(3, 700, 130); await up(3);
      check(Math.abs((await st(P)).look.yaw - yaw) > 0.3, 'swiping turns the view');
      await tap('#weapons div[data-slot="3"]');
      await until(async () => (await me()).current === 'knife', 3000, 'knife by tapping its slot');
      await tap('#weapons div[data-slot="2"]');
      await until(async () => (await me()).current === 'revolver', 3000, 'back to the revolver');
      const fov = (await st(P)).render.fov;
      await tap(button('aim'));
      await until(async () => (await st(P)).render.fov < fov - 5, 3000, 'sights');
      await tap(button('aim'));
      await P.screenshot({ path: `${OUT}/phone.png` });
      await tap(button('settings'));
      await until(async () => (await st(P)).settingsOpen, 3000, 'settings by tapping');
      check(!!(await box('#set-touchSens')) && !(await box('#set-sensitivity')) && !(await box('#settings .keys')), 'the phone has its own settings, no mouse and no keys');
      await P.screenshot({ path: `${OUT}/phone-settings.png` });
      await tap(button('settings'));
      await until(async () => !(await st(P)).settingsOpen, 3000, 'settings closed');
    }],
    ['phone-ride', async () => {
      const id = (await st(P)).id, p = ctx.game.players.get(id), horse = ctx.game.horses.find(h => h.by === null);
      Object.assign(p, { x: horse.x, y: horse.y, z: horse.z, vx: 0, vz: 0 });
      await until(async () => (await box(button('use'))) && (await P.textContent(button('use'))).includes('Ride'), 5000, 'a button to ride');
      await tap(button('use'));
      await until(async () => !!(await me()).riding, 3000, 'mounted by tapping');
      await until(async () => (await P.textContent(button('use'))).includes('Get off'), 3000, 'the button now gets off');
      await tap(button('use'));
      await until(async () => !(await me()).riding, 3000, 'dismounted');
    }],
    ['phone-combo', async () => {                                             // a combo pop-up may not hide the crosshair or the buttons
      await P.evaluate(() => window.__shoot.feed([{ type: 'combo', combo: 'stareDown' }, { type: 'combo', combo: 'lastSmoke' }]));
      await until(async () => !!(await box('#combo div')), 2000, 'the pop-up shows on the phone');
      await P.addStyleTag({ content: '#combo div { animation: none !important; }' });   // measure the boxes where they rest
      const bad = await layout(', #combo div, #crosshair, #prompt, #progress, #reloading');
      check(bad.length === 0, 'pop-up layout: ' + bad.join(', '));
      await P.screenshot({ path: `${OUT}/phone-combo.png` });
      await until(async () => (await st(P)).hud.combo === '', 6000, 'the pop-up goes away');
    }],
    ['phone-screens', async () => {
      await P.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await sleep(400);     // joining went full screen
      await P.setViewportSize({ width: 667, height: 375 }); await sleep(600);
      check((await layout()).length === 0, 'small phone layout: ' + (await layout()).join(', '));
      await P.screenshot({ path: `${OUT}/phone-small.png` });
      await P.setViewportSize({ width: 390, height: 844 }); await sleep(600);
      check(!!(await box('#rotate')), 'held upright it asks to be turned');
      await P.setViewportSize({ width: 844, height: 390 }); await sleep(600);
      check(!(await box('#rotate')), 'and is quiet again');
      await P.context().close();
      await admin('stop', {});
    }],
    ['check-page', async () => {
      check(await ctx.A.locator('#join a[href="/check"]').count() === 1, 'the join screen links to the device test');
      await ctx.A.close(); await ctx.B.close();      // nothing comes after this, and two games drawn in software starve the measurement
      const C = await ctx.newPhone('check', '/check');
      await until(async () => /ready/i.test(await C.textContent('#verdict')), 30000, 'a verdict');
      const lines = await C.$$eval('#lines li', all => all.map(e => `${e.className}: ${e.textContent}`));
      check(lines.length === 3 && lines[0].startsWith('ok') && lines[2].startsWith('ok'), 'device test: ' + lines.join(' | '));
      await C.screenshot({ path: `${OUT}/check-phone.png` });
      await C.tap('#sound');
      await C.context().close();
    }],
  ];
}
