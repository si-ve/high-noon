// What a soak run measured, minute by minute, and whether that is good enough for an evening of play.
const GAP_P99_MS = 60, MEMORY_GROWTH_MB = 100;

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
const round = v => Math.round(v * 10) / 10;

// gaps: ms between two snapshots of one player, all players together. bytes: received by all players, on the wire.
export function summarize({ gaps, bytes, rssMB, cpu, bots, expected, seconds }) {
  const sorted = [...gaps].sort((a, b) => a - b);
  return {
    updates: gaps.length, gapP50: round(quantile(sorted, 0.5)), gapP99: round(quantile(sorted, 0.99)), gapMax: round(sorted.at(-1) ?? 0),
    kBsPerPlayer: round(bytes / 1000 / seconds / Math.max(1, bots)), mbit: Math.round(bytes * 8 / seconds / 1e4) / 100,
    rssMB: round(rssMB), cpu: round(cpu), bots, expected,
  };
}

// The problems of a run, in words; none means it passed.
export function verdict(minutes) {
  if (!minutes.length || minutes.some(m => !m.updates)) return ['nothing was measured'];
  const bad = [];
  const lost = minutes.filter(m => m.bots < m.expected);
  if (lost.length) bad.push(`players were lost: ${Math.min(...lost.map(m => m.bots))} of ${lost[0].expected} left`);
  const worst = Math.max(...minutes.map(m => m.gapP99));
  if (worst > GAP_P99_MS) bad.push(`updates came unevenly: 99 % within ${worst} ms, wanted ${GAP_P99_MS} ms`);
  const growth = minutes.at(-1).rssMB - minutes[0].rssMB;
  if (growth > MEMORY_GROWTH_MB) bad.push(`memory grew by ${Math.round(growth)} MB`);
  return bad;
}
