import { INTERP_DELAY_MS } from '../../shared/constants.js';

const lerp = (a, b, f) => a + (b - a) * f;
function lerpAngle(a, b, f) {
  let d = b - a;
  d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * f;
}

// Buffers server snapshots and samples remote players ~delayMs in the past, interpolating between the two surrounding snaps.
// On a bad connection the delay grows by how late the snapshots have lately come (up to MAX_EXTRA_MS) and shrinks again
// slowly, so that one late packet does not freeze everybody on the screen.
const MAX_EXTRA_MS = 130, JITTER_KEEP = 0.99;
export function createInterpolator(baseDelayMs = INTERP_DELAY_MS) {
  const buf = []; let offset = null, jitter = 0;
  const delayNow = () => baseDelayMs + Math.min(MAX_EXTRA_MS, jitter);
  return {
    push(serverTimeMs, players, clientNowMs) {
      const last = buf[buf.length - 1], byId = new Map(players.map(p => [p.id, p]));
      if (last && serverTimeMs < last.t - 500) { buf.length = 0; offset = null; }             // the server was restarted
      else if (last && serverTimeMs <= last.t) { buf[buf.length - 1] = { t: last.t, players: byId }; return; }   // paused: its clock stands still
      const s = clientNowMs - serverTimeMs;
      jitter = offset === null || Math.abs(s - offset) > 1000 ? 0 : Math.max(s - offset, jitter * JITTER_KEEP);      // how late this one came
      offset = offset === null || Math.abs(s - offset) > 1000 ? s : offset + (s - offset) * 0.1;    // after a pause, catch up at once
      buf.push({ t: serverTimeMs, players: byId });
      while (buf.length > 64 || (buf.length > 2 && buf[0].t < serverTimeMs - 1000)) buf.shift();
    },
    get size() { return buf.length; },
    get delay() { return delayNow(); },
    // Server time (seconds) of what sample() shows right now; sent with shots for lag compensation.
    renderTime(clientNowMs) {
      if (!buf.length) return undefined;
      return Math.max(buf[0].t, Math.min(buf[buf.length - 1].t, clientNowMs - offset - delayNow())) / 1000;
    },
    sample(clientNowMs) {
      const out = new Map();
      if (!buf.length) return out;
      const rt = clientNowMs - offset - delayNow();
      const last = buf[buf.length - 1];
      if (rt >= last.t || buf.length === 1) { for (const [id, p] of last.players) out.set(id, { ...p }); return out; }
      if (rt <= buf[0].t) { for (const [id, p] of buf[0].players) out.set(id, { ...p }); return out; }
      let i = 0; while (i < buf.length - 2 && buf[i + 1].t <= rt) i++;
      const a = buf[i], b = buf[i + 1], f = (rt - a.t) / (b.t - a.t);
      for (const [id, pb] of b.players) {
        const pa = a.players.get(id);
        if (!pa) { out.set(id, { ...pb }); continue; }
        if (!pa.alive && pb.alive) { out.set(id, { ...pa }); continue; }     // a respawn is a jump, not a walk
        out.set(id, { ...pb, x: lerp(pa.x, pb.x, f), y: lerp(pa.y, pb.y, f), z: lerp(pa.z, pb.z, f), yaw: lerpAngle(pa.yaw, pb.yaw, f), pitch: lerp(pa.pitch, pb.pitch, f) });
      }
      return out;
    },
  };
}
