import WebSocket from 'ws';
import { yawToward } from '../shared/physics.js';
import { WEAPONS } from '../shared/weapons.js';
import { createDecoder } from '../shared/wire.js';
import { mapById } from '../shared/maps.js';
import { navFor } from '../server/navmap.js';

export function createBot(url, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url.replace(/^http/, 'ws'));
    const bot = { id: null, team: null, last: null, phases: [], events: [], buys: [], send: m => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => ws.close(), open: () => ws.readyState === 1, bytes: () => ws._socket?.bytesRead ?? 0, snaps: 0, errors: [], peaceful: false, noDefuse: false };
    const decode = createDecoder();
    let route = [], routeAt = -1, routeTo = null;                // waypoints to the objective: the town has buildings in the way
    let seq = 0, bought = -1, jumpAt = 0, checkAt = 0, lastPos = null, strafeUntil = 0, side = 1;
    ws.on('error', reject);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name })));
    ws.on('message', raw => {
      let m; try { m = decode(JSON.parse(raw.toString())); } catch { return; }
      if (m.t === 'welcome') { bot.id = m.id; bot.team = m.team; resolve(bot); return; }
      if (m.t === 'reject') { reject(new Error('rejected: ' + m.reason)); return; }
      if (m.t === 'buyResult') { bot.buys.push(m); return; }
      if (m.t !== 'snap') return;
      bot.last = m; bot.snaps++; bot.onSnap?.(m);
      if (!bot.phases.length || bot.phases[bot.phases.length - 1] !== m.phase) bot.phases.push(m.phase);
      for (const e of m.ev) bot.events.push(e);
      const me = m.me;
      if (m.phase === 'freeze' && bought !== m.round) {
        bought = m.round;
        if (me.money >= 1800) bot.send({ t: 'buy', item: 'shotgun' }); else if (me.money >= 300) bot.send({ t: 'buy', item: 'dynamite' });
      }
      const input = { t: 'input', seq: ++seq, keys: { f: false, b: false, l: false, r: false, j: false }, yaw: 0, pitch: 0, fire: false, reload: false, slot: 0 };
      const goal = m.phase === 'live' && me.alive ? objective(m, me) : null;
      if (goal) {
        const d = Math.hypot(goal.x - me.x, goal.z - me.z);
        if (d <= goal.within) input.use = true;              // arrived: stand still and hold E
        else {
          if (m.time > routeAt || routeTo !== goal.x + ',' + goal.z) { route = navFor(mapById(m.map)).path([me.x, me.z], [goal.x, goal.z]) ?? []; routeAt = m.time + 1.5; routeTo = goal.x + ',' + goal.z; }
          while (route.length > 1 && Math.hypot(route[0][0] - me.x, route[0][1] - me.z) < 0.6) route.shift();
          const [wx, wz] = route[0] ?? [goal.x, goal.z];
          input.yaw = yawToward(me.x, me.z, wx, wz);
          input.keys.f = true;
          const rails = mapById(m.map).train, zside = v => Math.sign(v - (rails?.z ?? 0));
          if (rails && m.signal?.lamp === 'red' && Math.abs(me.z - rails.z) > rails.halfWidth + 0.5 && (zside(me.z) !== zside(wz) || Math.abs(wz - rails.z) < rails.halfWidth + 0.5)) input.keys.f = false;      // a train is due: wait on this side of the rails
          if (m.time > checkAt) {                            // stuck on cover: hop and sidestep
            if (lastPos && Math.hypot(me.x - lastPos.x, me.z - lastPos.z) < 0.5) { strafeUntil = m.time + 0.8; side = -side; }
            lastPos = { x: me.x, z: me.z }; checkAt = m.time + 0.7;
          }
          if (m.time < strafeUntil) { input.keys[side > 0 ? 'r' : 'l'] = true; input.keys.j = true; }
          if (m.time > jumpAt) { input.keys.j = true; jumpAt = m.time + 1.5; }
        }
      } else if (m.phase === 'live' && me.alive && !bot.peaceful) {
        const foes = m.players.filter(p => p.alive && p.team !== bot.team);
        let best = null, bd = Infinity;
        for (const p of foes) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; best = p; } }
        if (best) {
          input.yaw = yawToward(me.x, me.z, best.x, best.z);
          input.pitch = Math.atan2(best.y + 1.0 - (me.y + 1.6), bd);
          input.keys.f = true; input.fire = bd < 30;
          if (m.time > jumpAt) { input.keys.j = true; jumpAt = m.time + 2; }
          input.slot = me.weapons[me.current] ? 0 : 2;
          if (me.weapons.shotgun && me.current !== 'shotgun') input.slot = 1;
          const st = me.weapons[me.current];
          if (st && st.mag === 0 && st.reserve > 0) input.reload = true;
          if (me.weapons[WEAPONS.revolver.id] && !me.weapons.shotgun && me.current !== 'revolver') input.slot = 2;
        }
      }
      bot.send(input);
    });
    // Where the dynamite objective sends this bot, or null to just hunt enemies.
    function objective(m, me) {
      const b = m.bomb; if (!b) return null;
      if (bot.team === 'outlaws') {
        if (b.mine) return { x: -19, z: -3, within: 1.2 };                   // the Bank, off the rails
        if (b.state === 'dropped') return { x: b.x, z: b.z, within: 0.3 };
      } else if (b.state === 'planted' && !bot.noDefuse) return { x: b.x, z: b.z, within: 1.4 };
      return null;
    }
  });
}
