import { connect } from './net.js';
import { installDebug } from './debug.js';
import { createRenderer } from './renderer.js';
import { createInterpolator } from './interpolation.js';
import { MAP } from '../../shared/map.js';
import { EYE_HEIGHT } from '../../shared/constants.js';

const $ = id => document.getElementById(id);
const renderer = createRenderer($('game'));
renderer.buildMap(MAP);
const interp = createInterpolator();
addEventListener('resize', () => renderer.resize());
const S = { conn: null, id: null, team: null, name: null, snap: null, roster: [], phase: 'lobby', connected: false, centerTimer: 0, override: null };

function say(text, seconds = 0) {
  $('center').textContent = text;
  clearTimeout(S.centerTimer);
  if (seconds) S.centerTimer = setTimeout(() => refreshCenter(), seconds * 1000);
}
function refreshCenter() {
  say(S.phase === 'lobby' ? 'Waiting for the host to start the match' : '');
}
function updateTeamButton() {
  const b = $('team-switch'), other = S.team === 'outlaws' ? 'Lawmen' : 'Outlaws';
  b.hidden = S.phase !== 'lobby'; b.textContent = `Switch to ${other} (M)`;
}
function requestTeamSwitch() {
  if (S.phase !== 'lobby' || !S.conn) return;
  S.conn.send({ t: 'team', team: S.team === 'outlaws' ? 'lawmen' : 'outlaws' });
}

async function join(name) {
  $('join-error').textContent = '';
  try {
    S.conn = await connect(name);
  } catch (err) { $('join-error').textContent = err.message; throw err; }
  const c = S.conn;
  Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true });
  try { localStorage.setItem('highnoon-name', c.name); } catch {}
  $('join').hidden = true; $('hud').hidden = false;
  c.on('snap', snap => { S.snap = snap; S.phase = snap.phase; interp.push(snap.time * 1000, snap.players, performance.now()); renderer.syncDynamites(snap.dyn); });
  c.on('roster', m => { S.roster = m.players; });
  c.on('teamResult', m => {
    if (m.ok) { S.team = m.team; updateTeamButton(); }
    else say(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('close', () => { S.connected = false; say('Disconnected from the server'); });
  refreshCenter(); updateTeamButton();
  setInterval(() => { updateTeamButton(); }, 500);
}

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastFrame) / 1000); lastFrame = now;
  const list = interp.sample(now);
  renderer.syncPlayers(list, S.id);
  const mine = S.snap?.players.find(p => p.id === S.id), m = S.snap?.me;
  if (m) renderer.setCamera(m.x, m.y + EYE_HEIGHT, m.z, mine?.yaw ?? 0, mine?.pitch ?? 0);
  else { const o = MAP.overview; renderer.setCamera(o.pos[0], o.pos[1], o.pos[2], o.yaw, o.pitch); }
  renderer.render(dt);
}
requestAnimationFrame(frame);

function onKey(code) {
  if (code === 'KeyM') requestTeamSwitch();
}
addEventListener('keydown', e => { if (!$('hud').hidden) onKey(e.code); });
$('team-switch').addEventListener('click', requestTeamSwitch);
$('join-btn').addEventListener('click', () => join($('name').value).catch(() => {}));
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('join-btn').click(); });
try { $('name').value = localStorage.getItem('highnoon-name') ?? ''; } catch {}

if (new URLSearchParams(location.search).has('debug')) {
  installDebug({
    state: () => ({
      connected: S.connected, id: S.id, team: S.team, phase: S.phase, me: S.snap?.me ?? null,
      predicted: null, render: renderer.stats(),
      hud: { health: $('hp').textContent, money: $('money').textContent, ammo: $('ammo').textContent, timer: $('timer').textContent, score: $('score').textContent, center: $('center').textContent },
      buyMenuOpen: false, killFeed: [],
    }),
    join: name => join(name), setOverride: o => { S.override = o; }, key: code => onKey(code), feed: () => {},
  });
}
