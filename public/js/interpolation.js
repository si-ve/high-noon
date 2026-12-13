import { INTERP_DELAY_MS } from '../../shared/constants.js';

const lerp = (a, b, f) => a + (b - a) * f;
function lerpAngle(a, b, f) {
  let d = b - a;
  d = ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * f;
}

// Buffers server snapshots and samples remote players ~delayMs in the past, interpolating between the two surrounding snaps.
export function createInterpolator(delayMs = INTERP_DELAY_MS) {
  const buf = []; let offset = null;
  return {
    push(serverTimeMs, players, clientNowMs) {
      const s = clientNowMs - serverTimeMs;
      offset = offset === null ? s : offset + (s - offset) * 0.1;
      buf.push({ t: serverTimeMs, players: new Map(players.map(p => [p.id, p])) });
      while (buf.length > 2 && buf[0].t < serverTimeMs - 1000) buf.shift();
    },
    // Server time (seconds) of what sample() shows right now; sent with shots for lag compensation.
    renderTime(clientNowMs) {
      if (!buf.length) return undefined;
      return Math.max(buf[0].t, Math.min(buf[buf.length - 1].t, clientNowMs - offset - delayMs)) / 1000;
    },
    sample(clientNowMs) {
      const out = new Map();
      if (!buf.length) return out;
      const rt = clientNowMs - offset - delayMs;
      const last = buf[buf.length - 1];
      if (rt >= last.t || buf.length === 1) { for (const [id, p] of last.players) out.set(id, { ...p }); return out; }
      if (rt <= buf[0].t) { for (const [id, p] of buf[0].players) out.set(id, { ...p }); return out; }
      let i = 0; while (i < buf.length - 2 && buf[i + 1].t <= rt) i++;
      const a = buf[i], b = buf[i + 1], f = (rt - a.t) / (b.t - a.t);
      for (const [id, pb] of b.players) {
        const pa = a.players.get(id);
        if (!pa) { out.set(id, { ...pb }); continue; }
        out.set(id, { ...pb, x: lerp(pa.x, pb.x, f), y: lerp(pa.y, pb.y, f), z: lerp(pa.z, pb.z, f), yaw: lerpAngle(pa.yaw, pb.yaw, f), pitch: lerp(pa.pitch, pb.pitch, f) });
      }
      return out;
    },
  };
}
