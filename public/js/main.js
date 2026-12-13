import { connect } from './net.js';
import { installDebug } from './debug.js';
import { createRenderer } from './renderer.js';
import { createInterpolator } from './interpolation.js';
import { createInput } from './input.js';
import { createPredictor } from './prediction.js';
import { createHud } from './hud.js';
import { createBuyMenu } from './buymenu.js';
import { createAudio } from './audio.js';
import { chooseSpectateTarget, nextTarget } from './spectate.js';
import { MAP } from '../../shared/map.js';
import { EYE_HEIGHT, PHASE_RULES, TEAM_NAMES, TICK_DT } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';

const $ = id => document.getElementById(id);
const renderer = createRenderer($('game'));
renderer.buildMap(MAP);
const interp = createInterpolator();
const input = createInput($('game'));
const predictor = createPredictor();
const hud = createHud();
const audio = createAudio();
const buyMenu = createBuyMenu($('buymenu'), { onBuy: item => S.conn?.send({ t: 'buy', item }) });
addEventListener('resize', () => renderer.resize());

const S = { conn: null, id: null, team: null, name: null, snap: null, roster: [], phase: 'lobby', connected: false, lastAlive: false, prevPos: null, spectateId: null, tabDown: false, cam: [0, 0, 0], stepTimers: new Map() };

const BUY_ERRORS = {
  'no-money': 'Not enough money', 'slot-taken': 'You already carry a primary weapon', 'already-owned': 'You already carry that', 'not-buy-time': 'Buying is only possible during freeze time',
  'not-alive': 'You are dead', 'unknown-item': 'Unknown item',
};
const nameOf = id => S.roster.find(p => p.id === id)?.name ?? '?';

function updateTeamButton() {
  const b = $('team-switch'), other = S.team === 'outlaws' ? 'Lawmen' : 'Outlaws';
  b.hidden = S.phase !== 'lobby'; b.textContent = `Switch to ${other} (M)`;
}
function requestTeamSwitch() {
  if (S.phase !== 'lobby' || !S.conn) return;
  S.conn.send({ t: 'team', team: S.team === 'outlaws' ? 'lawmen' : 'outlaws' });
}
const canMove = () => !!S.snap?.me.alive && PHASE_RULES[S.phase].move;

const dist = p => Math.hypot(p[0] - S.cam[0], p[1] - S.cam[1], p[2] - S.cam[2]);
function handleEvent(e) {
  switch (e.type) {
    case 'phase':
      if (e.phase === 'freeze') hud.center('Buy time! Press B', 3);
      else if (e.phase === 'live') { hud.center('Draw!', 1.5); audio.roundStart(); }
      break;
    case 'roundWon':
      hud.center(`${TEAM_NAMES[e.team]} win the round!${e.reason === 'timeout' ? ' (time ran out)' : ''}`, 4);
      audio.roundEnd(e.team === S.team); break;
    case 'shot': {
      const mine = e.id === S.id;
      let from = e.from;
      if (mine) {
        const yaw = input.look().yaw;     // start own tracers at the gun, lower right of the view
        from = [e.from[0] + Math.cos(yaw) * 0.22, e.from[1] - 0.18, e.from[2] - Math.sin(yaw) * 0.22];
        renderer.muzzleFlash();
      }
      for (const end of e.ends) renderer.tracer(from, end);
      audio.shot(e.weapon, mine ? 0 : dist(e.from));
      break;
    }
    case 'throw': audio.shot('dynamite', 0); break;
    case 'hit':
      if (e.attacker === S.id) { hud.hitMarker(); audio.hit(e.headshot); }
      break;
    case 'explode': renderer.explosion(e.pos); audio.explosion(dist(e.pos)); break;
    case 'reload': if (e.id === S.id) audio.reload(); break;
    case 'matchWon':
      hud.center(`${TEAM_NAMES[e.team].toUpperCase()} WIN THE MATCH`, 8); break;
    case 'kill':
      hud.addKill(`${nameOf(e.killer)} [${WEAPONS[e.weapon]?.name ?? e.weapon}] ${nameOf(e.victim)}${e.headshot ? ' ✶' : ''}`);
      if (e.victim === S.id) hud.center('You are dead – next round soon', 3);
      break;
    default: break;
  }
}

function onSnap(snap) {
  const prevPhase = S.phase, wasAlive = S.lastAlive;
  S.snap = snap; S.phase = snap.phase; S.lastAlive = snap.me.alive;
  interp.push(snap.time * 1000, snap.players, performance.now());
  renderer.syncDynamites(snap.dyn);
  const corr = predictor.reconcile(snap.me, snap.ack, { boxes: MAP.boxes, canMove: canMove() });
  // Keep the camera interpolation continuous: shift the previous position by the correction; only snap on teleports (respawn, big error).
  if (S.prevPos && Math.hypot(corr.dx, corr.dy, corr.dz) < 1 && snap.me.alive && wasAlive) { S.prevPos.x += corr.dx; S.prevPos.y += corr.dy; S.prevPos.z += corr.dz; }
  else S.prevPos = { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z };
  if (snap.me.alive && (!wasAlive || (prevPhase !== 'freeze' && snap.phase === 'freeze'))) {
    const mine = snap.players.find(p => p.id === S.id); if (mine) input.setLook(mine.yaw, 0);   // face the middle of the map
  }
  if (prevPhase !== snap.phase) {
    hud.setBaseMessage(snap.phase === 'lobby' ? 'Waiting for the host to start the match' : '');
    updateTeamButton();
    if (snap.phase === 'freeze' && snap.me.alive) buyMenu.open();
  }
  buyMenu.update(snap.me.money, snap.phase, Object.keys(snap.me.weapons));
  for (const e of snap.ev) handleEvent(e);
}

