// Stages appended after "join". Each is [name, async fn]; ctx comes from browser-check.js.
import { lanUrls } from '../server/index.js';
import { windOf } from '../server/blaze.js';
import { WEAPONS } from '../shared/weapons.js';
export function stages(ctx) {
  const { A, B, until, st, sleep, check, OUT, admin } = ctx;
  // A new match with everyone alive; stages that need a running round must not count on the previous one.
  const freshRound = async () => {
    await admin('stop', {}); check((await admin('start', {})).ok, 'start a fresh match');
    await until(async () => (await st(A)).phase === 'freeze', 5000, 'freeze of the new match');   // the old round may still be showing
    await until(async () => (await st(A)).phase === 'live' && (await st(A)).me.alive, 12000, 'live round');
  };
  return [
    ['render', async () => {
      await sleep(1000);
      const a = await st(A);
      check(a.render.remotePlayers === 1, 'A should render 1 remote player, got ' + a.render.remotePlayers);
      await A.screenshot({ path: `${OUT}/lobby-A.png` });
      // Cheap enough for an ordinary laptop: few draw calls, and no per-pixel cost for a crowd of lights. Each painted surface
      // is one baked mesh, drawn twice with shadows, which is why the limit is 110 and not 80.
      check(a.render.drawCalls <= 110, 'draw calls: ' + a.render.drawCalls);
      check(a.render.shadowCalls <= 70, 'draw calls for the shadows: ' + a.render.shadowCalls);
      check(a.render.pointLights <= 1, 'point lights: ' + a.render.pointLights);
    }],
    ['reconnect', async () => {
      const before = await st(A), game = ctx.game;
      await A.evaluate(() => window.__shoot.dropConnection());
      await until(async () => (await st(A)).connected && (await st(A)).id !== before.id, 12000, 'back on the server after a dropped connection');
      const after = await st(A);
      check(after.team === before.team, `the same team after coming back: ${before.team} -> ${after.team}`);
      check(game.players.size === 2, 'no ghost left behind: ' + game.players.size + ' players');
    }],
    ['silent-drop', async () => {
      const before = await st(A), game = ctx.game;
      check(ctx.net.mute(before.id), 'the server should know the player');
      await until(async () => (await st(A)).connected && (await st(A)).id !== before.id, 15000, 'back on the server after the connection went silent');
      const after = await st(A);
      check(after.team === before.team, `the same team after a silent drop: ${before.team} -> ${after.team}`);
      check(game.players.size === 2, 'no ghost left behind after a silent drop: ' + game.players.size + ' players');
    }],
    ['hung-reconnect', async () => {
      // A phone whose Wi-Fi is half asleep: new connections are neither accepted nor refused, they just hang. When the network
      // is back (the browser says `online`), the phone must not sit out a pause or a try that was started in the dead time.
      const before = await st(A), game = ctx.game;
      await A.evaluate(() => {
        const Real = window.WebSocket; window.__RealWS = Real; window.__blackhole = true;
        window.WebSocket = function (...args) { return window.__blackhole ? { readyState: 0, send() {}, close() {} } : new Real(...args); };
      });
      await A.evaluate(() => window.__shoot.dropConnection());
      await A.waitForTimeout(6000);
      check(!(await st(A)).connected, 'must still be offline while every try hangs');
      const t0 = Date.now();
      await A.evaluate(() => { window.__blackhole = false; dispatchEvent(new Event('online')); });
      await until(async () => (await st(A)).connected && (await st(A)).id !== before.id, 8000, 'back on the server after the network returned');
      const took = Date.now() - t0;
      await A.evaluate(() => { window.WebSocket = window.__RealWS; });
      check(took < 2500, `back within 2.5 s of the network returning, took ${took} ms`);
      check((await st(A)).team === before.team, 'the same team after the hang');
      check(game.players.size === 2, 'no ghost left behind after the hang: ' + game.players.size + ' players');
    }],
    ['loading', async () => {
      // A slow line: the button counts up and cannot be pressed too early. The second visit takes the files from the browser.
      const context = await A.context().browser().newContext(), page = await context.newPage(), cdp = await context.newCDPSession(page), seen = new Set();
      await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 5, downloadThroughput: 400 * 1024, uploadThroughput: 400 * 1024 });
      const button = () => page.evaluate(() => { const b = document.getElementById('join-btn'); return b && { text: b.textContent, off: b.disabled }; }).catch(() => null);
      const going = page.goto(`${ctx.url}/?debug=1&quality=low`, { waitUntil: 'commit' }); let b = null;
      await until(async () => { b = await button(); if (b?.off) seen.add(b.text); return b && !b.off; }, 20000, 'the button to be ready');
      await going; check([...seen].some(t => /^Loading… [1-9]\d? %$/.test(t)), 'the button should count: ' + [...seen].join(', ')); check(b.text === 'Ride in', b.text);
      const scripts = () => page.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.js$/.test(r.name)).map(r => ({ name: r.name, sent: r.transferSize > 0 })));
      const first = await scripts(); check(first.filter(r => r.sent).length === 1 && /main\.bundle\.js$/.test(first[0].name), 'the game comes over the network once, as one file: ' + JSON.stringify(first));
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await page.reload(); await until(async () => (await button())?.off === false, 20000, 'ready again');
      const fetched = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /\.(js|css)$/.test(r.name) && r.transferSize > 0).map(r => r.name));
      check(fetched.length === 0, `fetched again: ${fetched.slice(0, 3)}`);
      await context.close();
      // The host stops the server: the page says so.
      const said = await A.evaluate(() => new Promise(resolve => { const bar = document.getElementById('netwarn'), all = [], o = new MutationObserver(() => { all.push(bar.textContent); if (/try 1/.test(bar.textContent)) { o.disconnect(); resolve(all); } }); o.observe(bar, { childList: true, characterData: true, subtree: true }); window.__shoot.dropConnection(); setTimeout(() => resolve(all), 5000); }));
      check(said.includes('Reconnecting… (try 1)'), 'the bar counts the tries: ' + said.join(' | ')); await until(async () => (await st(A)).connected, 8000, 'back');
    }],
    ['old-page', async () => {
      // A page from before an update: it joins, sees that the server has newer files, loads itself again once, and says why.
      const context = await A.context().browser().newContext(), page = await context.newPage(); let loads = 0; page.on('framenavigated', () => loads++);
      await page.addInitScript(() => document.addEventListener('readystatechange', () => {      // before the game's script runs, the first time only
        if (document.readyState === 'interactive' && !sessionStorage.getItem('aged')) { sessionStorage.setItem('aged', '1'); document.querySelector('meta[name=version]').content = 'aaaaaaaaaaaa'; }
      }));
      await page.goto(`${ctx.url}/?debug=1&quality=low`); await page.fill('#name', 'Olga'); await page.click('#join-btn');
      await until(async () => loads === 2 && /updated/.test(await page.textContent('#join-error').catch(() => '')), 8000, 'the old page to load itself again and say why');
      await page.click('#join-btn'); await until(async () => (await st(page)).connected, 5000, 'joined with the new page');
      check(loads === 2, `loaded ${loads} times`);
      // The measured ping is on everybody's scoreboard.
      await A.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true })));
      await until(async () => A.evaluate(() => [...document.querySelectorAll('#scoreboard tr:not(:first-child)')].some(tr => /^\d+$/.test(tr.children[3].textContent))), 6000, 'a ping on the scoreboard');
      await A.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab', key: 'Tab', bubbles: true })));
      await context.close(); await until(() => ctx.game.players.size === 2, 5000, 'Olga gone');
    }],
    ['host-move', async () => {
      const a = await st(A), b = await st(B), button = () => A.evaluate(() => document.getElementById('team-switch').textContent);
      const name = t => t === 'outlaws' ? 'Outlaws' : 'Lawmen';
      ctx.game.moveToTeam(a.id, b.team);
      await until(async () => (await st(A)).team === b.team && (await button()).includes(name(a.team)), 5000, 'the button to offer the old team after a host move');
      check((await button()).includes(name(a.team)), 'after a host move the button must offer the old team, got: ' + await button());
      ctx.game.moveToTeam(a.id, a.team);
      await until(async () => (await st(A)).team === a.team, 5000, 'the move back');
    }],
    ['buy', async () => {
      check((await admin('start', {})).ok, 'start match');
      await until(async () => (await st(A)).phase === 'freeze' && (await st(A)).buyMenuOpen, 3000, 'buy menu opens on freeze');
      const before = await st(A); check(before.hud.money === '$800', 'money before buy: ' + before.hud.money);
      await A.evaluate(() => { window.__shoot.key('Digit3'); window.__shoot.key('Digit1'); });     // throwables shelf, dynamite
      await until(async () => (await st(A)).hud.money === '$500', 1500, 'money $500 after buying dynamite');
      await A.screenshot({ path: `${OUT}/freeze-A.png` });
    }],
    ['move', async () => {
      await until(async () => (await st(A)).phase === 'live' && (await st(B)).phase === 'live', 8000, 'live phase');
      const start = (await st(A)).me;
      await A.evaluate(() => window.__shoot.input({ keys: { f: true } }));
      const far = async () => { const me = (await st(A)).me; return Math.hypot(me.x - start.x, me.z - start.z) >= 3; };
      await until(far, 6000, 'A walking 3 m');
      await A.evaluate(() => window.__shoot.input(null));
      await until(async () => { const me = (await st(A)).me; return Math.hypot(me.vx, me.vz) < 0.1; }, 3000, 'A to stand still');
      const a = await st(A);
      const moved = Math.hypot(a.me.x - start.x, a.me.z - start.z);
      check(moved >= 3, 'A should have moved >= 3 m, moved ' + moved.toFixed(2));
      check(Math.abs(a.predicted.x - a.me.x) < 0.3 && Math.abs(a.predicted.z - a.me.z) < 0.3, `prediction drifted: predicted (${a.predicted.x.toFixed(2)},${a.predicted.z.toFixed(2)}) server (${a.me.x.toFixed(2)},${a.me.z.toFixed(2)})`);
    }, { needs: ['buy'] }],
    ['live-drop', async () => {
      // A dropped connection in the middle of a round: the same cowboy is still standing there, and the others are told.
      const before = await st(A), game = ctx.game, hero = game.players.get(before.id); hero.hp = 70;
      await B.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', bubbles: true, cancelable: true })));
      let told = false;
      await A.evaluate(() => { window.__RealWS = window.WebSocket; window.WebSocket = function () { return { readyState: 0, send() {}, close() {} }; }; window.__shoot.dropConnection(); });
      await until(async () => (told = await B.evaluate(() => /Alice \(reconnecting/.test(document.getElementById('scoreboard').textContent))), 4000, 'the scoreboard to say who is reconnecting');
      await A.evaluate(() => { window.WebSocket = window.__RealWS; dispatchEvent(new Event('online')); });
      await until(async () => { const s = await st(A); return s.connected && s.me; }, 8000, 'A back in the round');
      await B.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab', key: 'Tab', bubbles: true })));
      const after = await st(A);
      check(told && after.id === before.id && after.me.alive && after.me.hp === 70, `the same living cowboy: id ${before.id} -> ${after.id}, alive ${after.me.alive}, hp ${after.me.hp}`);
      check(Math.hypot(after.predicted.x - before.me.x, after.predicted.z - before.me.z) < 0.5, 'where he stood');
      check(game.players.size === 2, 'no ghost left behind: ' + game.players.size + ' players');
    }, { needs: ['move'] }],
    ['change-sides', async () => {
      // Two against none is not even: between rounds the button offers the other side, and money and guns come along.
      const game = ctx.game, a = game.players.get((await st(A)).id), bots = [game.addBot(a.team).player, game.addBot(a.team).player], shown = () => A.evaluate(() => !document.getElementById('team-switch').hidden);
      for (const q of bots) { q.bot = false; q.brain = null; }              // people who do nothing
      check(!await shown(), 'no button in a running round');
      await admin('stop', {}); game.cfg.freezeTime = 20; for (const q of [a, ...bots]) game.moveToTeam(q.id, a.team);
      check((await admin('start', {})).ok, 'start'); await until(async () => (await st(A)).phase === 'freeze' && await shown(), 5000, 'the button in buy time');
      const from = a.team; await A.screenshot({ path: `${OUT}/change-sides-A.png` });
      check(await A.evaluate(() => { const b = document.getElementById('team-switch'), r = b.getBoundingClientRect(); return !document.getElementById('buymenu').hidden && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }), 'with the shop open, a click on the button must reach it'); await A.evaluate(() => window.__shoot.key('KeyM'));
      await until(async () => (await st(A)).team !== from && a.team !== from && !await shown(), 4000, 'on the other side, and the button gone');
      for (const q of bots) game.removePlayer(q.id);
      game.cfg.freezeTime = 3; await admin('stop', {}); game.moveToTeam(a.id, from); check((await admin('start', {})).ok, 'a match for the next stages');
      await until(async () => (await st(A)).phase === 'live' && (await st(B)).phase === 'live', 12000, 'live again');
    }, { needs: ['live-drop'] }],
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
      await until(async () => parseInt((await st(A)).hud.ammo, 10) <= 5, 3000, 'the ammo to drop after firing');
      const ammo = (await st(A)).hud.ammo, mag = parseInt(ammo, 10);
      check(Number.isInteger(mag) && mag <= 5 && ammo.includes('/'), `ammo should drop to <= 5 after firing (before ${ammo0}, after ${ammo})`);
      check(sawEffect, 'no effect (tracer/flash) was rendered while firing');
    }, { needs: ['move'] }],
    ['keys', async () => {
      // Holding Tab (scoreboard) auto-repeats keydown; every repeat must be swallowed or focus escapes the page.
      const prevented = await A.evaluate(() => [false, true, true].map(repeat => {
        const e = new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab', repeat, cancelable: true, bubbles: true });
        window.dispatchEvent(e); return e.defaultPrevented;
      }));
      check(prevented.every(Boolean), 'Tab keydown (incl. auto-repeat) must be preventDefault-ed, got ' + JSON.stringify(prevented));
      await sleep(250);
      const money = await A.evaluate(() => [...document.querySelectorAll('#scoreboard > div')].map(sec => [...sec.querySelectorAll('tr:not(:first-child) td:last-child')].map(td => td.textContent[0])));
      check(money.flat().length > 0 && money.filter(col => col.includes('$')).length === 1 && money.every(col => col.every(c => c === col[0])), 'the scoreboard shows the money of one\'s own team only, got ' + JSON.stringify(money));
      await A.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab', key: 'Tab', bubbles: true })));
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
      // First how it happened, seen from Bob: Alice still stands there. Then the ordinary view of whoever is watched.
      await until(async () => /How Bob got you/.test((await st(A)).hud.spectating ?? ''), 2000, 'the kill cam'); await sleep(300);
      check((await st(A)).render.remotePlayers === 1, 'the kill cam shows the one who fell'); await A.screenshot({ path: `${OUT}/killcam-A.png` });
      await until(async () => /Spectating Bob/.test((await st(A)).hud.spectating ?? ''), 6000, 'A to spectate Bob');
      const d = await st(A);
      check(/Spectating Bob/.test(d.hud.spectating ?? ''), 'A should spectate Bob, got: ' + d.hud.spectating);
      check(d.render.remotePlayers === 0, 'the watched player must not be drawn in front of the camera, visible models: ' + d.render.remotePlayers);
      await A.screenshot({ path: `${OUT}/dead-A.png` });
    }, { needs: ['move'] }],
    ['objective', async () => {
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id };
      const put = (id, x, z) => Object.assign(game.players.get(id), { x, y: 0, z, vx: 0, vy: 0, vz: 0, onGround: true });
      const carol = game.addPlayer('Carol').player;                    // joins the outlaws, as A's teammate
      await until(async () => (await st(A)).phase === 'live' && (await st(A)).me.alive, 15000, 'next round live');
      if (!carol.alive) game.spawn(carol);              // she joined after that round had begun, on a slow machine
      game.bomb.state = 'carried'; game.bomb.carrier = ids.a;
      put(ids.a, -19, -3); put(ids.b, 25, 20); put(carol.id, -19, -6);          // in the ring of the Bank, off the rails
      await until(async () => (await st(A)).render.nameTags === 1, 3000, 'A to see its teammate');
      let a = await st(A), b = await st(B);
      check(a.render.nameTags === 1, `A should see one teammate name tag, got ${a.render.nameTags} (Carol ${carol.team}, alive ${carol.alive}, ${game.phase})`);
      check(b.render.nameTags === 0, 'B must not see enemy name tags, got ' + b.render.nameTags);
      check(/OUTLAWS/.test(a.hud.badge) && /LAWMEN/.test(b.hud.badge), 'team badges: ' + a.hud.badge + ' / ' + b.hud.badge);
      check(/first to 2/.test(a.hud.round), 'round label: ' + a.hud.round);
      check(/carry the dynamite/.test(a.hud.objective), 'carrier objective: ' + a.hud.objective);
      check(/Hold E to plant/.test(a.hud.prompt), 'plant prompt: ' + a.hud.prompt);
      check(a.music.track === null, 'music must be silent in the fight, got ' + a.music.track);
      await A.evaluate(() => window.__shoot.input({ use: true, yaw: 0, pitch: -0.5 }));
      await sleep(1500); await A.screenshot({ path: `${OUT}/planting-A.png` });
      await until(async () => (await st(A)).bomb.state === 'planted', 5000, 'planted');
      await A.evaluate(() => window.__shoot.input(null));
      await until(async () => (await st(A)).render.bombVisible && (await st(B)).render.bombVisible, 3000, 'both to see the planted bundle');
      a = await st(A); b = await st(B);
      check(a.render.bombVisible && b.render.bombVisible, 'both see the planted bundle');
      check(/🧨/.test(b.hud.timer), 'fuse timer: ' + b.hud.timer);
      put(ids.a, -20, 3); put(ids.b, -19, -2.4);
      await B.evaluate(() => window.__shoot.input({ use: true, yaw: 0, pitch: -0.6 }));
      await sleep(2500); await B.screenshot({ path: `${OUT}/defusing-B.png` });
      await until(async () => (await st(B)).bomb.state === 'defused', 7000, 'defused');
      await B.evaluate(() => window.__shoot.input(null));
    }, { needs: ['dead-view'] }],
    ['match-end', async () => {
      await until(async () => (await st(A)).endScreenOpen && (await st(B)).endScreenOpen, 8000, 'end screen');
      await until(() => A.evaluate(() => /Gunslinger:|Demolition expert:/.test(document.getElementById('endscreen').textContent)), 3000, 'the awards on the result screen');
      check(/Gunslinger:|Demolition expert:/.test(await A.evaluate(() => document.getElementById('endscreen').textContent)), 'awards on the result screen');
      const a = await st(A), b = await st(B);
      check(a.music.track === 'failure' && b.music.track === 'cowboys', `result music: A ${a.music.track}, B ${b.music.track}`);
      await A.screenshot({ path: `${OUT}/end-A.png` });
      await until(async () => (await st(A)).phase === 'lobby', 15000, 'back in lobby');
      await until(async () => (await st(A)).music.track === 'cowboys', 3000, 'the lobby music');
      check((await st(A)).music.track === 'cowboys', 'lobby music');
      // The settings lie on top of the result screen, so Esc must close them first.
      check((await st(A)).endScreenOpen, 'result screen stays open in the lobby');
      await A.evaluate(() => window.__shoot.key('KeyO')); await sleep(350);
      await A.evaluate(() => window.__shoot.key('Escape'));
      const open = await st(A);
      check(!open.settingsOpen && open.endScreenOpen, `Esc closes the settings first (settings ${open.settingsOpen}, result ${open.endScreenOpen})`);
      await A.evaluate(() => window.__shoot.key('Escape'));
      check(!(await st(A)).endScreenOpen, 'a second Esc closes the result screen');
    }, { needs: ['objective'] }],
    ['settings', async () => {
      await A.evaluate(() => window.__shoot.key('KeyO'));
      await sleep(300);
      check((await st(A)).settingsOpen, 'O opens the settings');
      await A.screenshot({ path: `${OUT}/settings-A.png` });
      await A.evaluate(() => window.__shoot.key('KeyO'));
      check(!(await st(A)).settingsOpen, 'O closes the settings');
      // With real keys, after touching a slider.
      await A.evaluate(() => window.__shoot.key('KeyO'));
      await A.click('#set-sfx'); await A.keyboard.press('o'); await sleep(200);
      check(!(await st(A)).settingsOpen, 'O must still close the settings after using a slider');
      await A.evaluate(() => window.__shoot.key('KeyO'));
      await A.click('#set-music'); await sleep(350); await A.keyboard.press('Escape'); await sleep(200);
      check(!(await st(A)).settingsOpen, 'Esc closes the settings');
      // The graphics choice changes what is drawn.
      await A.evaluate(() => window.__shoot.key('KeyO'));
      await A.selectOption('#set-quality', 'low'); const low = await st(A);
      check(low.quality === 'low' && !low.render.shadows && low.render.pixelRatio < 1, `low graphics: ${low.quality}, ${low.render.pixelRatio}`);
      await A.screenshot({ path: `${OUT}/settings-low-A.png` });
      await A.selectOption('#set-quality', 'high'); const high = await st(A);
      check(high.quality === 'high' && high.render.shadows && high.render.pixelRatio === 1, `high graphics: ${high.quality}, ${high.render.pixelRatio}`);
      // The field of view is a setting, and the calm view keeps the camera still when something blows up nearby.
      await A.evaluate(() => { const r = document.getElementById('set-fov'); r.value = 95; r.dispatchEvent(new Event('input', { bubbles: true })); });
      await sleep(600);
      const wide = (await st(A)).render.fov;
      check(Math.abs(wide - 95) < 1.5, `the field of view slider should widen the view to about 95, got ${wide}`);
      await A.evaluate(() => { const r = document.getElementById('set-fov'); r.value = 75; r.dispatchEvent(new Event('input', { bubbles: true })); });
      // Glow and film colours draw through a second buffer; switching it on and off must keep drawing.
      await A.evaluate(() => { const c = document.getElementById('set-post'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
      await sleep(400); await A.screenshot({ path: `${OUT}/settings-film-A.png` });
      const framesBefore = (await st(A)).render.drawCalls;
      check(framesBefore > 0, 'the scene is still drawn with the film pass on, got ' + framesBefore + ' draw calls');
      await A.evaluate(() => { const c = document.getElementById('set-post'); c.checked = false; c.dispatchEvent(new Event('change', { bubbles: true })); });
      await sleep(200);
      check(await A.evaluate(() => !!document.getElementById('set-calm') && document.querySelector('[data-act]') === null || document.querySelector('[data-act]').getAttribute('aria-label') !== ''), 'the calm option exists and touch buttons are named');
      await A.evaluate(() => window.__shoot.key('KeyO'));
    }],
    ['readable', async () => {
      // For eyes and ears that need help: colours for the colour-blind, larger text that stays on the screen, arcs for sounds.
      const game = ctx.game, a = (await st(A)).id, b = (await st(B)).id; await freshRound();
      Object.assign(game.players.get(a), { x: -20, y: 0, z: 0, vx: 0, vz: 0 }); Object.assign(game.players.get(b), { x: -15, y: 0, z: 0, vx: 0, vz: 0 });
      const set = (id, value) => A.evaluate(([i, v]) => { const e = document.getElementById(i); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, value]);
      await A.evaluate(() => window.__shoot.input({ yaw: -1.5708, pitch: -0.08 })); await set('set-arcs', true); await set('set-colors', 'safe'); await set('set-textSize', '1.4');
      const shoot = z => A.evaluate(([id, at]) => window.__shoot.feed([{ type: 'shot', id, weapon: 'revolver', from: [-20, 1.6, at], ends: [[-20, 1.6, at + 1]] }]), [b, z]);
      await shoot(12); await shoot(-12);
      await until(() => A.evaluate(() => document.querySelectorAll('#heard .shot').length === 2), 1000, 'an arc for each of two shots'); await A.screenshot({ path: `${OUT}/readable-A.png` });
      const off = await A.evaluate(() => [...document.querySelectorAll('#hud > *')].filter(e => e.getClientRects().length && e.textContent.trim()).filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.id));
      check(!off.length, 'larger text hangs off the screen: ' + off.join(', '));
      await until(async () => A.evaluate(() => !document.querySelector('#heard path')), 3000, 'the arcs fade');
      await A.evaluate(() => window.__shoot.key('KeyO')); await sleep(300); await A.screenshot({ path: `${OUT}/readable-settings-A.png` });
      const box = await A.evaluate(() => { const r = document.getElementById('settings').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); check(box, 'the settings fit the screen with the largest text');
      await set('set-arcs', false); await set('set-colors', 'usual'); await set('set-textSize', '1'); await A.evaluate(() => window.__shoot.key('KeyO')); await A.evaluate(() => window.__shoot.input(null));
    }],
    ['modes', async () => {
      // Team Deathmatch and Gun Game from the host page to the end screen.
      const game = ctx.game, a = (await st(A)).id, b = (await st(B)).id, text = (page, id) => page.evaluate(i => document.getElementById(i).textContent, id);
      const before = { killsToWin: game.cfg.killsToWin, matchTime: game.cfg.matchTime, matchEndTime: game.cfg.matchEndTime }; game.cfg.matchEndTime = 8;
      const strike = weapon => { const p = game.players.get(b); p.safeUntil = 0; game.applyDamage(game.players.get(a), p, 999, false, weapon); };
      await admin('stop', {}); const H = await A.context().newPage(); await H.goto(`${ctx.url}/admin`);
      await H.selectOption('#mode', 'deathmatch'); await until(async () => (await admin('state')).config.mode === 'deathmatch', 3000, 'the mode chosen on the host page');
      await until(() => H.evaluate(() => !document.getElementById('killsToWin').closest('label').hidden && document.getElementById('roundsToWin').closest('label').hidden), 3000, 'only the numbers this mode uses');
      check((await admin('config', { killsToWin: 2 })).ok, 'kills to win'); await H.screenshot({ path: `${OUT}/modes-admin.png` });
      await freshRound(); check(/Team Deathmatch . first to 2 kills/.test(await text(A, 'round')), 'the line under the score: ' + await text(A, 'round'));
      strike('revolver'); await until(async () => !(await st(B)).me.alive, 2000, 'B down'); await until(async () => (await st(B)).me.alive, 5000, 'B back on their feet');
      await B.evaluate(() => window.__shoot.key('KeyB')); await until(() => B.evaluate(() => !document.getElementById('buymenu').hidden), 2000, 'the shop after standing up'); await B.screenshot({ path: `${OUT}/modes-shop-B.png` });
      await A.screenshot({ path: `${OUT}/modes-deathmatch-A.png` });
      strike('revolver'); await until(async () => (await st(A)).endScreenOpen, 4000, 'the end screen'); check(/2 kills, 0 deaths.*Best streak: 2/.test(await text(A, 'endscreen')), 'my own summary: ' + await text(A, 'endscreen')); await A.screenshot({ path: `${OUT}/modes-end-A.png` });
      await admin('stop', {}); check((await admin('config', { mode: 'gungame' })).ok, 'Gun Game');
      await freshRound(); check((await st(A)).me.current === 'rifle' && /gun 1 of 11: Rifle/.test(await text(A, 'round')), 'the first gun: ' + await text(A, 'round'));
      await A.evaluate(() => window.__shoot.key('KeyB')); check(await A.evaluate(() => document.getElementById('buymenu').hidden), 'nothing is sold');
      strike('rifle'); await until(async () => (await st(A)).me.current === 'evans', 3000, 'the next gun'); await A.screenshot({ path: `${OUT}/modes-gungame-A.png` });
      game.players.get(a).step = 10; await until(async () => (await st(A)).me.current === 'knife' && (await st(B)).me.alive, 6000, 'the knife');
      strike('knife'); await until(async () => (await st(B)).endScreenOpen, 4000, 'the end of the Gun Game'); check(/finished the Gun Game/.test(await text(B, 'endscreen')), 'who finished it');
      await H.close(); await admin('stop', {}); check((await admin('config', { mode: 'dynamite' })).ok, 'and back to rounds'); Object.assign(game.cfg, before);
      for (const page of [A, B]) await page.evaluate(() => window.__shoot.key('Enter'));
    }],
    ['pinata', async () => {
      // The Almighty Piñata: Alice breaks it with real strokes, is MEGA, jumps high, and takes Bob with her.
      const { hangPinata } = await import('../server/pinata.js'), game = ctx.game;
      await admin('stop', {}); check((await admin('config', { mode: 'deathmatch', pinata: true })).ok, 'Team Deathmatch'); await freshRound();
      const a = game.players.get((await st(A)).id), b = game.players.get((await st(B)).id), put = (p, x, z) => Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0 });
      const view = o => page => page.evaluate(i => window.__shoot.input(i), o), clear = () => Promise.all([A, B].map(page => page.evaluate(() => window.__shoot.input(null))));
      put(a, 2, 19.5); put(b, 2, 13.6); a.safeUntil = b.safeUntil = game.time + 60; hangPinata(game, { x: 2, z: 17, hits: 3 });
      await until(async () => (await st(A)).render.pinata && (await st(B)).render.pinata, 3000, 'both see it hang'); check(/Piñata/.test((await st(B)).hud.center), 'it is announced: ' + (await st(B)).hud.center);
      await view({ yaw: 0, pitch: 0.05 })(A); await view({ yaw: Math.PI, pitch: 0.05 })(B); await sleep(500); check(/knife/i.test((await st(A)).hud.prompt), 'what to do: ' + (await st(A)).hud.prompt); await A.screenshot({ path: `${OUT}/pinata-up.png` });
      put(a, 2, 18.2); await view({ yaw: 0, pitch: 0, slot: 3 })(A); await until(async () => (await st(A)).me.current === 'knife', 2000, 'the knife');
      await view({ yaw: 0, pitch: 0, fire: true })(A); await until(async () => (await st(A)).me.armor === 200, 5000, 'MEGA after three strokes'); await sleep(150); await A.screenshot({ path: `${OUT}/pinata-pop.png` });
      await view({ yaw: 0, pitch: 0 })(A); await sleep(400); check(!(await st(A)).render.pinata, 'it is gone'); check(/MEGA.*blow up in \d+ s/.test((await st(A)).hud.objective), 'the countdown: ' + (await st(A)).hud.objective); check((await st(B)).render.megas === 1, 'Bob sees who wears it');
      await sleep(1200); await B.screenshot({ path: `${OUT}/pinata-mega-B.png` }); await A.screenshot({ path: `${OUT}/pinata-mega-A.png` });
      check((await st(B)).render.pointLights <= 1, 'no light of its own');
      await A.evaluate(() => window.__shoot.input({ yaw: 0, pitch: 0, keys: { j: true } })); let high = 0, real = 0; for (let i = 0; i < 40; i++) { const s = await st(A); high = Math.max(high, s.predicted.y); real = Math.max(real, s.me.y); await sleep(50); } await clear();
      check(high > 3, `light feet: ${high} m high`); check(Math.abs(high - real) < 0.3, `the browser foresees the jump: ${high} m, on the server ${real} m`);       // (the tops: at any one moment the server's word is a little late)
      put(a, 2, 18.2); put(b, 2, 15.5); b.safeUntil = 0; a.safeUntil = 0; game.pinata.holder.until = game.time + 0.4;
      await until(async () => !(await st(A)).me.alive && !(await st(B)).me.alive, 3000, 'both down'); await sleep(120); await A.screenshot({ path: `${OUT}/pinata-boom.png` });
      const feed = (await st(B)).killFeed.join(' | '); check(/went off like a piñata/.test(feed) && /Alice \[Piñata/.test(feed), 'the feed: ' + feed); check(game.rounds.score[a.team] === 1 && game.rounds.score[b.team] === 0, 'one point for Bob, none lost');
      for (const page of [A, B]) await page.evaluate(() => window.__shoot.input(null));
      await admin('stop', {}); check((await admin('config', { mode: 'dynamite' })).ok, 'and back to rounds');
    }],
    ['hidden-tab', async () => {
      // Shots and explosions keep arriving while the tab is in the background and nothing is drawn.
      await sleep(1000);
      const added = await A.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); const before = window.__shoot.state().render.effects; window.__shoot.feed(Array.from({ length: 100 }, () => ({ type: 'explode', pos: [0, 1, 0] }))); const n = window.__shoot.state().render.effects - before; delete document.hidden; return n; });
      check(added <= 0, 'no effects may pile up in a hidden tab, got ' + added);      // the train may still be smoking from before
      const flood = await A.evaluate(() => { window.__shoot.feed(Array.from({ length: 400 }, () => ({ type: 'explode', pos: [0, 1, 0] }))); return window.__shoot.state().render.effects; });
      check(flood <= 200, 'effects must be capped, got ' + flood);
    }],
    ['explosion', async () => {
      const game = ctx.game, id = (await st(A)).id;
      await freshRound();
      const p = game.players.get(id);
      Object.assign(p, { x: -16, y: 0, z: 1, vx: 0, vz: 0 });
      Object.assign(game.bomb, { state: 'planted', carrier: null, x: 0, y: 0, z: -3, explodeAt: game.time + 1.2 });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.82, pitch: 0.12 }));
      await until(async () => (await st(A)).bomb.state === 'exploded', 4000, 'explosion');
      await sleep(250); await A.screenshot({ path: `${OUT}/explosion-A.png` });
      check((await st(A)).render.effects > 12, 'big explosion effects (fireballs, smoke and one instanced mesh of debris)');
      await A.evaluate(() => window.__shoot.input(null));
    }],
    ['western', async () => {
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id };
      await freshRound();
      const a = game.players.get(ids.a);
      a.whiskey = 1; a.hp = 40; await A.evaluate(() => window.__shoot.input({ drink: true }));      // held: a short tap can fall between two slow frames
      await until(async () => (await st(A)).me.drinking, 3000, 'drinking');
      await A.evaluate(() => window.__shoot.input(null));
      await A.screenshot({ path: `${OUT}/whiskey-A.png` });
      await until(async () => (await st(A)).me.hp === 90, 3000, 'healed by whiskey');
      game.players.get(ids.b).wanted = true;
      await until(async () => (await st(A)).render.stars === 1, 3000, 'the wanted player carries a star');
      await A.evaluate(id => window.__shoot.feed([{ type: 'wanted', id, amount: 600 }]), ids.b);
      check(/WANTED.*Bob/.test((await st(A)).hud.poster), 'poster: ' + (await st(A)).hud.poster);
      game.blownKegs.add(0); await until(async () => (await st(A)).render.blownKegs === 1, 3000, 'keg shown as blown');
      check((await st(A)).render.blownKegs === 1, 'keg shown as blown');
      Object.assign(a, { x: -16, y: 0, z: -1, vx: 0, vz: 0 });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.57, pitch: -0.08 })); await sleep(500);
      await A.screenshot({ path: `${OUT}/western-A.png` });
      await A.evaluate(() => window.__shoot.input(null));
      game.players.get(ids.b).wanted = false; game.blownKegs.clear();
    }],
    ['vibe', async () => {
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id };
      await freshRound();
      check((await st(A)).render.hour === 'morning', 'time of day in round 1: ' + (await st(A)).render.hour);
      const bob = game.players.get(ids.b), alice = game.players.get(ids.a);
      Object.assign(alice, { x: -16, y: 0, z: 0.5, vx: 0, vz: 0 }); Object.assign(bob, { x: -12, y: 0, z: 0.5, vx: 0, vz: 0 });
      await A.evaluate(() => window.__shoot.input({ yaw: 0.6, pitch: 0, fire: true })); await until(async () => (await st(A)).render.decals > 0, 3000, 'bullet holes on the wall');
      await A.evaluate(() => window.__shoot.input({ yaw: 0.6, pitch: 0 })); await sleep(300);
      await A.screenshot({ path: `${OUT}/holes-A.png` });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.5708, pitch: -0.1 })); await sleep(600);
      await A.screenshot({ path: `${OUT}/cowboy-A.png` });
      game.applyDamage(alice, bob, 999, true, 'revolver');
      await until(async () => (await st(A)).render.corpses >= 1, 2000, 'a body falls');
      await sleep(700); await A.screenshot({ path: `${OUT}/fallen-A.png` });
      await A.evaluate(() => window.__shoot.input(null));
    }],
    ['calls', async () => {
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id };
      const mate = [...game.players.values()].find(p => p.name === 'Carol') ?? game.addPlayer('Carol').player;      // the objective stage adds her; alone, calls does
      await freshRound();
      check(game.players.get(ids.a).team === mate.team, 'Carol is on the same team as Alice');
      Object.assign(game.players.get(ids.a), { x: -16, y: 0, z: 0.5, vx: 0, vz: 0 }); Object.assign(mate, { x: -12, y: 0, z: 0.5, vx: 0, vz: 0, yaw: 1.5708 });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.5708, pitch: -0.12 })); await sleep(600);
      game.events.push({ type: 'smoke', only: mate.team, id: mate.id });
      await until(async () => /Carol: /.test((await st(A)).hud.chat), 2000, 'what a teammate says on screen');
      check((await st(A)).render.bubbles === 1, 'speech bubble over the teammate');
      check((await st(B)).hud.chat === '' && (await st(B)).render.bubbles === 0, 'the enemy gets neither');
      await sleep(300); await A.screenshot({ path: `${OUT}/calls-A.png` });
      await A.evaluate(() => window.__shoot.key('KeyH'));
      check((await st(A)).guideOpen, 'H opens the guide');
      await sleep(300); await A.screenshot({ path: `${OUT}/guide-A.png` });
      await A.evaluate(() => window.__shoot.key('Escape'));
      check(!(await st(A)).guideOpen, 'Esc closes the guide');
      await A.evaluate(() => window.__shoot.input(null));
    }],
    ['big-screen', async () => {
      const screen = await (await A.context().browser().newContext({ viewport: { width: 1280, height: 720 } })).newPage();
      const problems = []; screen.on('pageerror', e => problems.push(e.message)); screen.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
      const look = () => screen.evaluate(() => window.__screen?.());
      await freshRound();
      await screen.goto(`${ctx.url}/screen?debug=1`);
      await until(async () => (await look())?.roster >= 2, 20000, 'screen has the roster');
      await until(async () => (await look()).render.remotePlayers >= 2, 20000, 'screen draws the players');
      check((await look()).render.nameTags >= 2, 'the big screen names everyone');
      { const wind = Math.round(windOf(ctx.game) * 100) / 100; await until(async () => (await look()).render.wind === wind, 3000, `the big screen's smoke drifts with the round's wind (${wind})`); }
      const [a, b] = await Promise.all([st(A), st(B)]);
      check((await look()).shot === 'orbit', 'it circles while nothing happens: ' + (await look()).shot);
      check(await screen.evaluate(() => !document.getElementById('sc-sound').hidden), 'it asks for one click to turn the sound on'); await screen.screenshot({ path: `${OUT}/screen-orbit.png` });
      await screen.mouse.click(640, 400); await until(async () => (await look()).sound === 'running', 3000, 'sound after a click');
      check(await screen.evaluate(() => document.getElementById('sc-sound').hidden), 'and the hint is gone');
      ctx.game.applyDamage(ctx.game.players.get(a.id), ctx.game.players.get(b.id), 999, true, 'revolver');
      await until(async () => (await look()).feed >= 1, 3000, 'kill on the big screen');
      await until(async () => (await look()).shot === 'kill', 2000, 'the camera cuts to the kill'); await sleep(200); await screen.screenshot({ path: `${OUT}/screen-kill.png` });
      await until(async () => /Hand of the round.*Alice/.test((await look()).mvp), 3000, 'the hand of the round on the big screen');
      await sleep(500); await screen.screenshot({ path: `${OUT}/screen-live.png` });
      await admin('stop', {});
      await until(async () => (await look()).join, 3000, 'join address in the lobby');
      check(await screen.evaluate(() => !!document.getElementById('sc-qr')) === lanUrls(Number(new URL(ctx.url).port)).length > 0, 'a QR code whenever there is an address to join');
      check(/Hall of fame/.test((await look()).board), 'hall of fame after a finished match: ' + (await look()).board);
      await sleep(400); await screen.screenshot({ path: `${OUT}/screen-lobby.png` });
      check((await admin('config', { map: 'creek' })).ok, 'the Creek'); await sleep(2500); await screen.screenshot({ path: `${OUT}/screen-creek.png` });
      check((await admin('config', { map: 'gulch' })).ok, 'back to the Gulch');
      check(problems.length === 0, 'screen errors: ' + problems.join(' | '));
      await screen.context().close();
    }, { needs: ['match-end'] }],
    ['admin-page', async () => {
      await admin('stop', {});                            // it starts from the warm-up, whichever stage came before
      const H = await A.context().newPage(); await H.goto(`${ctx.url}/admin`);
      await until(async () => (await H.locator('#join-qr canvas').count()) === 1, 5000, 'a QR code to join on the admin page');
      check(/to join: http:\/\/\S+:\d+$/.test(await H.textContent('#join-qr figcaption')), 'the address behind the code is written under it');
      // The evening by itself: what is set here is what the server uses, and the page shows it back.
      await H.fill('#autoStart', '9'); await H.press('#autoStart', 'Enter'); await H.selectOption('#rotation', 'order'); await H.click('[data-map=gulch2]'); await H.fill('[data-rounds=creek]', '4'); await H.press('[data-rounds=creek]', 'Enter');
      const host = async () => (await admin('state')).host;
      await until(async () => { const h = await host(); return h.autoStart === 9 && h.rotation === 'order' && h.rounds.creek === 4 && h.playlist.join() === 'gulch,mine,creek,mission'; }, 4000, 'the settings to arrive');
      await until(async () => /3\. Nugget Creek/.test(await H.textContent('#playlist')), 3000, 'the list in its order'); await H.screenshot({ path: `${OUT}/admin.png`, fullPage: true });
      check((await admin('host', { autoStart: 0, rotation: 'off', rounds: {} })).ok, 'and off again');
      // One button for the evening, and the same from inside the game for the host who plays along on this machine.
      await H.click('#night'); await until(async () => (await host()).night && /switch it off/.test(await H.textContent('#night')) && /when 2 people/.test(await H.textContent('#night-text')), 4000, 'game night on'); await H.screenshot({ path: `${OUT}/admin-night.png`, fullPage: true });
      await H.click('#night'); await until(async () => !(await host()).night, 4000, 'and off'); ctx.game.vote = null;
      await until(async () => /P: start the match/.test((await st(A)).hud.center), 12000, 'the host to be told about the key'); const press = key => A.evaluate(k => window.__shoot.key(k), key), menu = () => A.evaluate(() => document.querySelector('#hostmenu').innerText);
      await press('KeyP'); check((await st(A)).hostMenuOpen && /1 +Start the match/.test(await menu()), 'the host menu'); await sleep(200); await A.screenshot({ path: `${OUT}/host-menu-A.png` });
      await press('Digit1'); await until(() => ctx.game.phase !== 'lobby', 3000, 'the match to start from inside the game'); check(!(await st(A)).hostMenuOpen, 'a command closes the menu');
      await press('KeyP'); await until(async () => /1 +Pause/.test(await menu()), 2000, 'other commands in a match'); await press('Digit1'); await until(() => ctx.game.paused, 2000, 'the pause'); await press('KeyP'); await until(async () => /1 +Go on/.test(await menu()), 2000, 'the way back'); await press('Digit1'); await until(() => !ctx.game.paused, 2000, 'on it goes');
      await press('KeyP'); await press('Digit2'); check(/Really\?/.test(await menu()) && ctx.game.phase !== 'lobby', 'ending a match wants a second press'); await press('Digit2'); await until(() => ctx.game.phase === 'lobby', 2000, 'the end of the match');
      while (ctx.game.removeBot()) { /* those the game night had brought */ }
      await H.close();
    }],
    ['map-viewer', async () => {
      // Maps from above: every map draws, a click shows what is in sight, and deaths of this match are counted in their square.
      const game = ctx.game, V = await A.context().newPage(), wrong = []; V.on('pageerror', e => wrong.push(e.message));
      const fallen = (x, z, bot) => ({ team: 'outlaws', x, y: 0, z, bot }); for (let i = 0; i < 5; i++) game.onDeath('mission', fallen(0.5, 0.5, i > 2), fallen(9, 9), i ? 'rifle' : 'knife');
      await V.goto(`${ctx.url}/maps#mission`); await until(async () => /^5 deaths/.test(await V.textContent('#ramp')), 5000, 'the deaths on the map');
      await V.selectOption('#who', 'bots'); check(/^2 deaths/.test(await V.textContent('#ramp')), 'only the bots'); await V.selectOption('#who', 'all');
      const r = await V.locator('#plan').boundingBox(), at = (x, z) => [r.x + (x + 28) / 56 * r.width, r.y + (z + 30) / 60 * r.height], size = await V.evaluate(() => document.querySelector('#map').options.length);
      await V.mouse.click(...at(-13, 2.5)); await V.mouse.move(...at(0.8, 0.8)); const said = await V.textContent('#hover');
      check(/ m from the point/.test(said) && /5 deaths here: rifle 4, knife 1/.test(said), `what the pointer says: ${said}`);
      await V.screenshot({ path: `${OUT}/maps.png`, fullPage: true });
      for (let i = 0; i < size; i++) { await V.selectOption('#map', { index: i }); await sleep(150); }
      check(!wrong.length, wrong.join(' / ')); await V.close();
    }],
    ['map-vote', async () => {
      // The players choose what comes next, the game and the map, on the end screen: by number key or by a click. The big screen shows it too.
      const game = ctx.game, screen = await (await A.context().browser().newContext({ viewport: { width: 1280, height: 720 } })).newPage();
      const wrong = []; screen.on('pageerror', e => wrong.push(e.message)); await screen.goto(`${ctx.url}/screen?debug=1`);
      check((await admin('host', { rotation: 'vote', voteMode: true, playlist: ['gulch', 'gulch2', 'mine', 'creek'] })).ok, 'the players vote');
      await freshRound(); Object.assign(game.rounds.score, { outlaws: 1, lawmen: 1 });
      game.applyDamage(game.players.get((await st(A)).id), game.players.get((await st(B)).id), 999, false, 'revolver');
      await until(async () => (await st(A)).endScreenOpen && !!game.vote, 8000, 'the end screen with an election');
      const cards = page => page.evaluate(() => [...document.querySelectorAll('.ballot .card')].map(b => ({ name: b.querySelector('.name').textContent, n: b.querySelector('.n').textContent, mine: b.classList.contains('mine'), won: b.classList.contains('won') })));
      const by = q => game.vote.questions.find(x => x.id === q).by;
      await until(async () => (await cards(A)).length === 6, 3000, 'three games and three maps to choose from');
      check((await A.evaluate(() => [...document.querySelectorAll('.ballot .card')].every(c => c.scrollWidth <= c.clientWidth + 1))), 'nothing sticks out of a card');
      const choice = game.vote.questions[1].options[1];
      await A.evaluate(() => window.__shoot.key('Digit4')); await until(() => by('map').size === 1, 2000, 'a vote by key');
      await A.evaluate(() => window.__shoot.key('Digit5')); await B.evaluate(() => document.querySelectorAll('.ballot .card')[4].click());
      await until(async () => { const c = await cards(A); return c[4]?.mine && !c[3].mine && c[4].n === '2'; }, 3000, 'both votes on the second map');
      await A.evaluate(() => window.__shoot.key('Digit2')); await until(async () => (await cards(screen)).some(c => /Team Deathmatch/.test(c.name) && c.n === '1'), 5000, 'the count on the big screen');
      await sleep(400); await A.screenshot({ path: `${OUT}/vote-A.png` }); await screen.screenshot({ path: `${OUT}/vote-screen.png` });
      await B.evaluate(() => document.querySelectorAll('.ballot .card')[1].click()); const allIn = Date.now();
      await until(async () => (await cards(A)).filter(c => c.won).length === 2, 6000, 'what won, soon after everybody has voted'); check(Date.now() - allIn < 5500, 'nobody waits for the clock');
      await sleep(400); await A.screenshot({ path: `${OUT}/vote-won-A.png` }); await screen.screenshot({ path: `${OUT}/vote-won-screen.png` });
      await until(async () => (await st(A)).phase === 'lobby', 20000, 'the lobby');
      await until(async () => (await st(A)).render.map === choice, 5000, `the elected map ${choice}`); check(game.cfg.mode === 'deathmatch', 'the elected game');
      check((await st(A)).endScreenOpen, 'the result can still be read in the lobby'); await until(() => A.evaluate(() => document.querySelector('.ballot').hidden), 1500, 'the closed ballot to go away');
      await A.evaluate(() => window.__shoot.key('Escape')); await B.evaluate(() => window.__shoot.key('Escape'));
      // The host asks in the warm-up: the ballot comes up by itself and goes away again.
      check((await admin('vote', {})).ok, 'a vote in the warm-up'); await until(async () => (await st(A)).endScreenOpen && (await cards(A)).length === 6, 3000, 'the ballot in the warm-up');
      await sleep(300); await A.screenshot({ path: `${OUT}/vote-lobby-A.png` }); await screen.screenshot({ path: `${OUT}/vote-lobby-screen.png` });
      for (const [p, k] of [[A, 'Digit1'], [A, 'Digit4'], [B, 'Digit1'], [B, 'Digit4']]) await p.evaluate(key => window.__shoot.key(key), k);
      await until(async () => !game.vote && !(await st(A)).endScreenOpen, 9000, 'the ballot to be over'); check(game.cfg.mode === 'dynamite' && game.map.id === choice, 'back to the dynamite, on the same map');
      check((await admin('host', { rotation: 'off', voteMode: false })).ok && (await admin('config', { map: 'gulch' })).ok, 'back to the Gulch'); check(!wrong.length, `the big screen: ${wrong.join(' / ')}`); await screen.context().close();
    }],
    ['crouch', async () => {
      // F goes down on the haunches: a lower eye, a smaller figure for the others, and a bullet at head height goes over it.
      await freshRound(); const game = ctx.game, a = (await st(A)).id, b = (await st(B)).id, pa = () => game.players.get(a), pb = () => game.players.get(b);
      Object.assign(pa(), { x: -20, y: 0, z: 0 }); Object.assign(pb(), { x: -15, y: 0, z: 0 });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.5708, pitch: -0.08 })); await B.evaluate(() => window.__shoot.input({ yaw: 1.5708, pitch: 0 })); await sleep(500);
      const tall = (await st(A)).eye; await B.screenshot({ path: `${OUT}/crouch-before-B.png` });
      await A.evaluate(() => window.__shoot.key('KeyF')); await until(() => pa().low, 2000, 'the server knows'); await sleep(500);
      const low = (await st(A)).eye; check(Math.abs(tall - low - 0.55) < 0.03, `the eye goes down by 0.55 m: ${tall} to ${low}`);
      await B.screenshot({ path: `${OUT}/crouch-B.png` }); await A.screenshot({ path: `${OUT}/crouch-A.png` });
      await A.bringToFront(); await A.keyboard.down('Space'); await sleep(120); await A.keyboard.up('Space'); await until(() => !pa().low, 2000, 'a jump stands up');
      await A.evaluate(() => window.__shoot.input(null)); await B.evaluate(() => window.__shoot.input(null));
    }],
    ['hosting', async () => {
      const game = ctx.game, id = (await st(A)).id, me = () => game.players.get(id);
      const shown = sel => A.evaluate(x => !document.querySelector(x).hidden, sel);
      check((await admin('stop', {})).ok, 'stop'); check((await admin('start', {})).ok, 'start');
      await until(async () => (await st(A)).phase === 'live', 10000, 'live');
      check((await admin('pause', { on: true })).ok, 'pause');
      await until(() => shown('#paused'), 3000, 'PAUSED banner');
      await admin('pause', { on: false });
      await until(async () => !await shown('#paused'), 3000, 'banner gone');
      game.applyDamage(null, me(), 999, false, 'keg');
      await until(async () => (await st(A)).me.alive === false, 2000, 'dead');
      await until(async () => /F to fly/.test((await st(A)).hud.spectating), 3000, 'offer to fly');
      await A.evaluate(() => window.__shoot.key('KeyF'));
      await A.evaluate(() => window.__shoot.input({ keys: { j: true }, yaw: -1.57, pitch: -0.5 })); await sleep(900);
      await until(async () => /Free camera/.test((await st(A)).hud.spectating), 3000, 'free camera');
      await A.screenshot({ path: `${OUT}/freecam-A.png` });
      await A.evaluate(() => window.__shoot.input(null));
      await admin('stop', {});
      await until(async () => /Warm-up/.test((await st(A)).hud.center), 3000, 'warm-up text');
      await A.evaluate(() => window.__shoot.key('KeyB')); await sleep(200);
      check((await st(A)).buyMenuOpen, 'free shop in the warm-up');
      await A.evaluate(() => { window.__shoot.key('Digit1'); window.__shoot.key('Digit3'); });     // long guns, the rifle
      await until(async () => !!(await st(A)).me.weapons.rifle, 2000, 'free rifle');
      await A.screenshot({ path: `${OUT}/warmup-A.png` });
      await A.evaluate(() => window.__shoot.key('KeyB'));
    }],
    ['arsenal', async () => {
      // The store, every newer weapon in the hand, the throw helper, smoke, fire and the trap.
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id }, me = () => game.players.get(ids.a), bob = () => game.players.get(ids.b);
      const put = (p, x, z, yaw) => Object.assign(p, { x, y: 0, z, vx: 0, vy: 0, vz: 0, onGround: true, yaw });
      const send = o => A.evaluate(x => window.__shoot.input(x), o), key = code => A.evaluate(c => window.__shoot.key(c), code);
      const look = (pitch, more = {}) => send({ yaw: -1.5708, pitch, ...more });
      const give = (p, id) => {
        const w = WEAPONS[id];
        for (const o of Object.keys(p.weapons)) if (WEAPONS[o].slot === w.slot) delete p.weapons[o];
        p.weapons[id] = w.kind === 'hitscan' ? { mag: w.mag, reserve: w.reserve } : { count: 1 };
        p.current = id; p.nextFireAt = 0; p.reloadUntil = 0;
      };
      const hazards = async () => (await st(A)).render.hazards;
      const shot = async name => { await sleep(500); await A.screenshot({ path: `${OUT}/${name}.png` }); };
      await admin('stop', {}); await sleep(500);
      game.train.next = game.time + 600; game.train.warned = false;                                          // the warm-up has a train too: it must not run over the thrower standing on the rails
      put(me(), -20, 0, -1.5708); put(bob(), -15, -1.2, 1.5708); await look(0);

      await key('KeyB'); check((await st(A)).buyMenuOpen, 'the store opens'); await shot('shop');
      await key('Digit1'); await shot('shop-shelf'); await key('KeyB');

      for (const id of ['walker', 'sawedoff', 'colts', 'bow', 'carbine', 'evans', 'buffalo', 'smokepot', 'firebottle', 'beartrap']) {
        give(me(), id); give(bob(), id);
        await until(async () => (await st(A)).render.holding === id, 3000, `${id} in hand`);
        await shot(`gun-${id}`);
      }
      give(me(), 'buffalo'); await sleep(300); await look(0, { aim: true });
      await until(async () => (await st(A)).render.fov < 30, 4000, 'the big scope'); await shot('scope-buffalo'); await look(0);

      put(bob(), -30, 8, 0);
      give(me(), 'dynamite'); await look(0.2);
      await until(async () => (await hazards()).dots > 5 && (await hazards()).ring === WEAPONS.dynamite.radius, 3000, 'the throw helper'); await shot('aim-dynamite');
      give(me(), 'beartrap'); await look(-0.5);
      await until(async () => (await hazards()).dots === 0 && (await hazards()).ring === WEAPONS.beartrap.radius, 3000, 'the trap spot'); await shot('aim-trap');
      await look(-0.5, { fire: true }); await sleep(200); await look(-0.5);
      await until(async () => (await hazards()).traps === 1, 3000, 'a trap on the ground'); await shot('trap');

      give(me(), 'smokepot'); await look(0.1); await sleep(300); await look(0.1, { fire: true }); await sleep(200); await look(0);
      await until(async () => (await hazards()).smoke > 20, 8000, 'smoke'); await sleep(900);
      const cloud = game.clouds[0]; cloud.until = game.time + 120; put(bob(), cloud.x + 1.5, cloud.z, 1.5708); await shot('smoke');     // Bob stands in it and must not be seen
      put(me(), cloud.x, cloud.z, -1.5708); put(bob(), -30, 8, 0);
      await until(async () => Number(await A.evaluate(() => document.getElementById('smokescreen').style.opacity)) > 0.5, 5000, 'blind in the smoke'); await shot('smoke-inside');

      game.clouds.length = 0; put(me(), -20, 0, -1.5708);
      give(me(), 'firebottle'); await look(0.1); await sleep(400); await look(0.1, { fire: true }); await sleep(200); await look(-0.05);
      await until(async () => (await hazards()).flames > 10, 8000, 'fire'); await sleep(500); await shot('fire');
      await send(null); game.clouds.length = 0; game.traps.length = 0;
      give(me(), 'revolver');
    }],
    ['frontier', async () => {
      // Warm-up: lasso, duel, Gatling, train, a loose gun and the second map, each driven through the real keys.
      const game = ctx.game, ids = { a: (await st(A)).id, b: (await st(B)).id }, me = () => game.players.get(ids.a), bob = () => game.players.get(ids.b);
      const put = (p, x, z, y = 0) => Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, onGround: true });
      const send = o => A.evaluate(x => window.__shoot.input(x), o);
      const toward = (from, to) => ({ yaw: Math.atan2(-(to.x - from.x), -(to.z - from.z)), pitch: -0.05 });
      await admin('stop', {}); await until(async () => (await st(A)).phase === 'lobby' && (await st(A)).me.alive, 5000, 'the warm-up');
      check(me().team !== bob().team, 'Alice and Bob are on different teams');

      game.train.next = game.time + 600; game.train.warned = false;                            // no pass while the first things are tried
      put(me(), -25.5, -15); put(bob(), -17, -15); await send({ yaw: -1.5708, pitch: -0.05 }); await sleep(500);          // the west lane, clear for 10 m
      await A.evaluate(() => window.__shoot.key('KeyB')); await A.evaluate(() => { window.__shoot.key('Digit4'); window.__shoot.key('Digit2'); }); await A.evaluate(() => window.__shoot.key('KeyB'));
      await until(async () => (await st(A)).me.lasso === 1, 3000, 'a lasso from the shop');
      await A.evaluate(() => window.__shoot.key('KeyX'));
      await until(async () => bob().x < -20, 4000, 'Bob dragged by the lasso');

      put(me(), -5, -2.5); put(bob(), 5, -2.5); await send(toward(me(), bob())); await sleep(600);          // the marks in the Crossing
      await A.evaluate(() => window.__shoot.key('KeyG')); await sleep(400);
      game.challenge(ids.b);
      await until(async () => /Stand ready/.test((await st(A)).hud.center), 3000, 'the duel is set up');
      await until(async () => game.duel?.drawn, 9000, 'DRAW');
      await send({ ...toward(me(), bob()), fire: true });
      await until(async () => !game.duel, 6000, 'the duel is decided');
      await send(null); await sleep(300);

      put(me(), -11, -16.5, 5); await send({ yaw: 3.1416, pitch: -0.25 });                                   // on the roof of the block, by the Gatling
      await until(async () => /man the Gatling/.test((await st(A)).hud.prompt), 3000, 'Gatling prompt');
      await send({ yaw: 3.1416, pitch: -0.25, use: true });
      await until(async () => !!(await st(A)).me.gatling, 3000, 'Gatling manned');
      await send({ yaw: 3.1416, pitch: -0.25, fire: true });
      await until(async () => (await st(A)).me.gatling?.rounds < 36, 4000, 'Gatling firing');
      await until(async () => (await st(A)).render.holding === null, 3000, 'no hand weapon in view behind the Gatling');
      await A.screenshot({ path: `${OUT}/gatling-A.png` });
      await send({ yaw: 3.1416, pitch: -0.25 }); await sleep(200);
      await send({ yaw: 3.1416, pitch: -0.25, use: true });
      await until(async () => !(await st(A)).me.gatling, 3000, 'Gatling left');

      put(me(), 3, -3); await send({ yaw: 1.9, pitch: 0 });                                                   // beside the rails in the Crossing, looking west along them
      game.train.next = game.time + 3.2; game.train.dir = 1; game.train.warned = false; game.train.x = null;
      await until(async () => /Get off the rails/.test((await st(A)).hud.center), 5000, 'whistle and warning next to the rails');
      await until(async () => (await st(A)).render.train && game.train.x > -10, 12000, 'the train in the Crossing');
      await A.screenshot({ path: `${OUT}/train-A.png` });
      await until(async () => game.train.x === null, 15000, 'the 44 m train has left town');                // its tail is still on the rails at the loose gun below

      put(me(), -16, 0); game.drops.set(999, { id: 999, weapon: 'shotgun', state: { mag: 2, reserve: 8 }, x: -16, y: 0, z: 0, until: game.time + 20 });
      delete me().weapons.rifle; me().current = 'revolver';
      await until(async () => !!(await st(A)).me.weapons.shotgun, 3000, 'picked up the loose shotgun');

      check((await admin('config', { map: 'mine' })).ok, 'switch to the mine');
      await until(async () => (await st(A)).render.map === 'mine' && (await st(B)).render.map === 'mine', 8000, 'both see the mine');
      put(me(), -33, -4); await send({ yaw: -1.5708, pitch: 0 }); await sleep(900);
      check((await st(A)).render.drawCalls <= 110, 'draw calls in the mine: ' + (await st(A)).render.drawCalls);
      await A.screenshot({ path: `${OUT}/mine-A.png` });
      check((await admin('config', { map: 'gulch' })).ok, 'back to town');
      await until(async () => (await st(A)).render.map === 'gulch', 8000, 'town again');
      await send(null);
    }],
    ['between-rounds', async () => {
      // Undo in the shop, handing a gun over, hidden traps, the wind on the map, impacts, a flinch, subtitles and the hand of the round.
      const game = ctx.game, a = (await st(A)).id, b = (await st(B)).id, pa = () => game.players.get(a), pb = () => game.players.get(b);
      const key = code => A.evaluate(c => window.__shoot.key(c), code);
      await admin('stop', {}); check((await admin('start', {})).ok, 'start');
      await until(async () => (await st(A)).phase === 'freeze' && (await st(A)).buyMenuOpen, 5000, 'buy time');
      game.rounds.timeLeft += 30; pa().money = 5000;
      await until(async () => (await st(A)).hud.money === '$5000', 2000, 'the money');
      await A.evaluate(() => document.querySelector('.buy-rifle').click());
      await until(async () => A.evaluate(() => /undo/.test(document.querySelector('.buy-rifle')?.textContent)), 2000, 'the rifle offers undo');
      await A.evaluate(() => document.querySelector('.buy-rifle').click()); await sleep(150);
      check(pa().weapons.rifle, 'a double tap does not put it back'); await sleep(600); await A.screenshot({ path: `${OUT}/shop-undo.png` });
      await A.evaluate(() => document.querySelector('.buy-rifle').click());
      await until(async () => (await st(A)).hud.money === '$5000' && !pa().weapons.rifle, 2000, 'the rifle is back in the shop, the money too');
      await sleep(100); await A.evaluate(() => document.querySelector('.buy-rifle').click());
      await until(async () => !!(await st(A)).me.weapons.rifle, 2000, 'bought again, and the page knows it'); await key('KeyB');
      await key('KeyG'); await until(async () => (await st(A)).render.drops === 1 && !pa().weapons.rifle, 3000, 'the rifle on the ground');
      await key('KeyG'); check(/no long gun/.test((await st(A)).hud.center), 'nothing left to give: ' + (await st(A)).hud.center);
      game.rounds.timeLeft = 0.01; await until(async () => (await st(A)).phase === 'live', 4000, 'live');
      // An enemy trap: nothing to see from afar, there when you are close.
      Object.assign(pa(), { x: -20, y: 0, z: 0, yaw: -1.5708 }); Object.assign(pb(), { x: -13, y: 0, z: -1, yaw: 1.5708, hp: 100 });
      await A.evaluate(() => window.__shoot.input({ yaw: -1.5708, pitch: -0.12 }));
      const traps = async () => (await st(A)).render.hazards.traps;
      const trap = { id: 999, owner: b, team: pb().team, x: -12, y: 0, z: 3, until: Infinity }; game.traps.push(trap); await sleep(400);
      check(await traps() === 0, 'an enemy trap 8 m away is hidden: ' + await traps());
      Object.assign(trap, { x: -17, z: 1.5 }); await until(async () => await traps() === 1, 2000, 'and seen from close by'); game.traps.length = 0;
      // What a bullet throws up, and what it does to the one it hits.
      await A.evaluate(id => window.__shoot.feed([{ type: 'hit', attacker: null, target: id, damage: 55, headshot: false, from: [-20, 1.6, 0] },
        { type: 'shot', id, weapon: 'revolver', from: [-13, 1.6, -1], ends: [[-16, 0, 1], [-15, 0, 0.4]] }]), b);
      await sleep(70); await A.screenshot({ path: `${OUT}/flinch-A.png` });
      pa().smokeUntil = 0; pa().lightUntil = 0; game.smoke(a);
      await until(async () => /Time for a smoke first/.test((await st(A)).hud.subtitle), 4000, 'the English subtitle of the line'); await A.screenshot({ path: `${OUT}/subtitle-A.png` });
      await until(async () => { const t = (await st(A)).hud.subtitle; return t && !/Time for a smoke/.test(t); }, 9000, 'and of the saying after it');
      game.applyDamage(pa(), pb(), 999, true, 'revolver');
      await until(async () => (await st(A)).killFeed.some(l => l.startsWith('★ Alice')), 3000, 'the hand of the round in the feed'); await A.evaluate(() => window.__shoot.input(null));
    }],
    ['combos', async () => {
      await freshRound();
      const a = await st(A), b = await st(B), p = ctx.game.players.get(a.id);
      Object.assign(p, { lightUntil: 0, smokeUntil: 0, habitN: 0 }); ctx.game.smoke(a.id);
      await until(async () => (await st(A)).hud.habit.includes('Lighting'), 2000, 'lighting up shows');
      await until(async () => /🚬 \d+s/.test((await st(A)).hud.habit), 3000, 'the cigarette burns');
      await until(async () => (await st(A)).render.viewCigarette === 'lit', 2000, 'your own cigarette at the bottom of the view');
      await until(async () => (await st(A)).render.viewCigarette === 'flare', 5000, 'its ember flares once the Dead Calm shot is ready');
      await A.screenshot({ path: `${OUT}/cigarette-view-A.png` });
      await until(async () => (await st(B)).render.cigarettes === 1, 2000, 'the other player sees the cigarette in his mouth');
      { // ten smokers at once stay light: about three puffs each in the air (Review Focus 5)
        const bots = Array.from({ length: 8 }, () => ctx.game.addBot().player);
        const pb = ctx.game.players.get(b.id); ctx.game.setPaused(true);          // nobody shoots while we count
        bots.forEach((q, i) => Object.assign(q, { alive: true, hp: 100, x: pb.x + 1 + (i % 4), y: pb.y, z: pb.z + 1 + Math.floor(i / 4) }));
        for (const q of [...bots, pb]) Object.assign(q, { smokeUntil: ctx.game.time + 6 });
        const pa = ctx.game.players.get(a.id);                                    // look at them, a few metres off
        Object.assign(pa, { x: pb.x + 2.5, z: pb.z - 2.2 });
        await A.evaluate(yaw => window.__shoot.input({ yaw, pitch: 0.05 }), Math.atan2(-(pb.x + 2 - pa.x), -(pb.z + 1.5 - pa.z)));
        await sleep(2500);
        const r = (await st(A)).render; await A.screenshot({ path: `${OUT}/smokers-A.png` });
        console.log(`  ten smokers: ${r.cigarettes} cigarettes seen, ${r.effects} effects`);
        check(r.cigarettes >= 8, `cigarettes seen with ten smokers: ${r.cigarettes}`); check(r.effects <= 45, `puffs and effects with ten smokers: ${r.effects}`);
        for (const q of bots) ctx.game.removeBot(q.id);
        ctx.game.setPaused(false);
        ctx.game.players.get(b.id).smokeUntil = 0;
        pb.burnUntil = ctx.game.time + 60; pb.hp = 1e6;      // somebody on fire can be seen from outside
        await until(async () => (await st(A)).render.hazards.burning === 1, 3000, 'A to see Bob burning'); await sleep(200); await A.screenshot({ path: `${OUT}/burning-A.png` });
        Object.assign(pb, { burnUntil: 0, hp: 100 });
      }
      await A.evaluate(() => window.__shoot.feed([{ type: 'combo', combo: 'gotALight' }]));
      await until(async () => (await st(A)).hud.combo.includes('company'), 3000, 'combo pop-up');
      check(!(await st(B)).hud.combo.includes('company'), 'B must not see the pop-up of A');
      await sleep(400);
      await A.screenshot({ path: `${OUT}/combo-A.png` });
      await A.evaluate(id => window.__shoot.feed([{ type: 'flash', seconds: 2 }, { type: 'reveal', id, seconds: 3 }, { type: 'flame', id }, { type: 'hiss', pos: [0, 0, 0] }, { type: 'cough', id }]), b.id);
      await until(async () => (await st(A)).render.reveals === 1, 2000, 'reveal marker');
      check((await st(A)).render.effects > 0, 'no flame or hiss was drawn');
      await sleep(150);
      await A.screenshot({ path: `${OUT}/combo-effects-A.png` });
      await until(async () => (await st(A)).render.reveals === 0, 5000, 'the marker goes away');
      await until(async () => (await st(A)).hud.combo === '', 6000, 'the pop-up goes away');
      Object.assign(p, { smokeUntil: 0 });
      await until(async () => (await st(B)).render.cigarettes === 0, 2000, 'the cigarette is gone once it is out');
      await A.evaluate(() => window.__shoot.input(null));
    }],
  ];
}
