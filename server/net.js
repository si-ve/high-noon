import { WebSocketServer } from 'ws';
import { parseClientMessage } from '../shared/protocol.js';
import { createEncoder } from '../shared/wire.js';
import { isLocal, mayHost } from './http.js';
import { rewindLimit } from './lagcomp.js';
import { QUIET_LIMIT } from '../shared/constants.js';

const JOIN_TIMEOUT_MS = 10000;
const MAX_BUFFERED = 256 * 1024;
const TAKEOVER_WAIT_MS = 1000;
const MISSED_PINGS = 2;

// What of this tick's events one connection gets: team calls (`only`) go to that team alone, pop-ups (`onlyId`) to one player.
// A connection that is backed up gets no snapshot this tick, but the one-off events (a kill, a round won) must not be
// lost with it: they wait in its queue and go with the next snapshot. A queue that grows without end means the phone
// is gone for good, so only the newest are kept.
export const MAX_QUEUED_EVENTS = 200;
export function carryEvents(session, events, blocked) {
  const all = session.queued?.length ? session.queued.concat(events) : events;
  if (blocked) { session.queued = all.length > MAX_QUEUED_EVENTS ? all.slice(-MAX_QUEUED_EVENTS) : all.slice(); return null; }
  session.queued = [];
  return all;
}
export const visibleTo = (events, id, team) => events.filter(e => (!e.only || e.only === team) && (!e.onlyId || e.onlyId === id));

// What a device has told about its frames since the match began: the middle of its reports, and the worst ten seconds.
const middle = list => list.sort((a, b) => a - b)[list.length >> 1];
const framesOf = list => (list.length ? { fps: middle(list.map(f => f.fps)), low: middle(list.map(f => f.low)), worst: Math.min(...list.map(f => f.fps)), quality: list.at(-1).quality } : null);
const MAX_REPORTS = 1000;

// Does the other end still answer? A browser replies to a ping even from a background tab.
const answers = ws => new Promise(resolve => {
  const done = alive => { clearTimeout(timer); ws.off('pong', pong); resolve(alive); };
  const pong = () => done(true);
  const timer = setTimeout(() => done(false), TAKEOVER_WAIT_MS);
  ws.once('pong', pong);
  try { ws.ping(); } catch { done(false); }
});