async function join(name) {
  audio.unlock();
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
    else hud.center(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('buyResult', m => { if (!m.ok) hud.center(BUY_ERRORS[m.reason] ?? 'Cannot buy that', 2); });
  c.on('close', () => { S.connected = false; hud.center('Disconnected from the server'); });
  hud.setBaseMessage('Waiting for the host to start the match'); updateTeamButton();
}

input.onKey((code, isDown) => {
  if (!S.connected) return false;
  if (code === 'Tab') { S.tabDown = isDown; return isDown; }
  if (!isDown) return false;
  const digit = /^Digit(\d)$/.exec(code);
  if (digit && buyMenu.handleDigit(Number(digit[1]))) return true;
  if (code === 'KeyM') { requestTeamSwitch(); return true; }
  if (code === 'KeyB') {
    if (S.phase === 'freeze' && S.snap?.me.alive) buyMenu.toggle(); else hud.center('Buying is only possible during freeze time', 2);
    return true;
  }
  return false;
});
$('game').addEventListener('click', () => {
  if (S.snap && !S.snap.me.alive && S.phase !== 'lobby') S.spectateId = nextTarget(S.snap.players, S.team, S.id, S.spectateId);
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
  const others = interp.sample(now);
  const me = S.snap?.me;
  const watching = me && !me.alive && S.phase !== 'lobby' ? chooseSpectateTarget(S.snap.players, S.team, S.id, S.spectateId) : null;
  S.spectateId = watching;
  renderer.syncPlayers(others, S.id, watching);
  let spectating = '';
  if (me && me.alive) {
    const b = predictor.body, p = S.prevPos ?? b, f = acc / TICK_DT, look = input.look();
    S.cam = [p.x + (b.x - p.x) * f, p.y + (b.y - p.y) * f + EYE_HEIGHT, p.z + (b.z - p.z) * f];
    renderer.setCamera(S.cam[0], S.cam[1], S.cam[2], look.yaw, look.pitch);
    renderer.setViewModel(me.current);
  } else {
    renderer.setViewModel(null);
    const t = watching != null ? others.get(watching) : null;
    if (t) { S.cam = [t.x, t.y + EYE_HEIGHT, t.z]; renderer.setCamera(t.x, t.y + EYE_HEIGHT, t.z, t.yaw, t.pitch); spectating = `Spectating ${nameOf(watching)} – click for next`; }
    else {
      const o = MAP.overview; renderer.setCamera(o.pos[0], o.pos[1], o.pos[2], o.yaw, o.pitch);
      if (me && S.phase !== 'lobby') spectating = 'Waiting for the next round';
    }
  }
  if (me) {
    // footsteps: remote players that are walking, plus ourselves
    const walkers = [...others].filter(([id, q]) => id !== S.id && q.alive && q.moving).map(([id, q]) => [id, dist([q.x, q.y + 1, q.z])]);
    if (me.alive && predictor.body.onGround && Math.hypot(predictor.body.vx, predictor.body.vz) > 0.5) walkers.push([S.id, 0]);
    for (const [id, d] of walkers) {
      const left = (S.stepTimers.get(id) ?? 0) - dt;
      if (left <= 0) { audio.footstep(d); S.stepTimers.set(id, 0.4); } else S.stepTimers.set(id, left);
    }
    hud.update({ alive: me.alive, hp: me.hp, current: me.current, weapons: me.weapons, money: me.money, phase: S.phase, timeLeft: S.snap.timeLeft, score: S.snap.score, reloading: me.reloading });
    hud.setSpectating(spectating);
    hud.showScoreboard(S.tabDown, S.roster, S.snap.score);
  }
  renderer.render(dt);
}
requestAnimationFrame(frame);

$('team-switch').addEventListener('click', requestTeamSwitch);
addEventListener('beforeunload', e => { if (S.connected) { e.preventDefault(); e.returnValue = ''; } });   // Ctrl+W / reload mid-match asks first
$('join-btn').addEventListener('click', () => join($('name').value).catch(() => {}));
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('join-btn').click(); });
try { $('name').value = localStorage.getItem('highnoon-name') ?? ''; } catch {}

if (new URLSearchParams(location.search).has('debug')) {
  installDebug({
    state: () => ({
      connected: S.connected, id: S.id, team: S.team, phase: S.phase, me: S.snap?.me ?? null,
      predicted: { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z },
      render: renderer.stats(),
      hud: { health: $('hp').textContent, money: $('money').textContent, ammo: $('ammo').textContent, timer: $('timer').textContent, score: $('score').textContent, center: $('center').textContent, spectating: $('spectating').textContent },
      buyMenuOpen: buyMenu.isOpen(), killFeed: hud.killFeedLines(),
    }),
    join: name => join(name), setOverride: o => input.setOverride(o), key: code => input.press(code), feed: events => events.forEach(handleEvent),
  });
}
