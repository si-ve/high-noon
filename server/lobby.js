import { DEFAULT_NAME, MAX_PLAYERS, NAME_MAX_LEN } from '../shared/constants.js';

export function sanitizeName(raw) {
  if (typeof raw !== 'string') return DEFAULT_NAME;
  const s = raw.replace(/[^\p{L}\p{N} \-_.'!]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX_LEN).trim();
  return s || DEFAULT_NAME;
}
export function uniqueName(name, taken) {
  if (!taken.includes(name)) return name;
  for (let n = 2; ; n++) {
    const suffix = ` (${n})`;
    const cand = name.slice(0, NAME_MAX_LEN - suffix.length) + suffix;
    if (!taken.includes(cand)) return cand;
  }
}
const other = team => (team === 'outlaws' ? 'lawmen' : 'outlaws');
// Even teams come first, then as many people on one side as on the other (bots fill the rest). Within that, the players on touch
// screens are spread, so that neither side is all thumbs.
export function pickTeam(counts, phones = { outlaws: 0, lawmen: 0 }, touch = false, people = counts) {
  for (const c of [counts, people]) if (c.outlaws !== c.lawmen) return c.lawmen < c.outlaws ? 'lawmen' : 'outlaws';
  if (phones.outlaws === phones.lawmen) return 'outlaws';
  const more = phones.lawmen > phones.outlaws ? 'lawmen' : 'outlaws';
  return touch ? other(more) : more;
}
// Before a match: while one side has two phones more than the other, one of them trades places with a computer
// player. Whoever picked a side stays on it. Changes the teams and returns those who were moved.
export function splitPhones(players) {
  const moved = [];
  for (;;) {
    const lead = players.reduce((n, p) => n + (p.touch ? (p.team === 'outlaws' ? 1 : -1) : 0), 0);
    if (Math.abs(lead) < 2) return moved;
    const from = lead > 0 ? 'outlaws' : 'lawmen', free = players.filter(p => !p.chose && !moved.includes(p));
    const phone = free.findLast(p => p.team === from && p.touch), computer = free.findLast(p => p.team !== from && !p.touch);
    if (!phone || !computer) return moved;
    phone.team = other(from); computer.team = from; moved.push(phone, computer);
  }
}
// Between rounds only the larger side may be left, and only when that makes the sides more even.
export const canEven = (counts, from, to) => from !== to && counts[from] - counts[to] >= 2;
export function canSwitch(counts, from, to) {
  if (from === to) return false;
  const after = { ...counts, [from]: counts[from] - 1, [to]: counts[to] + 1 };
  return Math.abs(after.outlaws - after.lawmen) <= 1;
}
export function isFull(count) { return count >= MAX_PLAYERS; }
