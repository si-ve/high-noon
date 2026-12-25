// A phone in the match: an emulated 844×390 touch screen, driven by real (multi-)touch events.
import { TOUCH_TIPS } from '../public/js/tips.js';

export function stages(ctx) {
  const { until, st, sleep, check, OUT, admin } = ctx;
  // A tap puts the game back into full screen (see main.js), and a full-screen window cannot be resized: leave it first.
  const resize = async (page, size) => { await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await page.setViewportSize(size); };
  let P, cdp;
  const fingers = new Map();
  const touch = () => cdp.send('Input.dispatchTouchEvent', { type: fingers.size ? (fingers.fresh ? 'touchStart' : 'touchMove') : 'touchEnd', touchPoints: [...fingers].map(([id, p]) => ({ id, ...p })) });
  const down = async (id, x, y) => { fingers.set(id, { x, y }); fingers.fresh = true; await touch(); fingers.fresh = false; };
  const move = async (id, x, y) => { fingers.set(id, { x, y }); await touch(); };
  const up = async id => { fingers.delete(id); await touch(); };
  const box = selector => P.evaluate(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, selector);
  const tap = async (selector, id = 9) => { const at = await box(selector); check(at, 'no button ' + selector); await down(id, at.x, at.y); await sleep(60); await up(id); };
  const button = name => `#touch [data-act="${name}"]`;
  // Whatever can be touched or must be read may not lie on top of each other or on the crosshair, hang into the notch or cut off its own text.
  const layout = (notch = 0, more = '') => P.evaluate(([notch, more]) => {
    const shown = [...document.querySelectorAll('#touch [data-act], #weapons div, #hp, #ammo, #money, #team-badge, #fps, #minimap, #timer, #score, #round, #objective, #center, #team-switch, #tip' + more)]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
      .map(e => ({ e, name: e.dataset.act || e.id || (e.dataset.slot ? `slot ${e.dataset.slot}` : e.parentElement.id), r: e.getBoundingClientRect() })).filter(e => e.r.width > 0);
    const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
    const aim = { left: innerWidth / 2 - 14, right: innerWidth / 2 + 14, top: innerHeight / 2 - 14, bottom: innerHeight / 2 + 14 };
    const bad = [];
    for (const [i, a] of shown.entries()) {
      if (a.r.left < notch - 0.5 || a.r.top < 0 || a.r.right > innerWidth - notch + 0.5 || a.r.bottom > innerHeight + 0.5) bad.push(`${a.name} off screen`);
      if (a.name !== 'crosshair' && over(a.r, aim)) bad.push(`${a.name} over the crosshair`);
      const text = document.createRange(); text.selectNodeContents(a.e);
      const t = text.getBoundingClientRect();
      if (a.e.closest('#weapons') && (t.top < a.r.top - 1 || t.bottom > a.r.bottom + 1 || t.left < a.r.left - 1 || t.right > a.r.right + 1)) bad.push(`${a.name} text cut off`);
      for (const b of shown.slice(i + 1)) if (over(a.r, b.r)) bad.push(`${a.name} over ${b.name}`);
    }
    if (more.includes('#combo') && !shown.some(e => e.name === 'combo')) bad.push('no pop-up was on screen');
    if (more.includes('#combo') && !shown.some(e => e.name === 'combo')) bad.push('no pop-up was on screen');
    return bad;
  }, [notch, more]);
  // A thumb needs room: how big a button has to be at least, on a usual screen and on a very low one. Scores, guide and settings only show behind the ☰.
  const small = least => P.evaluate(least => [...document.querySelectorAll('#touch [data-act], #weapons div')].filter(e => e.getClientRects().length).map(e => ({ name: e.dataset.act ?? 'slot', r: e.getBoundingClientRect() }))
    .filter(({ r }) => Math.min(r.width, r.height) < least - 0.5).map(({ name, r }) => `${name} only ${Math.round(r.width)}×${Math.round(r.height)}`), least);
  const buttonsShown = () => P.evaluate(() => [...document.querySelectorAll('#touch [data-act]')].filter(e => e.getClientRects().length).map(e => e.dataset.act));
  // [what it is, width, height, notch at each side, home indicator]
  const PHONES = [
    ['iPhone in Safari', 852, 283, 59, 21], ['small iPhone in Safari', 812, 275, 50, 21], ['iPhone SE in Safari', 667, 325, 0, 0],
    ['iPhone from the home screen', 852, 393, 59, 21], ['Pixel in Chrome', 886, 322, 0, 0], ['Pixel full screen', 952, 427, 0, 0],
  ];
  const me = async () => (await st(P)).me;
  const setting = (id, value) => P.evaluate(([id, value]) => { const e = document.getElementById(`set-${id}`); if (e.type === 'checkbox') e.checked = value; else e.value = value; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, value]);
  // Somebody to aim at, in a round that is running, with no train on its way, and the revolver in hand.
  async function opponent() {
    const game = ctx.game, p = game.players.get((await st(P)).id), foe = [...game.players.values()].find(q => q.team !== p.team && q.alive) ?? game.addPlayer('Target').player;
    if (game.phase !== 'live') { game.startMatch(); game.rounds.timeLeft = 0.01; } await until(async () => game.phase === 'live' && (await st(P)).phase === 'live', 15000, 'live');
    Object.assign(game.train, { x: null, phase: game.phase, warned: false, next: game.time + 3600 }); check(p.team !== foe.team && p.alive && foe.alive, 'somebody to shoot at');
    await tap('#weapons div[data-slot="2"]'); await until(async () => (await me()).current === 'revolver', 3000, 'the revolver'); return { game, p, foe, mag: () => p.weapons.revolver.mag };
  }
  return [
    ['phone-join', async () => {
      await admin('stop', {});
      P = await ctx.newPhone('phone'); cdp = await P.context().newCDPSession(P);
      check(await P.evaluate(() => document.body.classList.contains('touch')), 'a phone gets the touch controls');
      check(await P.evaluate(async () => { const v = document.createElement('video'); v.muted = true; v.src = '/awake.webm'; await v.play(); v.pause(); return v.videoWidth; }) === 160, 'the video that keeps a phone awake over plain HTTP plays');
      await P.fill('#name', 'Fone'); await P.tap('#join-btn');
      await until(async () => (await st(P)).connected, 5000, 'the phone joins');
      check((await admin('state')).players.find(p => p.name === 'Fone')?.touch === true, 'the server knows it is a phone');
      await until(async () => !!(await box(button('fire'))), 3000, 'fire button');
      check(!(await box('#help')), 'the keyboard line is hidden on a phone');
      // In the warm-up, where the shop has no time limit (a new page's first frames can outlast a freeze time here).
      await until(async () => !!(await box(button('shop'))), 3000, 'shop button');
      await tap(button('shop'));
      await until(async () => (await st(P)).buyMenuOpen, 3000, 'shop by tapping');
      await P.screenshot({ path: 'test-output/phone-shop.png' });
      await tap('#buymenu .buy-rifle');
      await until(async () => !!(await me()).weapons.rifle, 3000, 'a rifle by tapping');
      await tap('#buymenu .item.close');
      await until(async () => !(await st(P)).buyMenuOpen, 3000, 'shop closed by tapping');
      check((await admin('start', {})).ok, 'start with the phone');
    }],
    ['phone-play', async () => {
      await until(async () => (await st(P)).phase === 'live' && (await me()).alive, 15000, 'live round');
      check((await layout()).length === 0, 'layout: ' + (await layout()).join(', '));
      const start = await me();
      await down(1, 130, 290); await move(1, 130, 200);                       // left thumb pushes the stick up
      await until(async () => { const m = await me(); return Math.hypot(m.x - start.x, m.z - start.z) >= 2; }, 6000, 'walking with the stick');
      // A light push walks quietly and a hard one runs, in any direction.
      const player = ctx.game.players.get((await st(P)).id), speed = () => Math.hypot(player.vx, player.vz);
      Object.assign(ctx.game.train, { x: null, phase: ctx.game.phase, warned: false, next: ctx.game.time + 3600 });      // it would run over whoever is measured here
      const open = () => Object.assign(player, { x: 0, y: 0, z: 0 });       // the middle of the street, nothing to bump into
      // A thumb never rests: the browser may hold a single movement back until the next one.
      const walks = (x, y, from, to, what) => until(async () => { open(); await move(1, x + Math.random(), y); return speed() > from && speed() < to; }, 4000, what);
      await walks(143, 268, 1, 3.3, 'a light push to walk'); check(player.sneaking, 'and without a sound');
      await walks(200, 220, 5, 6, 'a hard push to run');
      await up(1);                                                            // (these events cannot lift one finger of two)
      await tap(button('crouch')); await until(() => player.low, 2000, 'crouched by tapping'); await P.screenshot({ path: `${OUT}/phone-crouch.png` });
      await tap(button('crouch')); await until(() => !player.low, 2000, 'and up again'); await down(1, 130, 290); await move(1, 130, 200);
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
      // Scores, guide and settings are behind one button, with their names on them; the same button closes what they opened.
      const menu = ['scores', 'help', 'settings'], entries = async () => (await buttonsShown()).filter(a => menu.includes(a)).length;
      check(await entries() === 0, 'the menu starts closed'); check((await buttonsShown()).length <= 10, 'too many buttons at once: ' + (await buttonsShown()).join(', '));
      check(!(await small(44)).length, 'too small for a thumb: ' + (await small(44)).join(', '));
      await tap(button('menu')); await until(async () => await entries() === 3, 2000, 'three entries behind the menu button'); await P.screenshot({ path: `${OUT}/phone-menu.png` });
      check(await P.evaluate(() => ['Scores', 'Guide', 'Settings'].every(w => document.getElementById('touch').innerText.includes(w))), 'the entries say what they are');
      await tap(button('scores')); await until(() => box('#scoreboard'), 2000, 'the scoreboard'); check(await entries() === 0, 'choosing closes the menu');
      await tap(button('menu')); await until(async () => !(await box('#scoreboard')), 2000, 'the menu button puts the scoreboard away');
      await tap(button('menu')); await tap(button('help')); await until(async () => (await st(P)).guideOpen, 2000, 'the guide'); await tap(button('menu')); await until(async () => !(await st(P)).guideOpen, 2000, 'the guide put away');
      await tap(button('menu')); await until(async () => await entries() === 3, 2000, 'open again'); await down(4, 560, 130); await up(4); await until(async () => await entries() === 0, 2000, 'a tap anywhere else closes the menu');
      await tap(button('menu')); await tap(button('settings'));
      await until(async () => (await st(P)).settingsOpen, 3000, 'settings by tapping');
      check(!!(await box('#set-touchSens')) && !(await box('#set-sensitivity')) && !(await box('#settings .keys')), 'the phone has its own settings, no mouse and no keys');
      await P.screenshot({ path: `${OUT}/phone-settings.png` });
      await tap(button('menu'));
      await until(async () => !(await st(P)).settingsOpen, 3000, 'settings closed');
    }, { needs: ['phone-join'] }],
    ['phone-autofire', async () => {
      // The thumbs do nothing here: the gun fires while the crosshair is on an enemy, and only then.
      const { game, p, foe, mag } = await opponent(), look = yaw => P.evaluate(y => window.__shoot.input({ yaw: y, pitch: -0.05 }), yaw);
      const place = () => { check(foe.alive, 'the enemy died too early'); Object.assign(p, { x: -20, y: 0, z: 0, vx: 0, vz: 0, hp: 100 }); Object.assign(foe, { x: -13, y: 0, z: 0, vx: 0, vz: 0, hp: 100 }); p.weapons.revolver.mag = 6; };
      await look(0); place(); await sleep(900); check(mag() === 6, 'it fired at nothing');
      await look(-1.5708); await until(() => mag() < 6, 3000, 'a shot without a thumb'); check(foe.hp < 100 || !foe.alive, 'and it hit');
      await setting('autoFire', false); await P.screenshot({ path: `${OUT}/phone-autofire.png` });       // a picture can take longer than the enemy has to live
      await look(0); await sleep(400); place(); await setting('autoFire', true); game.clouds.push({ id: 9901, kind: 'smoke', x: -16.5, y: 0, z: 0, r: 2.5, until: game.time + 30, nextBurnAt: 0, owner: p.id, team: p.team });
      await sleep(300); await look(-1.5708); await sleep(900); check(mag() === 6, 'it fired through smoke'); game.clouds.length = 0; await until(() => mag() < 6, 3000, 'a shot once the smoke is gone');
      await setting('autoFire', false); await sleep(200); place(); await sleep(900); check(mag() === 6, 'it fired although switched off'); await setting('autoFire', true); await P.evaluate(() => window.__shoot.input(null));
    }, { needs: ['phone-play'] }],
    ['phone-follow', async () => {
      // Aim assist: while a finger turns the view, the view goes along with part of an enemy's walk. Never by itself, not through smoke, and not for a mouse.
      const { game, p, foe, mag } = await opponent(), PIXEL = 0.0052, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), yaw = async () => (await st(P)).look.yaw;
      const finger = { press: x => down(3, x, 130), to: x => move(3, x, 130), lift: () => up(3) }, mouse = { press: async x => { await P.mouse.move(x, 130); await P.mouse.down(); }, to: x => P.mouse.move(x, 130), lift: () => P.mouse.up() };
      // A browser holds back the first few pixels of a swipe, so each one goes far out first and then to where it should be.
      const swipe = async (hand, px) => { await hand.press(600); await hand.to(660); await hand.to(600 + px); };
      // Down the street by swiping, then an enemy 10 m ahead: 60 cm to the left of the crosshair, and to the right in twelve steps of 10 cm while the hand goes px to the right.
      let ahead; const put = side => Object.assign(foe, { x: p.x - Math.sin(ahead) * 10 + Math.cos(ahead) * side, y: 0, z: p.z - Math.cos(ahead) * 10 - Math.sin(ahead) * side, vx: 0, vz: 0, hp: 100 });
      const walk = async (px, hand = finger) => {
        Object.assign(p, { x: -20, y: 0, z: 0, vx: 0, vz: 0, hp: 100 }); Object.assign(foe, { x: -20, y: 0, z: 6, vx: 0, vz: 0 }); game.rounds.timeLeft = 60;
        for (let i = 0, off; i < 20 && Math.abs(off = wrap(await yaw() + Math.PI / 2) / PIXEL) > 2; i++) { await swipe(finger, Math.max(-250, Math.min(220, off))); await up(3); }
        await swipe(hand, 0); await sleep(300); ahead = await yaw(); put(-0.6); await sleep(500); const before = await yaw();
        for (let i = 1; i <= 12; i++) { put(-0.6 + i / 10); await hand.to(600 + px * i / 12); await sleep(40); }
        await sleep(300); const turned = before - await yaw(); await hand.lift(); return turned;
      };
      await setting('autoFire', false); const near = (a, b) => Math.abs(a - b) < 0.002, own = 12 * PIXEL;
      const rests = await walk(0); check(near(rests, 0), `the view turned by itself: ${rests}`);
      const helped = await walk(12) - own; check(helped > 0.02 && helped < 0.06, `it should go along with about 0.05 of the enemy's 0.12, not ${helped}`); await P.screenshot({ path: `${OUT}/phone-follow.png` });
      game.clouds.push({ id: 9902, kind: 'smoke', x: -15, y: 0, z: 0, r: 2.5, until: game.time + 60, nextBurnAt: 0, owner: p.id, team: p.team }); const blind = await walk(12) - own; game.clouds.length = 0; check(near(blind, 0), `it followed somebody through smoke: ${blind}`);
      await setting('assist', 'off'); const off = await walk(12) - own; await setting('assist', 'mid'); check(near(off, 0), `it followed although switched off: ${off}`);
      const moused = await walk(12, mouse) - own; check(near(moused, 0), `it helped a mouse: ${moused}`);
      // The gun, too, fires by itself for a finger only, and not while a shot would end the moment in which nobody can hurt you.
      const stand = async () => { ahead = await yaw(); put(0); p.weapons.revolver.mag = 6; };
      await setting('autoFire', true); await stand(); await sleep(900); check(mag() === 6, 'it fired for a mouse');
      p.safeUntil = game.time + 60; await sleep(300); await down(3, 600, 130); await up(3); await sleep(900); check(mag() === 6, 'it gave the protection away'); p.safeUntil = 0; await until(() => mag() < 6, 3000, 'a shot once the protection is over');
    }, { needs: ['phone-play'] }],
    ['phone-pinata', async () => {
      // The piñata with thumbs: the knife out of the bottom bar, then the fire button.
      const { hangPinata } = await import('../server/pinata.js'), { game, p, foe } = await opponent(), look = (await st(P)).look; game.cfg.mode = 'deathmatch';
      Object.assign(p, { x: -20, y: 0, z: 0, vx: 0, vz: 0, hp: 100, safeUntil: game.time + 60 }); Object.assign(foe, { x: 20, y: 0, z: 20 }); hangPinata(game, { x: -20 - Math.sin(look.yaw) * 1.3, z: -Math.cos(look.yaw) * 1.3, hits: 3 });
      await until(async () => /Tap the knife/.test((await st(P)).hud.prompt), 3000, 'what to do on a phone'); await P.screenshot({ path: `${OUT}/phone-pinata-up.png` });
      await tap('#weapons [data-slot="3"]'); await until(async () => (await me()).current === 'knife', 3000, 'the knife in hand');
      const fire = await box(button('fire')); check(fire, 'a fire button'); await down(4, fire.x, fire.y); await until(async () => (await me()).armor === 200, 5000, 'MEGA by holding the fire button'); await up(4);
      const lines = await P.evaluate(() => { const e = document.getElementById('hp'), r = document.createRange(); r.selectNodeContents(e); return { rows: new Set([...r.getClientRects()].map(b => Math.round(b.top / 12))).size, fits: e.scrollWidth <= e.clientWidth }; }); check(lines.rows === 1 && lines.fits, 'health and armor on one line: ' + JSON.stringify(lines));
      await sleep(500); await P.screenshot({ path: `${OUT}/phone-pinata-mega.png` }); game.cfg.mode = 'dynamite'; await until(async () => (await me()).armor === 0, 2000, 'and it is over');
    }, { needs: ['phone-play'] }],
    ['phone-ride', async () => {
      const id = (await st(P)).id, p = ctx.game.players.get(id), horse = ctx.game.horses.find(h => h.by === null);
      Object.assign(p, { x: horse.x, y: horse.y, z: horse.z, vx: 0, vz: 0 });
      await until(async () => (await box(button('use'))) && (await P.textContent(button('use'))).includes('Ride'), 5000, 'a button to ride');
      await tap(button('use'));
      await until(async () => !!(await me()).riding, 3000, 'mounted by tapping');
      await until(async () => (await P.textContent(button('use'))).includes('Get off'), 3000, 'the button now gets off');
      await tap(button('use'));
      await until(async () => !(await me()).riding, 3000, 'dismounted');
    }, { needs: ['phone-play'] }],
    ['phone-iphone', async () => {
      // Before anything else, the join screen as Safari on an iPhone shows it: what to tap and what to read, without scrolling.
      const I = await ctx.newPhone('iphone', '/?debug=1&quality=low', { viewport: { width: 852, height: 283 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
      const seen = await I.evaluate(() => ['#join-btn', '#homescreen'].map(s => { const r = document.querySelector(s)?.getBoundingClientRect(); const card = document.querySelector('#join .card').getBoundingClientRect(); return !!r && r.height > 0 && r.top >= card.top && r.bottom <= Math.min(innerHeight, card.bottom - 6); }));
      await I.screenshot({ path: `${OUT}/iphone-join.png` });
      check(seen[0] && seen[1], `iPhone join screen: join button visible ${seen[0]}, home screen hint visible ${seen[1]}`);
      await I.context().close();
      check(!(await box('#homescreen')), 'no such hint elsewhere');
      // The busiest a phone screen gets: warm-up, on a horse, every tool carried, and the longest lines of a match.
      await admin('stop', {});
      await until(async () => (await st(P)).phase === 'lobby' && (await me()).alive, 5000, 'back in the warm-up');
      await P.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await sleep(400);     // joining went full screen
      const cdpSize = async (width, height, notch, home) => {
        await resize(P, { width, height });
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: notch, right: notch, bottom: home } });
        await sleep(500);
      };
      // A match just won, with a full house: the end screen lies over everything until it is closed, so Close has to be in sight.
      ctx.game.events.push({ type: 'matchWon', team: 'lawmen', awards: [] });
      await until(async () => (await st(P)).endScreenOpen, 3000, 'the end screen');
      await cdpSize(852, 283, 59, 21);
      const close = await P.evaluate(() => {
        const table = document.querySelector('#endscreen table');
        while (table.rows.length < 17) table.append(table.rows[1].cloneNode(true));
        const b = document.querySelector('#endscreen button').getBoundingClientRect(), r = document.querySelector('#endscreen').getBoundingClientRect();
        return b.top >= r.top && b.bottom <= Math.min(r.bottom, innerHeight);
      });
      await P.screenshot({ path: `${OUT}/iphone-end.png` });
      check(close, 'the Close button of the end screen is out of sight');
      await tap('#endscreen button');
      await until(async () => !(await st(P)).endScreenOpen, 3000, 'end screen closed by tapping');
      await cdpSize(844, 390, 0, 0);
      const id = (await st(P)).id, p = ctx.game.players.get(id), horse = ctx.game.horses.find(h => h.by === null);
      for (const item of ['shotgun', 'lasso', 'whiskey']) ctx.game.buy(id, item);
      Object.assign(p, { x: horse.x, y: horse.y, z: horse.z, vx: 0, vz: 0 });
      await until(async () => (await box(button('use'))) && (await P.textContent(button('use'))).includes('Ride'), 5000, 'a horse at hand');     // hidden, it keeps its last word
      await tap(button('use'));
      await until(async () => (await me()).riding && (await P.textContent(button('use'))).includes('Get off'), 3000, 'riding');
      await tap('#weapons div[data-slot="2"]');
      await until(async () => !!(await box(button('fan'))) && !!(await box(button('lasso'))) && !!(await box(button('whiskey'))), 3000, 'every tool');
      await P.evaluate(longest => {
        const say = { timer: '1:45', round: 'Round 12 · first to 8', objective: '🧨 You carry the dynamite – plant it in the red ring' };
        for (const [id, text] of Object.entries(say)) document.getElementById(id).textContent = text;
        const fourth = document.querySelector('#weapons div').cloneNode(); fourth.textContent = '4  Dynamite'; fourth.className = '';
        fourth.dataset.slot = '4'; document.getElementById('weapons').append(fourth);
        // A first-time hint, on a copy so that the game cannot take it away again in the middle of the measuring.
        const tip = document.getElementById('tip'), hint = tip.cloneNode();
        hint.textContent = longest;
        hint.hidden = false; tip.replaceWith(hint);
      }, Object.values(TOUCH_TIPS).sort((a, b) => b.length - a.length)[0]);
      const bad = [];
      // The game may put another line in the middle at any time: the longest one goes in right before each measuring.
      const measure = async notch => { await P.evaluate(() => { document.getElementById('center').textContent = 'Warm-up – waiting for the host (🛒 free guns)'; }); return layout(notch); };
      // First with the largest text, then as usual.
      const text = v => P.evaluate(x => { const e = document.getElementById('set-textSize'); e.value = x; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      await text('1.3');
      for (const [name, width, height, notch, home] of PHONES) {
        await cdpSize(width, height, notch, home); const found = await measure(notch); if (found.length) bad.push(`${name}, large text: ${found.join(', ')}`);
        await P.screenshot({ path: `${OUT}/phone-large-${width}x${height}.png` });
      }
      await text('1');
      for (const [name, width, height, notch, home] of PHONES) {
        await cdpSize(width, height, notch, home);
        const found = await measure(notch);
        found.push(...await small(height > 340 ? 44 : 38)); if (found.length) bad.push(`${name}: ${found.join(', ')}`);
        await P.screenshot({ path: `${OUT}/phone-${width}x${height}.png` });
      }
      check(!bad.length, 'layout: ' + bad.join(' / '));
      await cdpSize(844, 390, 0, 0);
      // Behind the rifle's scope the screen goes black round the lens: the buttons must lie on top of that, and show on it.
      const fill = () => P.evaluate(() => getComputedStyle(document.querySelector('#touch [data-act="jump"]')).backgroundColor.match(/[\d.]+/g).slice(0, 3).reduce((sum, v) => sum + Number(v), 0));
      const plain = await fill();
      ctx.game.buy(id, 'rifle');
      await tap('#weapons div[data-slot="1"]');
      await until(async () => (await me()).current === 'rifle', 3000, 'the rifle in hand');
      await tap(button('aim'));
      await until(async () => !!(await box('#scope')), 3000, 'the scope');
      const dimmed = await P.evaluate(() => {
        const scope = document.getElementById('scope'); scope.style.pointerEvents = 'auto';      // so that it can be found where it paints
        const under = [...document.querySelectorAll('#touch .btn')].filter(b => b.getClientRects().length).filter(b => {
          const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === scope;
        }).map(b => b.dataset.act);
        scope.style.pointerEvents = '';
        return under;
      });
      await P.screenshot({ path: `${OUT}/phone-scope.png` });
      check(!dimmed.length, 'the scope darkens: ' + dimmed.join(', '));
      check(await fill() > plain + 60, 'buttons behind the scope need a lighter fill');
      const second = await P.evaluate(() => document.querySelector('#touch [data-act="fire2"]').getBoundingClientRect().width);
      check(Math.abs(second - 67) < 1, `left fire button is ${second} wide, expected 67`);
      await tap(button('aim'));
      await until(async () => !(await box('#scope')), 3000, 'scope lowered');
    }, { needs: ['phone-join'] }],
    ['phone-combo', async () => {                                             // a combo pop-up may not hide the crosshair or the buttons
      await P.evaluate(() => window.__shoot.feed([{ type: 'combo', combo: 'stareDown' }, { type: 'combo', combo: 'lastSmoke' }]));
      await until(async () => !!(await box('#combo div')), 2000, 'the pop-up shows on the phone');
      await P.addStyleTag({ content: '#combo div { animation: none !important; }' });   // measure the boxes where they rest
      const bad = await layout(0, ', #combo div, #crosshair, #prompt, #progress, #reloading');
      check(bad.length === 0, 'pop-up layout: ' + bad.join(', '));
      await P.screenshot({ path: `${OUT}/phone-combo.png` });
      await until(async () => (await st(P)).hud.combo === '', 6000, 'the pop-up goes away');
      // A long gun to give away and a subtitle to read: both fit between the rest.
      if ((await st(P)).phase === 'lobby') { await admin('start', {}); await until(async () => (await st(P)).phase === 'freeze', 5000, 'buy time'); await P.evaluate(() => window.__shoot.key('KeyB')); ctx.game.rounds.timeLeft = 0.01; }
      await until(async () => (await st(P)).phase === 'live' && (await st(P)).me.alive, 15000, 'a round on the phone');
      const me = ctx.game.players.get((await st(P)).id); me.weapons.rifle = { mag: 8, reserve: 32 }; me.hp = 100; me.smokeUntil = 0; me.lightUntil = 0; ctx.game.smoke(me.id);
      await until(async () => !!(await box(button('give'))) && !!(await box('#subtitle')), 5000, 'the gift button and the subtitle on the phone');
      const crowded = await layout(0, ', #subtitle, #crosshair, #prompt'); await P.screenshot({ path: `${OUT}/phone-gift.png` });
      check(crowded.length === 0, 'gift and subtitle layout: ' + crowded.join(', '));
      await tap(button('give')); await until(async () => !me.weapons.rifle, 3000, 'the tap gives the rifle away');
    }, { needs: ['phone-join'] }],
    ['phone-vote', async () => {
      // The vote on a phone: every card in sight and big enough for a thumb, on every size of screen.
      if ((await st(P)).phase !== 'lobby') { await admin('stop', {}); await until(async () => (await st(P)).phase === 'lobby', 5000, 'the warm-up'); }
      await P.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await sleep(400);
      check((await admin('host', { rotation: 'vote', voteMode: true, voteTime: 60 })).ok && (await admin('vote', {})).ok, 'a vote');
      await until(() => box('.ballot .card'), 3000, 'the ballot on the phone'); const bad = [];
      for (const [name, width, height, notch, home] of PHONES) {
        await resize(P, { width, height }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: notch, right: notch, bottom: home } }); await sleep(400);
        const wrong = await P.evaluate(() => [...document.querySelectorAll('.ballot .card')].flatMap(c => { const r = c.getBoundingClientRect(); return [r.top < 0 || r.bottom > innerHeight ? 'out of sight' : '', r.height < 44 ? 'low' : '', c.scrollWidth > c.clientWidth + 1 ? 'sticks out' : ''].filter(Boolean).map(w => `${c.querySelector('.name').textContent} ${w}`); }));
        if (wrong.length) bad.push(`${name}: ${wrong.join(', ')}`); await P.screenshot({ path: `${OUT}/phone-vote-${width}x${height}.png` });
      }
      check(!bad.length, 'the ballot on a phone: ' + bad.join(' / '));
      await resize(P, { width: 844, height: 390 }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom: 0 } }); await sleep(400);
      await tap('.ballot .card'); await until(() => ctx.game.vote.questions[0].by.size === 1, 3000, 'a vote by tapping');
      check((await admin('host', { rotation: 'off', voteMode: false, voteTime: 15 })).ok, 'the vote settings back'); ctx.game.vote = null; await sleep(300);
    }, { needs: ['phone-join'] }],
    ['phone-screens', async () => {
      await P.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await sleep(400);     // joining went full screen
      await resize(P, { width: 667, height: 375 }); await sleep(600);
      check((await layout()).length === 0, 'small phone layout: ' + (await layout()).join(', '));
      await P.screenshot({ path: `${OUT}/phone-small.png` });
      await resize(P, { width: 390, height: 844 }); await sleep(600);
      check(!!(await box('#rotate')), 'held upright it asks to be turned');
      await resize(P, { width: 844, height: 390 }); await sleep(600);
      check(!(await box('#rotate')), 'and is quiet again');
      await P.context().close();
      await admin('stop', {});
    }, { needs: ['phone-join'] }],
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
