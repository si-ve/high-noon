import { createDecoder } from '../../shared/wire.js';
// WebSocket client. connect(name) resolves after the server's welcome; rejects on reject/close/error.
function token() {       // lets the server recognise this browser after a dropped connection
  try {
    let t = localStorage.getItem('highnoon-token');
    if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('highnoon-token', t); }
    return t;
  } catch { return undefined; }
}

const JOIN_WAIT_MS = 8000;

// `signal`: the caller may stop the try (a phone that just woke up wants a fresh one). `timeoutMs`: how long to wait for the
// welcome; a try to a server on the same Wi-Fi that takes longer than a few seconds is not going to work.
export function connect(name, look, { touch = false, signal = undefined, timeoutMs = JOIN_WAIT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    const handlers = new Map(), decode = createDecoder();
    let welcomed = false, closed = false;
    const fireClose = code => { if (closed) return; closed = true; for (const fn of handlers.get('close') ?? []) fn({ t: 'close', code }); };
    const conn = {
      id: null, team: null, name: null, version: null, roundsToWin: 8, lastMessageAt: performance.now(),
      send: obj => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
      on: (type, fn) => { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); },
      close: () => ws.close(),
      // Give up on a connection that went silent: the browser may never notice it died, so tell our own listeners now.
      drop: () => { ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} fireClose(4001); },
    };
    // On a bad network the answer may never come: stop waiting, so a reconnect can try again.
    let giveUpAfter = null;
    const abandon = err => { if (welcomed) return; clearTimeout(giveUpAfter); signal?.removeEventListener('abort', onAbort); ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch {} reject(err); };
    const onAbort = () => abandon(Object.assign(new Error('Stopped.'), { reason: 'aborted' }));
    giveUpAfter = setTimeout(() => abandon(new Error('The server did not answer.')), timeoutMs);
    if (signal?.aborted) onAbort(); else signal?.addEventListener('abort', onAbort, { once: true });
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, token: token(), look, ...(touch && { touch }) }));
    ws.onmessage = ev => {
      conn.lastMessageAt = performance.now();
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (!welcomed) {
        if (m.t === 'welcome') { welcomed = true; clearTimeout(giveUpAfter); signal?.removeEventListener('abort', onAbort); Object.assign(conn, { id: m.id, team: m.team, name: m.name, version: m.version, host: m.host ?? null, roundsToWin: m.roundsToWin }); resolve(conn); }
        else if (m.t === 'reject') reject(Object.assign(new Error(m.reason === 'server-full' ? 'The server is full (16 players).' : m.reason === 'kicked' ? 'The host sent you away from this match.' : 'Could not join: ' + m.reason), { reason: m.reason }));
        return;
      }
      const full = decode(m);                                     // snapshots arrive in the short wire format
      for (const fn of handlers.get(m.t) ?? []) fn(full);
    };
    ws.onerror = () => { if (!welcomed) reject(new Error('Could not reach the server.')); };
    ws.onclose = ev => { if (!welcomed) reject(new Error('Connection closed.')); else fireClose(ev.code); };
  });
}
