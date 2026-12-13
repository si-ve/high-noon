import { WebSocketServer } from 'ws';
import { parseClientMessage } from '../shared/protocol.js';
import { isLoopback } from './http.js';

const JOIN_TIMEOUT_MS = 10000;
const MAX_BUFFERED = 256 * 1024;

export function attachNet(httpServer, game, { heartbeatMs = 5000 } = {}) {
  const wss = new WebSocketServer({ server: httpServer, maxPayload: 64 * 1024 });
  wss.on('error', () => {});                // ws repeats the http server's errors; the caller of listen() reports them
  const sessions = new Map();               // ws -> { id: number|null, timer }
  const byId = new Map();                   // player id -> ws
  const sendJson = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  // Drop connections that stop answering (laptop asleep, Wi-Fi gone), so no ghost players stay in the game.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { ws.terminate(); continue; }
      ws.isAlive = false; try { ws.ping(); } catch {}
    }
  }, heartbeatMs);

  wss.on('connection', (ws, req) => {
    ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
    const s = { id: null, watching: false, timer: setTimeout(() => { if (s.id === null && !s.watching) ws.close(); }, JOIN_TIMEOUT_MS) };
    sessions.set(ws, s);
    ws.on('message', data => {
      ws.isAlive = true;
      try {
        const m = parseClientMessage(data);
        if (!m) return;
        if (s.watching) return;                       // the big screen only listens
        if (s.id === null) {
          if (m.t === 'watch' && isLoopback(req.socket.remoteAddress)) {
            s.watching = true; clearTimeout(s.timer); sendJson(ws, { t: 'roster', players: game.rosterList() }); return;
          }
          if (m.t !== 'join') return;
          const r = game.addPlayer(m.name, m.token, m.look);
          if (!r.ok) { sendJson(ws, { t: 'reject', reason: r.reason }); ws.close(); return; }
          s.id = r.player.id; byId.set(s.id, ws); clearTimeout(s.timer);
          sendJson(ws, { t: 'welcome', id: s.id, team: r.player.team, name: r.player.name, roundsToWin: game.cfg.roundsToWin });
          return;
        }
        if (m.t === 'input') game.queueInput(s.id, m);
        else if (m.t === 'buy') sendJson(ws, { t: 'buyResult', item: m.item, ...game.buy(s.id, m.item) });
        else if (m.t === 'ping') game.ping(s.id);
        else if (m.t === 'shout') game.shout(s.id, m.n);
        else if (m.t === 'team') {
          const r = game.switchTeam(s.id, m.team);
          sendJson(ws, { t: 'teamResult', team: game.players.get(s.id)?.team, ...r });
        }
      } catch (err) { console.error('net message error', err); }
    });
    ws.on('close', () => {
      clearTimeout(s.timer); sessions.delete(ws);
      if (s.id !== null) { byId.delete(s.id); game.removePlayer(s.id); }
    });
    ws.on('error', () => {});
  });

  return {
    broadcastTick() {
      try {
        const ev = game.drainEvents();
        if (game.rosterDirty) {
          const roster = { t: 'roster', players: game.roster() };
          for (const [ws, s] of sessions) if (s.id !== null || s.watching) sendJson(ws, roster);
        }
        for (const [ws, s] of sessions) {
          if ((s.id === null && !s.watching) || ws.bufferedAmount > MAX_BUFFERED) continue;
          const snap = s.watching ? game.spectatorSnapshot() : game.snapshotFor(s.id);
          // Team calls (`only`) go to that team alone.
          if (snap) { snap.ev = ev.filter(e => !e.only || e.only === snap.me?.team); sendJson(ws, snap); }
        }
      } catch (err) { console.error('broadcast error', err); }
    },
    kick(id) {
      const ws = byId.get(id);
      if (!ws) return game.removeBot(id);
      game.removePlayer(id); ws.close(4000, 'kicked'); return true;
    },
    close() { clearInterval(heartbeat); for (const ws of wss.clients) ws.terminate(); wss.close(); },
  };
}
