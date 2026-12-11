import { connect } from './net.js';
import { installDebug } from './debug.js';
import { createRenderer } from './renderer.js';
import { createInterpolator } from './interpolation.js';
import { createInput } from './input.js';
import { createPredictor } from './prediction.js';
import { MAP } from '../../shared/map.js';
import { EYE_HEIGHT, PHASE_RULES, TICK_DT } from '../../shared/constants.js';

const $ = id => document.getElementById(id);
const renderer = createRenderer($('game'));
renderer.buildMap(MAP);
const interp = createInterpolator();
const input = createInput($('game'));
const predictor = createPredictor();
addEventListener('resize', () => renderer.resize());

const S = { conn: null, id: null, team: null, name: null, snap: null, roster: [], phase: 'lobby', connected: false, centerTimer: 0, lastAlive: false, prevPos: null };

function say(text, seconds = 0) {
  $('center').textContent = text;
  clearTimeout(S.centerTimer);
  if (seconds) S.centerTimer = setTimeout(refreshCenter, seconds * 1000);
}
function refreshCenter() { say(S.phase === 'lobby' ? 'Waiting for the host to start the match' : ''); }
function updateTeamButton() {
  const b = $('team-switch'), other = S.team === 'outlaws' ? 'Lawmen' : 'Outlaws';
  b.hidden = S.phase !== 'lobby'; b.textContent = `Switch to ${other} (M)`;
}
function requestTeamSwitch() {
  if (S.phase !== 'lobby' || !S.conn) return;
  S.conn.send({ t: 'team', team: S.team === 'outlaws' ? 'lawmen' : 'outlaws' });
}
const canMove = () => !!S.snap?.me.alive && PHASE_RULES[S.phase].move;

function onSnap(snap) {
  const prevPhase = S.phase, wasAlive = S.lastAlive;
  S.snap = snap; S.phase = snap.phase; S.lastAlive = snap.me.alive;
  interp.push(snap.time * 1000, snap.players, performance.now());
  renderer.syncDynamites(snap.dyn);
  predictor.reconcile(snap.me, snap.ack, { boxes: MAP.boxes, canMove: canMove() });
  S.prevPos = { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z };
  // (re)spawned: look toward the middle of the map
  if (snap.me.alive && (!wasAlive || (prevPhase !== 'freeze' && snap.phase === 'freeze'))) {
    const mine = snap.players.find(p => p.id === S.id); if (mine) input.setLook(mine.yaw, 0);
  }
  if (prevPhase !== snap.phase) { refreshCenter(); updateTeamButton(); }
}

async function join(name) {
  $('join-error').textContent = '';
  try { S.conn = await connect(name); } catch (err) { $('join-error').textContent = err.message; throw err; }
  const c = S.conn;
  Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true });
  try { localStorage.setItem('highnoon-name', c.name); } catch {}
  $('join').hidden = true; $('hud').hidden = false;
  c.on('snap', onSnap);
  c.on('roster', m => { S.roster = m.players; });
  c.on('teamResult', m => {
    if (m.ok) { S.team = m.team; updateTeamButton(); }
    else say(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('close', () => { S.connected = false; say('Disconnected from the server'); });
  refreshCenter(); updateTeamButton();
}

input.onKey((code, isDown) => {
  if (!isDown || !S.connected) return false;
  if (code === 'KeyM') { requestTeamSwitch(); return true; }
  return false;
});

// ---- main loop: fixed 30 Hz input/prediction steps, render every animation frame ----
let last = performance.now(), acc = 0, seq = 0;
function step() {
  const b = predictor.body; S.prevPos = { x: b.x, y: b.y, z: b.z };
  const cmd = { seq: ++seq, ...input.sample() };
  S.conn.send({ t: 'input', ...cmd });
  if (S.snap.me.alive) predictor.apply(cmd, { boxes: MAP.boxes, canMove: canMove() });
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S.connected && S.snap) {
    acc += dt; let steps = 0;
    while (acc >= TICK_DT && steps < 5) { step(); acc -= TICK_DT; steps++; }
    if (steps === 5) acc = 0;
  }
  renderer.syncPlayers(interp.sample(now), S.id);
  const me = S.snap?.me;
  if (me) {
    const b = predictor.body, p = S.prevPos ?? b, f = acc / TICK_DT, look = input.look();
    const alive = me.alive;
    const x = alive ? p.x + (b.x - p.x) * f : me.x, y = alive ? p.y + (b.y - p.y) * f : me.y, z = alive ? p.z + (b.z - p.z) * f : me.z;
    renderer.setCamera(x, y + EYE_HEIGHT, z, alive ? look.yaw : (S.snap.players.find(q => q.id === S.id)?.yaw ?? 0), alive ? look.pitch : 0);
    renderer.setViewModel(alive ? me.current : null);
  } else { const o = MAP.overview; renderer.setCamera(o.pos[0], o.pos[1], o.pos[2], o.yaw, o.pitch); renderer.setViewModel(null); }
  renderer.render(dt);
}
requestAnimationFrame(frame);

$('team-switch').addEventListener('click', requestTeamSwitch);
$('join-btn').addEventListener('click', () => join($('name').value).catch(() => {}));
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('join-btn').click(); });
try { $('name').value = localStorage.getItem('highnoon-name') ?? ''; } catch {}

if (new URLSearchParams(location.search).has('debug')) {
  installDebug({
    state: () => ({
      connected: S.connected, id: S.id, team: S.team, phase: S.phase, me: S.snap?.me ?? null,
      predicted: { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z },
      render: renderer.stats(),
      hud: { health: $('hp').textContent, money: $('money').textContent, ammo: $('ammo').textContent, timer: $('timer').textContent, score: $('score').textContent, center: $('center').textContent },
      buyMenuOpen: false, killFeed: [],
    }),
    join: name => join(name), setOverride: o => input.setOverride(o), key: code => input.press(code), feed: () => {},
  });
}
