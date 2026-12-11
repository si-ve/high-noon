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
export function pickTeam(counts) { return counts.lawmen < counts.outlaws ? 'lawmen' : 'outlaws'; }
export function canSwitch(counts, from, to) {
  if (from === to) return false;
  const after = { ...counts, [from]: counts[from] - 1, [to]: counts[to] + 1 };
  return Math.abs(after.outlaws - after.lawmen) <= 1;
}
export function isFull(count) { return count >= MAX_PLAYERS; }
