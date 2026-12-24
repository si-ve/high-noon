// The map viewer (/maps, on the host's machine): a map from above, what can be seen from a point, and where people died on it.
import { MAPS, mapById, sitesOf } from '../../shared/maps.js';
import { blocks, countBy, floorAt, heat, inkFor, seenFrom, sees, walkSeconds } from './topdown.js';

const $ = id => document.getElementById(id), canvas = /** @type {HTMLCanvasElement} */ ($('plan')), g = canvas.getContext('2d');
const INK = { ground: '#f6efe2', low: '#cfc6b6', mid: '#aba294', full: '#80786c', text: '#2b1a10' };
const HEAT = ['#a796ec', '#8b74e0', '#6f53cd', '#5437ab', '#38207f'];             // one hue, the more the darker
let map, deaths = [], found = heat([], { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }), eye = null, ring = null, pointer = null, scale = 1, asked = 0;

const px = x => (x - map.size.minX) * scale, pz = z => (z - map.size.minZ) * scale;
const named = weapon => String(weapon ?? 'unknown').replace(/-/g, ' ');
const places = n => `${n} ${n === 1 ? 'death' : 'deaths'}`;

function rows(table, head, list) {
  table.previousElementSibling.hidden = table.hidden = !list.length;
  table.replaceChildren(...[head, ...list].map((cells, i) => { const tr = document.createElement('tr'); tr.append(...cells.map(c => { const td = document.createElement(i ? 'td' : 'th'); td.textContent = c; return td; })); return tr; }));
}
function draw() {
  const { minX, maxX, minZ, maxZ } = map.size, wide = Math.min(canvas.parentElement.clientWidth - 360, Math.max(420, innerHeight - 140) * (maxX - minX) / (maxZ - minZ)), ratio = devicePixelRatio || 1;
  scale = wide / (maxX - minX); const tall = (maxZ - minZ) * scale;
  canvas.width = Math.round(wide * ratio); canvas.height = Math.round(tall * ratio); canvas.style.width = `${wide}px`; canvas.style.height = `${tall}px`; g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.fillStyle = INK.ground; g.fillRect(0, 0, wide, tall);
  g.strokeStyle = '#2b1a1018'; g.lineWidth = 1; g.beginPath();                                         // ten metres to a square
  for (let x = Math.ceil(minX / 10) * 10; x < maxX; x += 10) { g.moveTo(px(x), 0); g.lineTo(px(x), tall); }
  for (let z = Math.ceil(minZ / 10) * 10; z < maxZ; z += 10) { g.moveTo(0, pz(z)); g.lineTo(wide, pz(z)); }
  g.stroke();
  if (map.train) { g.fillStyle = '#5a3a2222'; g.fillRect(0, pz(map.train.z - map.train.halfWidth), wide, map.train.halfWidth * 2 * scale); }
  if (ring) { g.fillStyle = '#f2c94c88'; g.beginPath(); ring.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](px(x), pz(z))); g.closePath(); g.fill(); }
  const all = blocks(map);
  for (const b of all.filter(b => !b.over)) { g.fillStyle = b.kind === 'keg' ? '#b5482f' : INK[b.high]; g.fillRect(px(b.x), pz(b.z), Math.max(1, b.w * scale), Math.max(1, b.d * scale)); }
  g.strokeStyle = '#80786c'; g.setLineDash([4, 3]); for (const b of all.filter(b => b.over)) g.strokeRect(px(b.x), pz(b.z), b.w * scale, b.d * scale); g.setLineDash([]);
  for (const c of found.cells) { g.fillStyle = HEAT[inkFor(c.n, found.max, HEAT.length)] + 'd9'; g.fillRect(px(c.x) + 1, pz(c.z) + 1, found.cell * scale - 2, found.cell * scale - 2); }
  g.strokeStyle = g.fillStyle = INK.text; g.lineWidth = 2; g.font = 'bold 18px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const s of sitesOf(map)) { g.beginPath(); g.arc(px(s.x), pz(s.z), s.radius * scale, 0, Math.PI * 2); g.stroke(); g.fillText(s.id, px(s.x), pz(s.z)); }
  g.font = '15px Georgia, serif'; for (const [side, mark] of [['outlaws', '◆'], ['lawmen', '●']]) for (const p of map.spawns[side]) g.fillText(mark, px(p[0]), pz(p[2]));
  if (eye) {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px(eye[0]), pz(eye[1]), 6, 0, Math.PI * 2); g.fill(); g.stroke();
    if (pointer) { g.setLineDash(sees(map, eye, pointer, { from: floorAt(map, ...eye) }) ? [] : [6, 5]); g.beginPath(); g.moveTo(px(eye[0]), pz(eye[1])); g.lineTo(px(pointer[0]), pz(pointer[1])); g.stroke(); g.setLineDash([]); }
  }
}
function tell() {
  const lines = [];
  if (!pointer) lines.push(eye ? 'Move over the map to measure from the point. Click it again to take it away.' : 'Click a point to see what can be seen from there.');
  else {
    const [x, z] = pointer, floor = floorAt(map, x, z), cell = found.cells.find(c => x >= c.x && x < c.x + found.cell && z >= c.z && z < c.z + found.cell);
    lines.push(`x ${x.toFixed(1)}, z ${z.toFixed(1)}${floor ? `, ${floor.toFixed(1)} m high` : ''}`);
    if (eye) { const d = Math.hypot(x - eye[0], z - eye[1]); lines.push(`${d.toFixed(1)} m from the point (${walkSeconds(d).toFixed(1)} s in a straight line), ${sees(map, eye, pointer, { from: floorAt(map, ...eye) }) ? 'in sight' : 'out of sight'}`); }
    if (cell) lines.push(`${places(cell.n)} here: ${countBy(cell.deaths, d => named(d.weapon)).slice(0, 3).map(([w, n]) => `${w} ${n}`).join(', ')}`);
  }
  $('hover').replaceChildren(...lines.map(l => Object.assign(document.createElement('div'), { textContent: l })));
}
function count() {
  const show = $('show').value, who = $('who').value, team = $('team').value, weapon = $('weapon').value;
  const picked = show === 'none' ? [] : deaths.filter(d => (who === 'all' || !!d.bot === (who === 'bots')) && (!team || d.team === team) && (!weapon || d.weapon === weapon));
  found = heat(picked, map.size, 2, d => d[show]);
  rows($('worst'), ['Place (x, z)', 'Deaths'], found.cells.slice(0, 8).map(c => [`${c.x} to ${c.x + 2}, ${c.z} to ${c.z + 2}`, c.n]));
  rows($('weapons'), ['Weapon', 'Deaths'], countBy(found.cells.flatMap(c => c.deaths), d => named(d.weapon)));
  const ramp = $('ramp'); ramp.replaceChildren();
  if (found.total) ramp.append(`${places(found.total)}, in a square 1 `, ...HEAT.slice(found.max > 1 ? 0 : -1).map(c => Object.assign(document.createElement('i'), { style: `background:${c}` })), ...(found.max > 1 ? [` ${found.max}`] : []));
  else if (show !== 'none') ramp.append('No deaths written down for this choice yet. They come from matches on this machine, or from npm run map:balance -- ' + map.id + ' 100 4 --deaths');
  draw(); tell();
}
async function open(id) {
  map = mapById(id); eye = ring = pointer = null; deaths = []; $('map').value = map.id; history.replaceState(null, '', '#' + map.id);
  const mine = ++asked; count();
  const got = await fetch(`/api/admin/deaths?map=${map.id}`).then(r => (r.ok ? r.json() : [])).catch(() => []); if (mine !== asked) return;     // another map was chosen meanwhile
  deaths = got; const kept = $('weapon').value;
  $('weapon').replaceChildren(new Option('all', ''), ...countBy(deaths, d => d.weapon).map(([w]) => new Option(named(w), w))); $('weapon').value = deaths.some(d => d.weapon === kept) ? kept : '';
  count();
}
const under = e => { const r = canvas.getBoundingClientRect(); return [map.size.minX + (e.clientX - r.left) / scale, map.size.minZ + (e.clientY - r.top) / scale]; };
canvas.addEventListener('click', e => {
  const at = under(e), again = eye && Math.hypot(at[0] - eye[0], at[1] - eye[1]) * scale < 8;
  eye = again ? null : at; ring = eye && seenFrom(map, eye, { from: floorAt(map, ...eye) }); draw(); tell();
});
canvas.addEventListener('mousemove', e => { pointer = under(e); if (eye) draw(); tell(); });
canvas.addEventListener('mouseleave', () => { pointer = null; draw(); tell(); });
$('map').replaceChildren(...Object.values(MAPS).map(m => new Option(m.name, m.id)));
$('map').addEventListener('change', () => open($('map').value));
for (const id of ['show', 'who', 'team', 'weapon']) $(id).addEventListener('change', count);
addEventListener('resize', draw); addEventListener('hashchange', () => open(location.hash.slice(1)));
open(location.hash.slice(1));
