import { createDecoder } from '../../shared/wire.js';
// WebSocket client. connect(name) resolves after the server's welcome; rejects on reject/close/error.
function token() {       // lets the server recognise this browser after a dropped connection
  try {
    let t = localStorage.getItem('highnoon-token');
    if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('highnoon-token', t); }
    return t;
  } catch { return undefined; }
}

export function connect(name, look, { touch = false } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    const handlers = new Map(), decode = createDecoder();
    let welcomed = false;
    const conn = {
      id: null, team: null, name: null, roundsToWin: 8,
      send: obj => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
      on: (type, fn) => { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); },
      close: () => ws.close(),
    };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, token: token(), look, ...(touch && { touch }) }));
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (!welcomed) {
        if (m.t === 'welcome') { welcomed = true; Object.assign(conn, { id: m.id, team: m.team, name: m.name, roundsToWin: m.roundsToWin }); resolve(conn); }
        else if (m.t === 'reject') reject(Object.assign(new Error(m.reason === 'server-full' ? 'The server is full (16 players).' : m.reason === 'kicked' ? 'The host sent you away from this match.' : 'Could not join: ' + m.reason), { reason: m.reason }));
        return;
      }
      const full = decode(m);                                     // snapshots arrive in the short wire format
      for (const fn of handlers.get(m.t) ?? []) fn(full);
    };
    ws.onerror = () => { if (!welcomed) reject(new Error('Could not reach the server.')); };
    ws.onclose = ev => { if (!welcomed) reject(new Error('Connection closed.')); else for (const fn of handlers.get('close') ?? []) fn({ t: 'close', code: ev.code }); };
  });
}
