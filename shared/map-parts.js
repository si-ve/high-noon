// What the mirrored maps are built with. One half is authored in the north (z < 0); `sign` -1 builds it there, +1 mirrors it to the south.
export function halfBuilder({ boxes, interiors }, sign, T) {
  const Z = (a, b) => (sign < 0 ? [a, b] : [-b, -a]);
  const box = (x0, x1, y0, y1, z0, z1, color, kind, more) => { const [a, b] = Z(z0, z1); boxes.push({ min: [x0, y0, a], max: [x1, y1, b], color, kind, ...more }); };
  // A room with 1 m walls and a roof. gaps: doors as ranges along each wall: n (the z0 wall) and s (the z1 wall) by x, w and e by z.
  function room(x0, x1, z0, z1, gaps = {}, H = 3.5) {
    const run = (list, from, to, put) => { let cur = from; for (const [a, b] of [...(list ?? [])].sort((p, q) => p[0] - q[0])) { if (a > cur) put(cur, a); cur = b; } if (cur < to) put(cur, to); };
    run(gaps.n, x0, x1, (a, b) => box(a, b, 0, H, z0, z0 + 1, T.wall, 'building'));
    run(gaps.s, x0, x1, (a, b) => box(a, b, 0, H, z1 - 1, z1, T.wall, 'building'));
    run(gaps.w, z0 + 1, z1 - 1, (a, b) => box(x0, x0 + 1, 0, H, a, b, T.trim, 'building'));
    run(gaps.e, z0 + 1, z1 - 1, (a, b) => box(x1 - 1, x1, 0, H, a, b, T.trim, 'building'));
    box(x0, x1, H, H + 0.5, z0, z1, T.roof, 'roof');
    const [a, b] = Z(z0 + 1, z1 - 1); interiors.push({ min: [x0 + 1, 0, a], max: [x1 - 1, H, b] });
  }
  return { box, room };
}
