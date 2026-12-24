// How much two pictures of the same spot differ. Compared in blocks of 8 by 8 pixels, so that grain, a drifting cloud's soft edge
// or a dust mote is nothing, and a wall in another colour is something. Runs in the page (tools/shots.js) and in tests.
export const SAME = 0.01;                                   // a bird or a dust mote; nothing changed gives up to 0.1 %

export function difference(a, b, width, height, { block = 8, limit = 14 } = {}) {
  const across = Math.floor(width / block), down = Math.floor(height / block), blocks = new Array(across * down).fill(0); let changed = 0;
  for (let by = 0; by < down; by++) for (let bx = 0; bx < across; bx++) {
    const sum = [0, 0, 0];
    for (let y = by * block; y < (by + 1) * block; y++) for (let x = bx * block; x < (bx + 1) * block; x++) { const i = (y * width + x) * 4; for (let c = 0; c < 3; c++) sum[c] += b[i + c] - a[i + c]; }
    const most = Math.max(...sum.map(Math.abs)) / (block * block);
    if (most > limit) { blocks[by * across + bx] = Math.round(most); changed++; }
  }
  return { share: changed / (across * down), blocks, across, down, block };
}
// One line per picture, the biggest change first.
export function summary(shots) {
  const rank = s => (s.only ? 1 : s.share > SAME ? 2 + s.share : s.share), line = (word, share, name) => `${word.padEnd(8)}${share.padStart(8)}  ${name}`;
  return [...shots].sort((p, q) => rank(q) - rank(p)).map(s => (s.only ? line(s.only === 'after' ? 'new' : 'gone', '', s.name) : line(s.share > SAME ? 'changed' : 'same', `${(s.share * 100).toFixed(1)} %`, s.name)));
}
