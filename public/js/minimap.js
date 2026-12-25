import { sitesOf } from '../../shared/sites.js';
import { vane } from './logic.js';
// Top-down radar: walls, plant site, me, teammates and (if known) the dynamite. Enemies only for a moment, after a Last Smoke.
const DOT = { usual: { outlaws: '#ff6b5a', lawmen: '#6aa8ff' }, safe: { outlaws: '#ffb02e', lawmen: '#5ab4ff' } };
// Outlaws are diamonds and Lawmen are round, as in TEAM_MARKS.
function person(g, team, x, y, r) {
  g.beginPath();
  if (team === 'outlaws') { g.moveTo(x, y - r * 1.35); g.lineTo(x + r * 1.35, y); g.lineTo(x, y + r * 1.35); g.lineTo(x - r * 1.35, y); g.closePath(); } else g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

export function createMinimap(canvas, map) {
  const { minX, maxX, minZ, maxZ } = map.size;
  const scale = canvas.width / (maxX - minX);
  canvas.height = Math.round((maxZ - minZ) * scale);
  const g = canvas.getContext('2d');
  const px = x => (x - minX) * scale, pz = z => (z - minZ) * scale;
  const base = document.createElement('canvas'); base.width = canvas.width; base.height = canvas.height;
  const b = base.getContext('2d');
  b.fillStyle = 'rgba(40,24,12,0.72)'; b.fillRect(0, 0, base.width, base.height);
  const kegBoxes = map.boxes.filter(box => box.kind === 'keg');
  for (const box of map.boxes) {
    if (box.kind === 'keg' || box.kind === 'roof' || box.min[1] > 2) continue;
    b.fillStyle = box.kind === 'cover' || box.kind === 'prop' ? '#8a6a45' : '#d6b98a';
    b.fillRect(px(box.min[0]), pz(box.min[2]), Math.max(1, (box.max[0] - box.min[0]) * scale), Math.max(1, (box.max[2] - box.min[2]) * scale));
  }
  if (map.train) { b.strokeStyle = '#3a2414'; b.lineWidth = 2; b.setLineDash([3, 2]); b.beginPath(); const [r0, r1] = map.train.span ?? [minX, minX + base.width / scale]; b.moveTo(px(r0), pz(map.train.z)); b.lineTo(px(r1), pz(map.train.z)); b.stroke(); b.setLineDash([]); }
  const sites = sitesOf(map);
  b.strokeStyle = '#ff4a3a'; b.fillStyle = '#ff4a3a'; b.lineWidth = 1.5; b.font = 'bold 11px serif'; b.textAlign = 'center';
  for (const s of sites) {
    b.beginPath(); b.arc(px(s.x), pz(s.z), s.radius * scale, 0, Math.PI * 2); b.stroke();
    if (sites.length > 1) b.fillText(s.id, px(s.x), pz(s.z) + 4);
  }

  return {
    draw({ me, myYaw, myId, myTeam, others, bomb, kegs = [], rival = null, train = null, horses = [], pinata = null, enemies = false, wind = null, safeColors = false }) {
      g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(base, 0, 0);
      if (train && map.train) { g.fillStyle = '#111111'; g.fillRect(px(train.x - map.train.length / 2), pz(map.train.z - map.train.halfWidth), map.train.length * scale, map.train.halfWidth * 2 * scale); }
      kegBoxes.forEach((k, i) => { g.fillStyle = kegs.includes(i) ? '#33221a' : '#d2452f'; g.fillRect(px(k.min[0]), pz(k.min[2]), 4, 4); });
      for (const h of horses) { g.fillStyle = '#f0e2c0'; g.fillRect(px(h.x) - 3, pz(h.z) - 2, 6, 4); g.fillStyle = '#7a4a2a'; g.fillRect(px(h.x) - 2, pz(h.z) - 1, 4, 2); }   // free horses
      if (pinata?.x !== undefined) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px(pinata.x), pz(pinata.z), 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ff4fa3'; g.beginPath(); g.arc(px(pinata.x), pz(pinata.z), 4.5, 0, Math.PI * 2); g.fill(); }
      const foe = rival !== null ? others.get(rival) : null;                  // in a showdown you know where your rival is
      if (foe?.alive) { g.fillStyle = '#ff3b2f'; g.beginPath(); g.arc(px(foe.x), pz(foe.z), 4, 0, Math.PI * 2); g.fill(); }
      for (const [id, p] of others) {
        if (id === myId || (p.team !== myTeam && !enemies) || !p.alive) continue;
        g.fillStyle = DOT[safeColors ? 'safe' : 'usual'][p.team]; person(g, p.team, px(p.x), pz(p.z), 3);
        if (bomb?.carrier === id) { g.strokeStyle = '#ffe36b'; g.lineWidth = 2; g.beginPath(); g.arc(px(p.x), pz(p.z), 5.5, 0, Math.PI * 2); g.stroke(); }
      }
      if (bomb && bomb.x !== undefined && (bomb.state === 'planted' || bomb.state === 'dropped')) {
        const on = bomb.state !== 'planted' || Math.floor(performance.now() / 300) % 2 === 0;
        g.fillStyle = on ? '#ffe36b' : '#c0262a'; g.fillRect(px(bomb.x) - 4, pz(bomb.z) - 4, 8, 8);
      }
      if (wind !== null) {                                                  // the vane: where fire and smoke go
        const x = canvas.width - 15, y = 15, { tip, tail } = vane(wind, x, y, 9);
        g.fillStyle = 'rgba(20,10,4,0.75)'; g.beginPath(); g.arc(x, y, 12.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = g.fillStyle = '#ffb347'; g.lineWidth = 2; g.beginPath(); g.moveTo(...tail); g.lineTo(...tip); g.stroke();
        g.beginPath(); g.moveTo(...tip);
        for (const turn of [2.5, -2.5]) g.lineTo(tip[0] + Math.cos(wind + turn) * 7, tip[1] + Math.sin(wind + turn) * 7);
        g.closePath(); g.fill();
      }
      if (me?.alive) {
        g.save(); g.translate(px(me.x), pz(me.z)); g.rotate(-myYaw);
        g.fillStyle = bomb?.mine ? '#ffe36b' : '#ffffff'; g.beginPath(); g.moveTo(0, -7); g.lineTo(4.5, 5); g.lineTo(-4.5, 5); g.closePath(); g.fill(); g.restore();
      }
    },
  };
}
