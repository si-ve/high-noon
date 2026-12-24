// The connection log: one line per event (who joined, who dropped out and why, errors the browsers report), so that "my phone
// keeps losing the connection" can be looked up afterwards. Only for the host's own machine: data/ is not in the repository.
import fs from 'node:fs';
import path from 'node:path';

export const MAX_LOG_BYTES = 1024 * 1024;
const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f\\u2028\\u2029]+', 'g');        // a name or an error text must not start a line of its own
export const tidy = (text, max = 300) => String(text).replace(CONTROL, ' ').slice(0, max);
// Words the server chose itself stand as they are; everything a player or a browser wrote is put in quotes.
const OWN_WORDS = new Set(['device', 'after', 'silent', 'phase', 'reason', 'map', 'mode', 'winner', 'score', 'quality']);
const show = (k, v) => (typeof v === 'string' && !OWN_WORDS.has(k) ? JSON.stringify(tidy(v, 700)) : String(v));

// createConnLog(file) → log(event, fields). Without a file (tests) nothing is written. The log never disturbs the game.
export function createConnLog(file, { now = () => new Date() } = {}) {
  let complained = false;
  return (event, fields = {}) => {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (fs.existsSync(file) && fs.statSync(file).size >= MAX_LOG_BYTES) fs.renameSync(file, file + '.old');
      const words = Object.entries(fields).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${show(k, v)}`);
      fs.appendFileSync(file, `${now().toISOString()} ${event}${words.length ? ' ' + words.join(' ') : ''}\n`);
    } catch (err) { if (!complained) { complained = true; console.error('Could not write the connection log:', err.message); } }
  };
}
