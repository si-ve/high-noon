import WebSocket from 'ws';
import { yawToward } from '../shared/physics.js';
import { WEAPONS } from '../shared/weapons.js';

export function createBot(url, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url.replace(/^http/, 'ws'));
    const bot = { id: null, team: null, last: null, phases: [], events: [], buys: [], send: m => ws.readyState === 1 && ws.send(JSON.stringify(m)), close: () => ws.close(), snaps: 0, errors: [] };
    let seq = 0, bought = -1, jumpAt = 0;
    ws.on('error', reject);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name })));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw.toString()); } catch { return; }
      if (m.t === 'welcome') { bot.id = m.id; bot.team = m.team; resolve(bot); return; }
      if (m.t === 'reject') { reject(new Error('rejected: ' + m.reason)); return; }
      if (m.t === 'buyResult') { bot.buys.push(m); return; }
      if (m.t !== 'snap') return;
      bot.last = m; bot.snaps++;
      if (!bot.phases.length || bot.phases[bot.phases.length - 1] !== m.phase) bot.phases.push(m.phase);
      for (const e of m.ev) bot.events.push(e);
      const me = m.me;
      if (m.phase === 'freeze' && bought !== m.round) {
        bought = m.round;
        if (me.money >= 1800) bot.send({ t: 'buy', item: 'shotgun' }); else if (me.money >= 300) bot.send({ t: 'buy', item: 'dynamite' });
      }
      const input = { t: 'input', seq: ++seq, keys: { f: false, b: false, l: false, r: false, j: false }, yaw: 0, pitch: 0, fire: false, reload: false, slot: 0 };
      if (m.phase === 'live' && me.alive) {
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
  });
}