export function attachNet(webServers, game, { heartbeatMs = 5000, pingMs = 2000, quietMs = QUIET_LIMIT * 1000, record = (..._) => {}, version = () => String(), host = null } = {}) {
  // Compressing against what went before makes a snapshot a few hundred bytes; the lowest levels are plenty for that.
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: { threshold: 200, serverMaxWindowBits: 13, zlibDeflateOptions: { level: 3, memLevel: 7 } } });
  for (const server of [webServers].flat())
    server.on('upgrade', (req, socket, head) => wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req)));
  const sessions = new Map();               // ws -> { id: number|null, timer }
  const byId = new Map();                   // player id -> ws
  const sendJson = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  // Drop connections that stop answering (laptop asleep, Wi-Fi gone), so no ghost players stay in the game. One lost ping is
  // ordinary Wi-Fi; two in a row are not.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.missed >= MISSED_PINGS) { const s = sessions.get(ws); if (s?.id != null) record('heartbeat-lost', { id: s.id, name: s.name }); ws.terminate(); continue; }
      ws.missed++; try { ws.ping(); } catch {}
    }
  }, heartbeatMs);

  // How long the way there and back takes: the browser answers a ping by itself, with what was in it. The average of the
  // last few is told to everybody (scoreboard) and to the host.
  const measure = setInterval(() => {
    const ms = {};
    for (const [ws, s] of sessions) {
      if (s.id === null) continue;
      if (s.rtt !== null) ms[s.id] = Math.round(s.rtt);
      if (ws.readyState === 1) try { ws.ping(String(performance.now())); } catch {}
    }
    if (Object.keys(ms).length) for (const [ws, s] of sessions) if (s.id !== null) sendJson(ws, { t: 'pings', ms });
  }, pingMs);

  // A locked phone or a tab in the background answers pings but sends nothing, while a page somebody looks at always does. When this
  // check itself comes late, the server was the one that slept, and that is nobody's silence.
  const checkMs = Math.min(1000, quietMs / 4); let checkedAt = performance.now();
  const quiet = setInterval(() => {
    const now = performance.now(), late = now - checkedAt - checkMs; checkedAt = now;
    for (const s of sessions.values()) {
      if (s.id === null) continue;
      if (late > 1000) s.heardAt += late;
      if (now - s.heardAt >= quietMs && game.fallAsleep(s.id)) record('asleep', { id: s.id, name: s.name, device: s.device, phase: game.phase });
    }
  }, checkMs);

  wss.on('connection', (ws, req) => {
    ws.missed = 0;
    ws.on('pong', data => {
      ws.missed = 0;
      const took = data?.length ? performance.now() - Number(data.toString()) : NaN;
      if (!(took >= 0)) return;
      s.varies = s.rtt === null ? 0 : (s.varies ?? 0) * 0.7 + Math.abs(took - s.rtt) * 0.3;
      s.rtt = s.rtt === null ? took : s.rtt * 0.6 + took * 0.4;
      const p = game.players.get(s.id); if (p) p.rewindLimit = rewindLimit(s.rtt, s.varies);
    });
    const s = { id: null, name: null, since: 0, heardAt: 0, rtt: null, now: null, frames: [], token: null, joining: false, watching: false, encode: createEncoder(), timer: setTimeout(() => { if (s.id === null && !s.watching) ws.close(); }, JOIN_TIMEOUT_MS) };
    sessions.set(ws, s);
    const admit = m => {
      const r = game.addPlayer(m.name, m.token, m.look, { touch: m.touch });
      if (!r.ok) { record('reject', { name: m.name, reason: r.reason }); sendJson(ws, { t: 'reject', reason: r.reason }); ws.close(); return; }
      s.id = r.player.id; s.token = m.token ?? null; byId.set(s.id, ws); clearTimeout(s.timer);
      s.name = r.player.name; s.device = m.touch ? 'phone' : 'computer'; s.since = s.heardAt = performance.now();
      record(r.back ? 'rejoin' : 'join', { id: s.id, name: s.name, device: s.device });
      sendJson(ws, { t: 'welcome', id: s.id, team: r.player.team, name: r.player.name, roundsToWin: game.cfg.roundsToWin, version: version(), ...(host && mayHost(req) && { host: { night: host.night() } }) });
    };
    // The same browser is already playing: either a second window, or a connection that died without telling us.
    const rejoin = async (m, other, held) => {
      s.joining = true;
      const alive = await answers(other);
      s.joining = false;
      if (ws.readyState !== 1) return;
      if (!alive && held.id !== null) { record('takeover', { id: held.id, name: held.name }); byId.delete(held.id); game.dropPlayer(held.id); held.id = null; other.terminate(); }
      admit(m);
    };
    ws.on('message', data => {
      const silent = performance.now() - s.heardAt; ws.missed = 0; s.heardAt = performance.now();
      try {
        const m = parseClientMessage(data);
        if (!m) return;
        if (s.watching || s.joining) return;          // the big screen only listens
        if (s.id === null) {
          if (m.t === 'watch' && isLocal(req)) {
            s.watching = true; clearTimeout(s.timer); sendJson(ws, { t: 'roster', players: game.rosterList() }); return;
          }
          if (m.t !== 'join') return;
          const holder = m.token && [...sessions].find(([other, o]) => other !== ws && o.id !== null && o.token === m.token);
          if (holder) rejoin(m, ...holder).catch(err => console.error('rejoin error', err));
          else admit(m);
          return;
        }
        if (game.wakeUp(s.id)) record('awake', { id: s.id, name: s.name, silent: `${Math.round(silent / 1000)}s`, phase: game.phase });
        if (m.t === 'input') game.queueInput(s.id, m);
        else if (m.t === 'buy') sendJson(ws, { t: 'buyResult', item: m.item, ...game.buy(s.id, m.item) });
        else if (m.t === 'unbuy') sendJson(ws, { t: 'buyResult', item: m.item, ...game.undoBuy(s.id, m.item) });
        else if (m.t === 'give') game.giveGun(s.id);
        else if (m.t === 'vote') game.castVote(s.id, m.q, m.n);
        else if (m.t === 'host') { if (host && mayHost(req)) { const r = host.command(m.do); sendJson(ws, { t: 'hostResult', do: m.do, ok: r.ok, ...(r.reason && { reason: r.reason }), night: host.night() }); } }
        else if (m.t === 'fps') { const { t: _, ...f } = m; s.now = f; s.frames.push(f); if (s.frames.length > MAX_REPORTS) s.frames.shift(); }
        else if (m.t === 'ping') game.ping(s.id, m.at);
        else if (m.t === 'lasso') game.lasso(s.id);
        else if (m.t === 'duel') game.challenge(s.id);
        else if (m.t === 'shout') game.shout(s.id, m.n);
        else if (m.t === 'smoke') game.smoke(s.id);
        else if (m.t === 'team') {
          const r = game.switchTeam(s.id, m.team);
          sendJson(ws, { t: 'teamResult', team: game.players.get(s.id)?.team, ...r });
        }
      } catch (err) { console.error('net message error', err); }
    });
    ws.on('close', code => {
      clearTimeout(s.timer); sessions.delete(ws);
      if (s.id === null) return;
      const now = performance.now(), secs = t => `${Math.round((now - t) / 1000)}s`;      // `silent`: since its last message
      record('drop', { id: s.id, name: s.name, code, after: secs(s.since), silent: secs(s.heardAt), ...(s.rtt !== null && { ping: Math.round(s.rtt) }), fps: framesOf(s.frames)?.fps, phase: game.phase });
      byId.delete(s.id); game.dropPlayer(s.id);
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
        game.sendToAll(ready => { for (const [ws, s] of sessions) {
          if (s.id === null && !s.watching) continue;
          const events = carryEvents(s, ev, ws.bufferedAmount > MAX_BUFFERED);
          if (!events) continue;
          const snap = s.watching ? game.spectatorSnapshot() : game.snapshotFor(s.id);
          if (snap) { snap.ev = visibleTo(events, snap.me?.id, snap.me?.team); if (ws.readyState === 1) ws.send(s.encode.text(snap, ready)); }
        } });
      } catch (err) { console.error('broadcast error', err); }
    },
    kick(id) {
      const ws = byId.get(id), p = game.players.get(id);
      if (p && !p.bot) record('kick', { id, name: p.name });
      if (!ws) return game.players.get(id)?.bot ? game.removeBot(id) : game.kickPlayer(id);      // (a player who is away has no connection)
      game.kickPlayer(id); ws.close(4000, 'kicked'); return true;
    },
    pingOf: id => { const rtt = sessions.get(byId.get(id))?.rtt; return rtt == null ? null : Math.round(rtt); },
    // The newest report, for the host page; and what the log gets when a match is over (one line for each device).
    framesOf: id => sessions.get(byId.get(id))?.now ?? null,
    forgetFrames() { for (const s of sessions.values()) s.frames = []; },
    noteFrames() { for (const s of sessions.values()) if (s.id !== null && s.frames.length) { record('frames', { id: s.id, name: s.name, device: s.device, ...framesOf(s.frames) }); s.frames = []; } },
    connected: () => wss.clients.size > 0,
    // For the browser check: what a dead Wi-Fi looks like to a phone. Nothing more arrives, yet the socket never closes.
    mute(id) { const ws = byId.get(id); if (ws) ws.send = () => {}; return !!ws; },
    // The server is about to stop: tell everybody, so that they wait for it instead of wondering.
    farewell() { for (const ws of sessions.keys()) { sendJson(ws, { t: 'bye' }); try { ws.close(1012, 'restart'); } catch {} } },
    close() { clearInterval(heartbeat); clearInterval(measure); clearInterval(quiet); for (const ws of wss.clients) ws.terminate(); wss.close(); },
  };
}
