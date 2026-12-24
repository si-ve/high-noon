import { unpackInput } from './input.js';
import { BUYABLE } from './weapons.js';
import { HATS, MAX_MESSAGE_BYTES, PITCH_LIMIT, SCARF_COLORS, SHOUT_COUNT, TEAMS } from './constants.js';

export const MSG = {
  JOIN: 'join', INPUT: 'input', BUY: 'buy', UNBUY: 'unbuy', GIVE: 'give', TEAM: 'team', PING: 'ping', SHOUT: 'shout', SMOKE: 'smoke', WATCH: 'watch',
  LASSO: 'lasso', DUEL: 'duel', VOTE: 'vote', FPS: 'fps', HOST: 'host',
  WELCOME: 'welcome', REJECT: 'reject', SNAP: 'snap', ROSTER: 'roster', BUY_RESULT: 'buyResult', TEAM_RESULT: 'teamResult',
};

export const HOST_COMMANDS = ['start', 'stop', 'pause', 'next', 'vote', 'balance', 'night'];
const index = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
const validLook = l => !!l && typeof l === 'object' && index(l.hat, HATS) && index(l.scarf, SCARF_COLORS.length);

// How far a stick is pushed: both numbers or neither.
const share = v => Math.max(-1, Math.min(1, v));
const stick = k => (Number.isFinite(k.x) && Number.isFinite(k.y) ? { x: share(k.x), y: share(k.y) } : null);
const wrapYaw = y => { if (Math.abs(y) <= Math.PI) return y; const t = 2 * Math.PI; let r = ((y % t) + t) % t; if (r > Math.PI) r -= t; return r; };

/** @returns {any} */
export function parseClientMessage(raw) {
  try {
    const size = typeof raw === 'string' ? Buffer.byteLength(raw) : raw.length;
    if (size > MAX_MESSAGE_BYTES) return null;
    let m = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
    if (Array.isArray(m)) m = unpackInput(m);                     // the short form of an input
    if (!m || typeof m !== 'object') return null;
    switch (m.t) {
      case MSG.JOIN: return { t: 'join', name: typeof m.name === 'string' ? m.name : '', ...(typeof m.token === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(m.token) && { token: m.token }), ...(validLook(m.look) && { look: { hat: m.look.hat, scarf: m.look.scarf } }), ...(m.touch === true && { touch: true }) };
      case MSG.BUY: return BUYABLE.includes(m.item) ? { t: 'buy', item: m.item } : null;
      case MSG.TEAM: return TEAMS.includes(m.team) ? { t: 'team', team: m.team } : null;
      case MSG.UNBUY: return BUYABLE.includes(m.item) ? { t: 'unbuy', item: m.item } : null;
      case MSG.GIVE: return { t: 'give' };
      case MSG.PING: return { t: 'ping', ...(Array.isArray(m.at) && m.at.length === 3 && m.at.every(Number.isFinite) && { at: m.at }) };       // (at: from the dead)
      case MSG.SMOKE: return { t: 'smoke' };
      case MSG.LASSO: return { t: 'lasso' };
      case MSG.DUEL: return { t: 'duel' };
      case MSG.VOTE: return ['mode', 'map'].includes(m.q) && index(m.n, 3) ? { t: 'vote', q: m.q, n: m.n } : null;
      case MSG.HOST: return HOST_COMMANDS.includes(m.do) ? { t: 'host', do: m.do } : null;        // only from the server's own machine (server/net.js)
      case MSG.FPS: return index(m.fps, 1000) && index(m.low, 1000) && ['low', 'medium', 'high'].includes(m.quality) ? { t: 'fps', fps: m.fps, low: m.low, quality: m.quality } : null;      // how smoothly it runs there
      case MSG.WATCH: return { t: 'watch' };
      case MSG.SHOUT: return Number.isInteger(m.n) && m.n >= 1 && m.n <= SHOUT_COUNT ? { t: 'shout', n: m.n } : null;
      case MSG.INPUT: {
        if (!Number.isInteger(m.seq) || m.seq < 0) return null;
        if (typeof m.yaw !== 'number' || typeof m.pitch !== 'number' || !Number.isFinite(m.yaw) || !Number.isFinite(m.pitch)) return null;
        const k = m.keys && typeof m.keys === 'object' ? m.keys : {};
        const slot = Number.isInteger(m.slot) && m.slot >= 0 && m.slot <= 4 ? m.slot : 0;
        return {
          t: 'input', seq: m.seq,
          keys: { f: k.f === true, b: k.b === true, l: k.l === true, r: k.r === true, j: k.j === true, walk: k.walk === true, c: k.c === true, ...stick(k) },
          yaw: wrapYaw(m.yaw), pitch: Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, m.pitch)),
          fire: m.fire === true, alt: m.alt === true, aim: m.aim === true, reload: m.reload === true, slot, use: m.use === true, drink: m.drink === true,
          ...(Number.isFinite(m.at) && { at: m.at }),
        };
      }
      default: return null;
    }
  } catch { return null; }
}
