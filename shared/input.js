// What a player does in one step, as it travels: thirty times a second from every phone, so a short row of numbers instead of
// names. [seq, bits, yaw, pitch, slot, at, x, y]; what is missing at the end is nothing.
const KEYS = ['f', 'b', 'l', 'r', 'j', 'walk', 'c'], FLAGS = ['fire', 'alt', 'aim', 'reload', 'use', 'drink'], ALL = 1 << (KEYS.length + FLAGS.length);
const to = (v, places) => Math.round(v * places) / places;

// The numbers as the server will read them. The browser predicts with these, so that both come to the same place.
export function exactInput(cmd) {
  const { x, y } = cmd.keys, keys = Object.fromEntries(KEYS.map(k => [k, !!cmd.keys[k]]));
  if (Number.isFinite(x) && Number.isFinite(y)) Object.assign(keys, { x: to(x, 1000), y: to(y, 1000) });
  const { at, ...rest } = cmd;
  return { ...rest, keys, yaw: to(cmd.yaw, 1e5), pitch: to(cmd.pitch, 1e5), ...Object.fromEntries(FLAGS.map(f => [f, !!cmd[f]])), slot: cmd.slot ?? 0, ...(Number.isFinite(at) && { at: to(at, 1000) }) };
}
export function packInput(cmd) {
  let bits = 0;
  KEYS.forEach((k, i) => { if (cmd.keys[k]) bits |= 1 << i; }); FLAGS.forEach((f, i) => { if (cmd[f]) bits |= 1 << (KEYS.length + i); });
  const row = [cmd.seq, bits, cmd.yaw, cmd.pitch, cmd.slot || 0, cmd.at ?? null, cmd.keys.x ?? null, cmd.keys.y ?? null];
  while (row.length > 4 && !row.at(-1) && (row.length < 7 || row.at(-1) === null)) row.pop();
  return row;
}
// Back to the long form, which shared/protocol.js then checks like any other; null when it is not a row at all.
export function unpackInput(row) {
  const [seq, bits, yaw, pitch, slot, at, x, y] = row;
  if (!Number.isInteger(bits) || bits < 0 || bits >= ALL) return null;
  return { t: 'input', seq, yaw, pitch, slot, at, keys: { ...Object.fromEntries(KEYS.map((k, i) => [k, !!(bits & 1 << i)])), x, y }, ...Object.fromEntries(FLAGS.map((f, i) => [f, !!(bits & 1 << (KEYS.length + i))])) };
}
