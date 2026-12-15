import { standingBoxes } from '../../shared/standing.js';
import { connect } from './net.js';
import { installDebug } from './debug.js';
import { createRenderer } from './renderer.js';
import { LEVELS, createAutoQuality, createPacer, preset } from './quality.js';
import { createStepper } from './stepper.js';
import { createInterpolator } from './interpolation.js';
import { createInput } from './input.js';
import { createPredictor } from './prediction.js';
import { createHud } from './hud.js';
import { createBuyMenu } from './buymenu.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { createMinimap } from './minimap.js';
import { createEndScreen, createSettings, keyRemap } from './overlays.js';
import { createFreeCam } from './freecam.js';
import { createLookPicker } from './lookpicker.js';
import { createCalls, SHOUTS } from './calls.js';
import { createTips } from './tips.js';
import { chooseSpectateTarget, nextTarget } from './spectate.js';
import { deathRecap, hitAngle, musicFor, nextSlot, roundText, streakText, surfaceNormal, throwPreview, timeOfDay } from './logic.js';
import { createRecoil } from './recoil.js';
import { aimFriction, isTouchMode, needsHomeScreen, touchText } from './touch.js';
import { createTouchControls } from './touch-controls.js';
import { prompts } from './prompts.js';
import { announce, locate, lowHealth, materialAt, nearMiss } from './soundscape.js';
import { mapById } from '../../shared/maps.js';
import { siteNames } from '../../shared/sites.js';
import { COMBO_LINES } from '../../shared/combos.js';
import { yawToward } from '../../shared/physics.js';
import { EYE_HEIGHT, HORSE_SEAT, HORSE_SMOKE_LINE, PHASE_RULES, SMOKE_LINE, TICK_DT, WALK_SPEED } from '../../shared/constants.js';
import { moveSpread, WEAPONS } from '../../shared/weapons.js';

const $ = id => document.getElementById(id);
const TOUCH = isTouchMode(location.search, matchMedia('(pointer: coarse)').matches);      // a phone or tablet
document.body.classList.toggle('touch', TOUCH);
$('homescreen').hidden = !needsHomeScreen(navigator.userAgent, navigator.standalone || matchMedia('(display-mode: standalone)').matches);
const renderer = createRenderer($('game'));
let level = mapById('gulch');
let walls = level.boxes;                                   // what can be bumped into: the map without the kegs that have blown                                   // the map in play; the server says which
renderer.buildMap(level);
const interp = createInterpolator();
const input = createInput($('game'), { touch: TOUCH });
const predictor = createPredictor();
const hud = createHud(TOUCH ? { say: touchText } : {});
const audio = createAudio();
audio.setAmbient(level.ambient);
const music = createMusic(audio.context);
let minimap = createMinimap($('minimap'), level);
const endScreen = createEndScreen($('endscreen'), { touch: TOUCH });
const freecam = createFreeCam();
const recoil = createRecoil();
const lookPicker = createLookPicker($('look'));
const calls = createCalls({ menu: $('shouts'), chat: $('chat'), guide: $('guide'), touch: TOUCH, onPick: n => input.press(`Digit${n}`) });
const tips = createTips($('tip'), { touch: TOUCH });
// An open shop frees the mouse for clicking, and takes it back when it closes.
const buyMenu = createBuyMenu($('buymenu'), {
  onBuy: item => S.conn?.send({ t: 'buy', item }),
  onOpenChange: open => {
    $('hud').classList.toggle('shopping', open);
    if (open && input.locked()) { S.relock = true; input.unlock(); }
    else if (!open && S.relock) { S.relock = false; input.lock(); }
  },
});
// Graphics: the setting picks a preset; 'auto' starts as high as the device usually manages and steps down if it stutters.
let qualityFromUrl = new URLSearchParams(location.search).get('quality'), savedQuality = null;    // ?quality=high: for measuring and testing
const newAuto = () => createAutoQuality(TOUCH ? 'medium' : 'high');
let auto = newAuto(), chosenQuality = null, fpsCap = 0;
function applyGraphics(v) {
  savedQuality ??= v.quality;
  if (v.quality !== savedQuality || !LEVELS.includes(qualityFromUrl)) qualityFromUrl = null;      // the menu has the last word
  const chosen = qualityFromUrl ?? v.quality;
  if (chosen !== chosenQuality) { chosenQuality = chosen; auto = newAuto(); }
  if (v.fpsCap !== fpsCap) { fpsCap = v.fpsCap; auto.setCap(fpsCap); }
  const p = preset(chosen === 'auto' ? auto.level() : chosen, { touch: TOUCH, dpr: window.devicePixelRatio || 1 });
  renderer.setResolution(p.ratio); renderer.setFancy(p.fancy); renderer.setPost(p.post && v.post);
}
let hudFromUrl = new URLSearchParams(location.search).get('hud');
const settings = createSettings($('settings'), {
  touch: TOUCH,
  onChange: v => {
    input.setTouchSensitivity(v.touchSens); $('touch').style.setProperty('--touch-scale', v.touchSize);
    input.setSensitivity(v.sensitivity); audio.setVolume(v.sfx); audio.setAnnouncer(v.announcer); music.setVolume(v.music); applyGraphics(v);
    input.setBindings(keyRemap(v.keys)); $('fps').hidden = !v.fps;
    renderer.setFov(v.fov); renderer.setCalm(v.calm);
    hud.setStyle(hudFromUrl ?? v.hud); hudFromUrl = null;                 // the address picks the look once; after that the settings do
  },
  onResume: () => input.lock(),
});
addEventListener('resize', () => renderer.resize());

const S = {
  conn: null, id: null, team: null, name: null, snap: null, roster: [], phase: 'lobby', connected: false, lastAlive: false,
  prevPos: null, spectateId: null, lastLook: { yaw: 0, pitch: 0 }, camYaw: 0, tabDown: false, cam: [0, 0, 0], stepTimers: new Map(), flashUntil: 0, fuseTimer: 0, lastSnapAt: 0, matchWinner: null, streak: 0, lastKillAt: -1e9, pings: new Map(),
};

const WARMUP_TEXT = 'Warm-up – waiting for the host (B: free guns)';
const BUY_ERRORS = {
  'no-money': 'Not enough money', 'slot-taken': 'You already carry one of that kind', 'already-owned': 'You already carry that',
  'not-buy-time': 'Buying is only possible during buy time and warm-up', 'not-alive': 'You are dead', 'unknown-item': 'Unknown item', 'in-duel': 'Not during a duel',
};
const nameOf = id => S.roster.find(p => p.id === id)?.name ?? '?';
const weaponName = id => ({ bomb: 'Dynamite bundle', keg: 'Powder keg', gatling: 'Gatling gun', train: 'Train', horse: 'Horse' }[id] ?? WEAPONS[id]?.name ?? id);
const dist = p => Math.hypot(p[0] - S.cam[0], p[1] - S.cam[1], p[2] - S.cam[2]);
const heard = p => locate(S.camYaw, S.cam, p);      // which side a sound comes from
// The sound of something a player does: at their place, or right here if it is you.
function soundAt(id, play) {
  if (id === S.id) { play(0); return; }
  const p = S.snap?.players.find(q => q.id === id);
  if (p) play(dist([p.x, p.y + 1.6, p.z]), heard([p.x, p.y + 1.6, p.z]));
}
function useMap(id) {
  if (id === level.id) return;
  level = mapById(id); walls = level.boxes;
  renderer.buildMap(level); minimap = createMinimap($('minimap'), level); audio.setAmbient(level.ambient); freecam.setBounds(level.size);
  S.pings.clear();
}
function announcerView() {
  const players = S.snap?.players ?? [];
  return { team: S.team, myId: S.id, phase: S.phase, teams: new Map(players.map(p => [p.id, p.team])), alive: new Set(players.filter(p => p.alive).map(p => p.id)) };
}
const updateMusic = () => music.play(musicFor(S.connected ? S.phase : 'menu', S.matchWinner === S.team));

function updateTeamButton() {
  renderer.setSleeve(S.team);
  const b = $('team-switch'), other = S.team === 'outlaws' ? 'Lawmen' : 'Outlaws';
  b.hidden = S.phase !== 'lobby'; b.textContent = `Switch to ${other}${TOUCH ? '' : ' (M)'}`;
}
function requestTeamSwitch() {
  if (S.phase !== 'lobby' || !S.conn) return;
  S.conn.send({ t: 'team', team: S.team === 'outlaws' ? 'lawmen' : 'outlaws' });
}
const dueling = () => !!S.snap?.duel && (S.snap.duel.a === S.id || S.snap.duel.b === S.id);
const canMove = () => !!S.snap?.me.alive && !S.snap.paused && PHASE_RULES[S.phase].move && !S.snap.me.roped && !S.snap.me.trapped && !S.snap.me.gatling && !dueling();
// C aims any gun; the right mouse button does too, except on the revolver, where it fans the hammer.
function aiming() {
  const me = S.snap?.me;
  if (!me?.alive || me.reloading || me.drinking || !WEAPONS[me.current] || WEAPONS[me.current].kind !== 'hitscan') return false;
  return input.aimKey() || (!WEAPONS[me.current].fan && input.aiming());
}
const canFly = () => !!S.snap && !S.snap.me.alive && S.phase !== 'lobby' && S.snap.deadCam;

function handleEvent(e) {
  const line = announce(e, announcerView()); if (line) audio.say(line);
  switch (e.type) {
    case 'matchStart': endScreen.hide(); break;
    case 'ping': S.pings.set(e.id, { pos: e.pos, until: performance.now() + 5000 }); renderer.ping(e.id, e.pos); audio.ping(); break;
    case 'shout': {
      const text = SHOUTS[e.n - 1];
      calls.line(e.id === S.id ? 'You' : nameOf(e.id), text); renderer.say(e.id, text); audio.shout(e.n);
      break;
    }
    case 'smoke':
      if (e.horse !== undefined) { calls.line('Gaul', `🚬 ${HORSE_SMOKE_LINE}`); renderer.horseSmoke(e.horse, HORSE_SMOKE_LINE); audio.smoke(HORSE_SMOKE_LINE); break; }
      calls.line(e.id === S.id ? 'You' : nameOf(e.id), `🚬 ${SMOKE_LINE}`); renderer.say(e.id, SMOKE_LINE); renderer.smoke(e.id, e.id === S.id); audio.smoke(SMOKE_LINE);
      break;
    case 'combo': hud.combo(COMBO_LINES[e.combo]); break;
    case 'puff': renderer.smoke(e.id, false); break;             // the other side's cigarette: smoke, but not a word
    case 'cough': renderer.cough(e.id, COMBO_LINES.smokersCough); soundAt(e.id, audio.cough); break;
    case 'flame': renderer.flame(e.id, e.id === S.id); soundAt(e.id, audio.flame); break;
    case 'hiss': renderer.hiss(e.pos, 3); audio.hiss(dist(e.pos), heard(e.pos)); break;
    case 'reveal': renderer.reveal(e.id, e.seconds); break;
    case 'flash': S.flashUntil = performance.now() + e.seconds * 1000; break;
    case 'phase':
      if (e.phase === 'freeze') { hud.center(S.team === 'outlaws' ? 'Buy time! Then plant the dynamite' : `Buy time! Then guard ${siteNames(level)}`, 4); hud.setDeathInfo(''); endScreen.hide(); }
      else if (e.phase === 'live') { hud.center('Draw!', 1.5); audio.roundStart(); }
      break;
    case 'roundWon':
      hud.center(roundText(e.reason, e.team), 4);
      audio.roundEnd(e.team === S.team); break;
    case 'matchWon':
      S.matchWinner = e.team; hud.center('', 0);
      endScreen.show(e.team, S.snap.score, S.roster, S.id, e.awards); input.unlock(); updateMusic(); break;
    case 'planted': hud.center(`The dynamite is planted${e.name ? ` at the ${e.name}` : ''}!`, 3); audio.planted(); S.fuseTimer = 1; break;
    case 'defused': hud.center('Dynamite defused!', 3); audio.defused(); break;
    case 'bombExplode': renderer.bigExplosion(e.pos); audio.bigExplosion(); break;
    case 'shot': {
      const mine = e.id === S.id;
      const first = e.ends[0] ?? e.from, len = Math.hypot(first[0] - e.from[0], first[1] - e.from[1], first[2] - e.from[2]) || 1;
      let from = e.from;
      const gatling = e.weapon === 'gatling';
      if (gatling) {                             // out of the barrels of the gun, not out of the gunner's eye
        from = [0, 1, 2].map(i => e.from[i] + (first[i] - e.from[i]) / len * 1.6 - (i === 1 ? 0.42 : 0));
        renderer.gatlingShot(e.id); renderer.flashAt(from);
      } else if (mine) {
        const yaw = input.look().yaw;     // start own tracers at the gun, lower right of the view
        from = [e.from[0] + Math.cos(yaw) * 0.22, e.from[1] - 0.18, e.from[2] - Math.sin(yaw) * 0.22];
        renderer.muzzleFlash(!!WEAPONS[e.weapon]?.silent);
        recoil.shot(e.weapon, { aim: aiming(), fan: input.aiming() && !!WEAPONS[e.weapon]?.fan });
      } else if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) {
        renderer.flashAt([0, 1, 2].map(i => e.from[i] + (first[i] - e.from[i]) / len * 0.7 - (i === 1 ? 0.35 : 0)), WEAPONS[e.weapon]?.smoke);
      }
      const unseen = !mine && !!WEAPONS[e.weapon]?.silent;     // an arrow from somebody else gives nothing away
      if (e.weapon !== 'knife' && !unseen) e.ends.forEach((end, i) => {
        renderer.tracer(from, end);
        const normal = surfaceNormal(end, walls); if (normal) renderer.bulletHole(end, normal);
        const material = i < 3 && materialAt(end, walls); if (material) audio.impact(material, dist(end), heard(end));   // a few pellets are enough to hear
      });
      audio.shot(e.weapon, mine ? 0 : dist(e.from), mine ? undefined : heard(e.from));
      if (!mine && e.weapon !== 'knife' && !unseen && S.snap?.me.alive) {
        const close = e.ends.map(end => nearMiss(e.from, end, S.cam)).find(Boolean);
        if (close) audio.whiz(heard(close.point));
      }
      break;
    }
    case 'throw': audio.shot('dynamite', 0); break;
    case 'cloud': audio.cloud(e.kind, dist(e.pos), heard(e.pos)); break;
    case 'trapSet': audio.trap(false, dist(e.pos), heard(e.pos)); break;
    case 'trapSprung':
      audio.trap(true, dist(e.pos), heard(e.pos));
      if (e.target === S.id) hud.center('Caught in a bear trap!', 2.5);
      break;
    case 'hit':
      if (e.attacker === S.id) { hud.hitMarker(e.damage, e.headshot); audio.hit(e.headshot); }
      if (e.target === S.id) {
        const angle = e.from ? hitAngle(input.look().yaw, predictor.body, e.from) : null;
        hud.damaged(e.damage, angle); renderer.shake(0.35); audio.pain();
      }
      break;
    case 'explode': renderer.explosion(e.pos); audio.explosion(dist(e.pos), heard(e.pos)); renderer.shake(Math.max(0, 0.8 - dist(e.pos) / 20)); break;
    case 'reload': if (e.id === S.id) audio.reload(); else renderer.noteReload(e.id); break;
    case 'kill': {
      if (e.headshot) { renderer.noteHeadshot(e.victim); if (e.killer === S.id) audio.ding(); }
      if (e.killer === S.id && e.victim !== S.id) {
        const now = performance.now();
        S.streak = now - S.lastKillAt < 6000 ? S.streak + 1 : 1; S.lastKillAt = now;
        hud.killMark(streakText(S.streak)); if (S.streak > 1) audio.fanfare();
      }
      const killer = e.killer === null ? '' : nameOf(e.killer);
      hud.addKill(`${killer} [${weaponName(e.weapon)}] ${nameOf(e.victim)}${e.headshot ? ' ✶' : ''}`.trim());
      if (e.victim === S.id) {
        const recap = deathRecap(e, e.killer === null ? null : killer, weaponName(e.weapon));
        if (S.phase === 'lobby') hud.center(`${recap} – back in the fight!`, 3);
        else { hud.center('You are dead – next round soon', 3); hud.setDeathInfo(recap); }
      }
      break;
    }
    case 'showdown':
      hud.center(e.ids.includes(S.id) ? 'SHOWDOWN! Hold your fire…' : `SHOWDOWN: ${nameOf(e.ids[0])} vs ${nameOf(e.ids[1])}`, 3); audio.bell(); break;
    case 'draw': hud.center('DRAW!', 1.5); audio.whistle(); break;
    case 'sidesSwapped': hud.center('Half-time: the sides are swapped and the money is reset', 5); break;
    case 'moved': if (e.id === S.id) hud.center('You changed sides, so that the phones are split evenly', 4); break;
    case 'wanted': hud.poster(e.id === S.id ? 'YOU' : nameOf(e.id), e.amount); audio.whistle(); break;
    case 'bounty': hud.addKill(`★ ${nameOf(e.id)} collects the $${e.amount} bounty on ${nameOf(e.target)}`); if (e.id === S.id) audio.coins(); break;
    case 'drink': if (e.id === S.id) audio.gulp(); break;
    case 'pickup': if (e.id === S.id) audio.reload(); break;
    case 'trainWhistle': {
      const mouth = [-e.dir * (level.train.span?.[1] ?? 40), 2, level.train.z];       // where it comes out of the rock
      audio.steam(dist(mouth), heard(mouth));
      if (S.snap?.me.alive && Math.abs(predictor.body.z - level.train.z) < 5) hud.center('🚂 Train! Get off the rails!', 2.5);     // the others only hear it
      break;
    }
    case 'lasso':
      renderer.lasso(e.id, e.target, e.end, S.id); audio.shot('knife', dist(e.end), e.id === S.id ? undefined : heard(e.end));
      if (e.target === S.id) hud.center(`${nameOf(e.id)} has lassoed you!`, 1.5);
      break;
    case 'challenge':
      if (e.to === S.id) { hud.center(`${nameOf(e.from)} challenges you to a duel – press G`, 6); audio.bell(); }
      else if (e.from === S.id) hud.center(`You challenged ${nameOf(e.to)} to a duel…`, 3);
      break;
    case 'duel': {
      if (e.a !== S.id && e.b !== S.id) { hud.addKill(`⚔ ${nameOf(e.a)} and ${nameOf(e.b)} step into the street`); break; }
      const me = S.snap.players.find(p => p.id === S.id), other = S.snap.players.find(p => p.id === (e.a === S.id ? e.b : e.a));
      if (me && other) input.setLook(yawToward(me.x, me.z, other.x, other.z), 0);
      hud.center('Stand ready… do not shoot before DRAW!', 4); audio.bell();
      break;
    }
    case 'duelDraw': if (e.a === S.id || e.b === S.id) { hud.center('DRAW!', 1.5); audio.whistle(); } break;
    case 'duelOver':
      if (e.reason === 'early') { hud.addKill(`⚔ ${nameOf(e.loser)} fired too early`); if (e.loser === S.id) hud.center('Too early! You lose the duel', 3); }
      else if (e.winner !== null && e.loser !== null) { hud.addKill(`⚔ ${nameOf(e.winner)} wins the duel against ${nameOf(e.loser)}`); if (e.winner === S.id) { hud.center('You win the duel!', 3); audio.fanfare(); } }
      break;
    case 'keg': renderer.explosion(e.pos); audio.explosion(dist(e.pos), heard(e.pos)); renderer.shake(Math.max(0, 0.7 - dist(e.pos) / 20)); break;
    default: break;
  }
}

function onSnap(snap) {
  const prevPhase = S.phase, wasAlive = S.lastAlive, prevTeam = S.team;
  S.snap = snap; S.phase = snap.phase; S.lastAlive = snap.me.alive; S.team = snap.me.team; S.lastSnapAt = performance.now();
  interp.push(snap.time * 1000, snap.players, performance.now());
  useMap(snap.map);
  renderer.syncDynamites(snap.dyn); renderer.syncClouds(snap.clouds); renderer.syncTraps(snap.traps); renderer.syncDrops(snap.drops); renderer.setTrain(snap.train); renderer.setSignal(snap.signal);
  renderer.setKegs(snap.kegs); walls = standingBoxes(level.boxes, snap.kegs);
  $('game').classList.toggle('showdown', !!snap.showdown);
  const corr = predictor.reconcile(snap.me, snap.ack, { boxes: walls, canMove: canMove() });
  // Keep the camera interpolation continuous: shift the previous position by the correction; only snap on teleports (respawn, big error).
  if (S.prevPos && Math.hypot(corr.dx, corr.dy, corr.dz) < 1 && snap.me.alive && wasAlive) { S.prevPos.x += corr.dx; S.prevPos.y += corr.dy; S.prevPos.z += corr.dz; }
  else S.prevPos = { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z };
  if (snap.me.alive && (!wasAlive || (prevPhase !== 'freeze' && snap.phase === 'freeze'))) {
    const mine = snap.players.find(p => p.id === S.id); if (mine) input.setLook(mine.yaw, 0);   // face the middle of the map
    hud.setDeathInfo('');
  }
  buyMenu.update(snap.me.money, snap.phase, [...Object.keys(snap.me.weapons), ...(snap.me.whiskey ? ['whiskey'] : []), ...(snap.me.lasso ? ['lasso'] : [])]);     // first, so the shop knows the phase before it opens
  if (prevPhase !== snap.phase) {
    if (snap.phase === 'freeze' || snap.phase === 'lobby') { renderer.clearRound(); S.pings.clear(); }
    renderer.setTimeOfDay(timeOfDay(snap.phase === 'lobby' ? 0 : snap.round));
    hud.setBaseMessage(snap.phase === 'lobby' ? WARMUP_TEXT : '');
    if (snap.phase === 'lobby') { hud.center(WARMUP_TEXT); hud.setDeathInfo(''); }     // drop any leftover round message
    updateTeamButton();
    if (snap.phase === 'freeze' && snap.me.alive) buyMenu.open();
    updateMusic();
  }
  if (prevTeam !== S.team) updateTeamButton();     // the host moved or shuffled us
  for (const e of snap.ev) handleEvent(e);
}

let joining = false;
async function join(name) {
  if (joining || S.connected) return;           // a double click must not make two cowboys
  joining = true;
  audio.unlock(); music.unlock();
  // A phone plays full screen and sideways, where the browser allows it (an iPhone does not).
  if (TOUCH) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  $('join-error').textContent = '';
  try { S.conn = await connect(name, lookPicker.value(), { touch: TOUCH }); }
  catch (err) { $('join-error').textContent = err.message; throw err; }
  finally { joining = false; }
  S.typedName = name;
  const c = S.conn;
  Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true, lastSnapAt: performance.now() });
  try { localStorage.setItem('highnoon-name', name.trim() || c.name); } catch {}     // what was typed, without any "(2)"
  $('join').hidden = true; $('hud').hidden = false;
  listen(c);
  hud.setBaseMessage(WARMUP_TEXT); updateTeamButton(); updateMusic();
}

// Everything a connection tells us. Used for the first one and for each one after a drop.
function listen(c) {
  c.on('snap', onSnap);
  c.on('roster', m => { S.roster = m.players; });
  c.on('teamResult', m => {
    if (m.ok) { S.team = m.team; updateTeamButton(); }
    else hud.center(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('buyResult', m => { if (!m.ok) hud.center(BUY_ERRORS[m.reason] ?? 'Cannot buy that', 2); });
  c.on('close', ev => { S.connected = false; $('netwarn').hidden = false; if (ev.code === 4000) giveUp('The host sent you away from this match.'); else reconnect(); });
}
// A dropped connection (Wi-Fi, a locked phone) is answered with new tries: the server knows this browser by its token and gives
// back the team and the money. Only a kick, or several minutes of silence, ends it.
let tries = null;
const later = ms => new Promise(r => setTimeout(r, ms));
function giveUp(text) { tries = Infinity; $('netwarn').hidden = false; $('netwarn').textContent = text; }
async function reconnect() {
  if (tries !== null) return;
  tries = 0;
  $('netwarn').textContent = 'Connection lost – trying to get back…';
  while (tries < RECONNECT_TRIES) {
    await later(Math.min(500 * 2 ** tries, 4000)); tries++;
    try {
      const c = await connect(S.typedName ?? S.name, lookPicker.value(), { touch: TOUCH });
      S.conn = c; Object.assign(S, { id: c.id, team: c.team, name: c.name, connected: true, lastSnapAt: performance.now(), snap: null });
      listen(c); tries = null; $('netwarn').hidden = true; return;
    } catch (err) { if (err.reason === 'kicked') return giveUp(err.message); }
  }
  giveUp(TOUCH ? 'Connection lost – tap to rejoin' : 'Connection lost – press F5 to rejoin');
}
const RECONNECT_TRIES = 40;

input.onKey((code, isDown) => {
  if (!S.connected) return false;
  if (code === 'Tab') { S.tabDown = isDown; return isDown; }
  if (!isDown) return false;
  const digit = /^Digit(\d)$/.exec(code);
  if (digit && calls.menuOpen() && Number(digit[1]) >= 1 && Number(digit[1]) <= SHOUTS.length) {
    S.conn.send({ t: 'shout', n: Number(digit[1]) }); calls.closeMenu(); return true;
  }
  if (digit && buyMenu.handleDigit(Number(digit[1]))) return true;
  // The Esc that released the mouse opened the panel; only a later one closes it.
  if (code === 'Escape' && settings.isOpen() && performance.now() - settingsOpenedAt > 250) { settings.close(); return true; }
  if (code === 'Escape' && buyMenu.isOpen()) { buyMenu.close(); return true; }
  if (code === 'Escape' && calls.guideOpen()) { calls.closeGuide(); return true; }
  if (code === 'Escape' && calls.menuOpen()) { calls.closeMenu(); return true; }
  if (endScreen.isOpen() && (code === 'Enter' || code === 'Escape' || code === 'Space')) { endScreen.hide(); return true; }
  if (code === 'KeyM') { requestTeamSwitch(); return true; }
  // KeyY as well: on a German keyboard the key labelled Z sits there.
  if (code === 'KeyZ' || code === 'KeyY') { if (S.snap?.me.alive) S.conn.send({ t: 'smoke' }); return true; }
  if (code === 'KeyT' || code === 'MouseMiddle') { if (S.snap?.me.alive) S.conn.send({ t: 'ping' }); return true; }
  if (code === 'KeyV') { if (S.snap?.me.alive) calls.toggleMenu(); return true; }
  if (code === 'KeyH') { calls.toggleGuide(); return true; }
  if (code === 'F9') { settings.set('fps', !settings.values().fps); return true; }
  if (code === 'F8') { const next = hud.nextStyle(); settings.set('hud', next); hud.center(`HUD: ${next}`, 1.5); return true; }
  if (code === 'KeyG') { if (S.snap?.me.alive && S.phase === 'lobby') S.conn.send({ t: 'duel' }); else hud.center('Duels are for the warm-up', 2); return true; }
  if (code === 'KeyX') { if (S.snap?.me.alive) { if (S.snap.me.lasso) S.conn.send({ t: 'lasso' }); else hud.center('No lasso – buy one with B', 2); } return true; }
  if (code === 'KeyF' && canFly()) { freecam.toggle(S.cam); return true; }
  if (code === 'KeyO') { settings.toggle(); if (settings.isOpen()) input.unlock(); else input.lock(); return true; }
  if (code === 'KeyB') {
    if ((S.phase === 'freeze' || S.phase === 'lobby') && S.snap?.me.alive) buyMenu.toggle(); else hud.center(BUY_ERRORS['not-buy-time'], 2);
    return true;
  }
  return false;
});
// Quick notches step on from the slot just asked for, not from the (delayed) server answer.
let wanted = { slot: 0, until: 0 };
input.onWheel(dir => {
  const me = S.snap?.me; if (!me?.alive) return;
  const current = performance.now() < wanted.until ? Object.keys(me.weapons).find(id => WEAPONS[id].slot === wanted.slot) ?? me.current : me.current;
  wanted = { slot: nextSlot(me.weapons, current, dir), until: performance.now() + 400 };
  input.selectSlot(wanted.slot);
});
// Releasing the mouse with Esc opens the settings; capturing it again closes them.
let wasLocked = false, settingsOpenedAt = 0;
document.addEventListener('pointerlockchange', () => {
  if (input.locked()) settings.close(); else if (wasLocked && S.connected && !endScreen.isOpen() && !buyMenu.isOpen() && !S.relock) { settings.open(); settingsOpenedAt = performance.now(); }
  wasLocked = input.locked();
});
const spectateNext = () => { if (S.snap && !S.snap.me.alive && S.phase !== 'lobby') S.spectateId = nextTarget(S.snap.players, S.team, S.id, S.spectateId); };
$('game').addEventListener('click', spectateNext);
// Aim assist on a phone: the view slows on an enemy in the crosshair.
let frames = 0, frictionAt = { frame: -1, value: 1 };      // a swipe can send several moves a frame: one answer per frame is enough
function friction() {
  if (frictionAt.frame === frames) return frictionAt.value;
  frictionAt = { frame: frames, value: frictionNow() };
  return frictionAt.value;
}
function frictionNow() {
  if (!settings.values().assist || !S.snap?.me.alive) return 1;
  const teams = new Map(S.snap.players.map(p => [p.id, p.team])), look = input.look();
  const enemies = [...interp.sample(performance.now())].filter(([id]) => id !== S.id && teams.get(id) !== S.team).map(([, p]) => p);
  return aimFriction(S.cam, look.yaw, look.pitch, enemies, walls);
}
const controls = TOUCH ? createTouchControls($('touch'), { input, slots: $('weapons'), onTap: spectateNext, friction }) : null;
if (TOUCH) {
  document.addEventListener('visibilitychange', () => { if (document.hidden) controls.release(); });
  // A locked phone drops the connection; the server knows this browser again after a reload.
  $('netwarn').addEventListener('click', () => { if (tries === Infinity) location.reload(); });
}
// Browsers only allow sound after a first click or key press: start the menu music then.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { audio.unlock(); music.unlock(); updateMusic(); }, { once: true });
// A phone call or a locked screen stops all sound on a phone; the next tap brings it back.
if (TOUCH) addEventListener('pointerup', () => audio.unlock());

// ---- main loop: fixed 30 Hz input/prediction steps, render every animation frame ----
let last = performance.now(), seq = 0;
function step() {
  const b = predictor.body; S.prevPos = { x: b.x, y: b.y, z: b.z };
  const cmd = { seq: ++seq, ...input.sample(), aim: aiming(), at: interp.renderTime(performance.now()) };
  S.conn.send({ t: 'input', ...cmd });
  if (S.snap.me.alive) predictor.apply(cmd, { boxes: walls, canMove: canMove() });
}

const indoors = p => !!p && level.interiors.some(r => p.x >= r.min[0] && p.x <= r.max[0] && p.z >= r.min[2] && p.z <= r.max[2]);
let chugIn = 0;
function chug(dt) {
  const t = S.snap?.train;
  if (!t || (chugIn -= dt) > 0) return;
  chugIn = 0.22;
  const at = [t.x, 1, level.train.z]; audio.chug(dist(at), heard(at));
}
function playAmbientSounds(dt, me, others, bomb) {
  audio.ambient(dt, S.cam);
  const walkers = [...others].filter(([id, q]) => id !== S.id && q.alive && q.moving).map(([id, q]) => [id, dist([q.x, q.y + 1, q.z])]);
  const b = predictor.body, speed = Math.hypot(b.vx, b.vz);
  const mounted = id => (id === S.id ? me.riding : others.get(id)?.riding);
  if (me.alive && b.onGround && speed > 3.5) walkers.push([S.id, 0]);      // sneaking is silent
  for (const [id, d] of walkers) {
    const left = (S.stepTimers.get(id) ?? 0) - dt;
    if (left <= 0) {
      const who = id === S.id ? predictor.body : others.get(id);
      audio.footstep(d, indoors(who), id === S.id ? undefined : heard([who.x, who.y, who.z])); if (id === S.id && !mounted(id)) audio.spur();
      S.stepTimers.set(id, mounted(id) ? (S.hoof = !S.hoof) ? 0.11 : 0.24 : 0.4);            // hooves: da-dum, da-dum
    } else S.stepTimers.set(id, left);
  }
  if (bomb.state === 'planted') {
    S.fuseTimer -= dt;
    if (S.fuseTimer <= 0) { const urgent = bomb.timeLeft < 10; audio.fuse(urgent, bomb.x === undefined ? 0 : dist([bomb.x, bomb.y, bomb.z])); S.fuseTimer = urgent ? 0.4 : 1; }
  }
}

// Input is sampled and sent at the server's rate, by a timer: a laptop that draws slowly must not also steer slowly.
const stepper = createStepper(step, TICK_DT);
const advance = () => stepper.pump(performance.now(), S.connected && !!S.snap && !document.hidden);      // a hidden tab stays quiet
setInterval(advance, TICK_DT * 500);
// Frames per second in the corner (F9 hides it), averaged over half a second.
let fpsFrames = 0, fpsSince = performance.now();
function countFrame(now) {
  fpsFrames++;
  if (now - fpsSince < 500) return;
  if (!$('fps').hidden) $('fps').textContent = `${Math.round(fpsFrames * 1000 / (now - fpsSince))} FPS`;
  fpsFrames = 0; fpsSince = now;
}

const pacer = createPacer();
function frame(now) {
  frames++;
  requestAnimationFrame(frame);
  if (!pacer.due(now, fpsCap)) return;
  countFrame(now);
  if (chosenQuality === 'auto' && S.connected && !document.hidden) {
    const lower = auto.frame(now - last, now);
    if (lower) { applyGraphics(settings.values()); hud.center(`Graphics lowered to ${lower} to keep it smooth (see settings)`, 3); }
  }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const between = advance();
  if (S.connected && S.snap) {
    $('netwarn').hidden = now - S.lastSnapAt < 4000;
  }
  const others = interp.sample(now);
  const me = S.snap?.me;
  if (freecam.on && !canFly()) freecam.stop();
  const watching = me && !me.alive && S.phase !== 'lobby' && !freecam.on ? chooseSpectateTarget(S.snap.players, S.team, S.id, S.spectateId) : null;
  S.spectateId = watching;
  renderer.syncPlayers(others, S.id, watching, { myTeam: S.team, nameOf });
  renderer.setGatlings(S.snap?.gatlings, id => (id === S.id ? input.look() : others.get(id)));
  chug(dt);
  renderer.setBomb(S.snap?.bomb);
  const sights = aiming(), scope = sights ? WEAPONS[me.current] : null, zoomed = !!scope?.scope;      // two rifles have one to look through
  renderer.setZoom(zoomed ? scope.zoom : sights ? 56 : null); input.setZoomFactor(zoomed ? scope.zoom / 80 : sights ? 0.7 : 1);
  if (!zoomed) S.scopedAt = null; else S.scopedAt ??= now;
  $('hud').classList.toggle('settling', zoomed && now - S.scopedAt < (scope.settle ?? 0) * 1000);    // not true yet
  if (me?.alive) input.addPitch(recoil.update(dt, input.takeMousePitch())); else input.takeMousePitch();
  let spectating = '';
  if (me && me.alive) {
    const b = predictor.body, p = S.prevPos ?? b, f = between, look = input.look();
    const seat = me.riding ? HORSE_SEAT : 0; S.seat = (S.seat ?? 0) + (seat - (S.seat ?? 0)) * Math.min(1, dt * 10);        // swing up into the saddle
    S.cam = [p.x + (b.x - p.x) * f, p.y + (b.y - p.y) * f + EYE_HEIGHT + S.seat, p.z + (b.z - p.z) * f];
    renderer.setSway(Math.min(1, me.tipsy / 2));
    renderer.setCamera(S.cam[0], S.cam[1], S.cam[2], look.yaw, look.pitch); S.camYaw = look.yaw;
    renderer.setViewModel(me.gatling ? null : me.drinking ? 'bottle' : me.current);
    const w = WEAPONS[me.current], turn = dt > 0 ? Math.atan2(Math.sin(look.yaw - S.lastLook.yaw), Math.cos(look.yaw - S.lastLook.yaw)) / dt : 0;
    renderer.setViewState({
      reloading: me.reloading, reloadTime: w?.reloadTime, rounds: w?.mag ? w.mag - (me.weapons[me.current]?.mag ?? 0) : 0,
      moving: b.onGround ? Math.min(1, Math.hypot(b.vx, b.vz) / WALK_SPEED) : 0, yawRate: turn, pitchRate: dt > 0 ? (look.pitch - S.lastLook.pitch) / dt : 0, aiming: sights,
    });
    S.lastLook = look;
    renderer.setPreview(throwPreview(me, S.cam, look, b, walls), [Math.cos(look.yaw), 0, -Math.sin(look.yaw)]);
  } else {
    renderer.setPreview(null);
    renderer.setViewModel(null); renderer.setSway(0);
    const t = watching != null ? others.get(watching) : null;
    if (freecam.on && canFly()) {
      const look = input.look(); S.cam = freecam.move(input.moveKeys(), look.yaw, look.pitch, dt);
      renderer.setCamera(S.cam[0], S.cam[1], S.cam[2], look.yaw, look.pitch); S.camYaw = look.yaw; spectating = 'Free camera – F to follow your team again';
    } else if (t) { const ey = t.y + EYE_HEIGHT + (t.riding ? HORSE_SEAT : 0); S.cam = [t.x, ey, t.z]; S.camYaw = t.yaw; renderer.setCamera(t.x, ey, t.z, t.yaw, t.pitch); spectating = `Spectating ${nameOf(watching)} – click for next${S.snap.deadCam && S.phase !== 'lobby' ? ', F to fly' : ''}`; }
    else {
      const o = level.overview; S.cam = o.pos; renderer.setCamera(o.pos[0], o.pos[1], o.pos[2], o.yaw, o.pitch);
      if (me && S.phase !== 'lobby') spectating = 'Waiting for the next round';
      else if (me && !me.alive) spectating = 'Back in a moment…';
    }
  }
  renderer.setHorses(S.snap?.horses, id => (id === S.id ? (me?.alive ? { x: S.cam[0], y: S.cam[1] - EYE_HEIGHT - (S.seat ?? 0), z: S.cam[2], yaw: input.look().yaw, onGround: predictor.body.onGround, duck: Math.max(aiming() ? 1 : 0, Math.min(1, (-input.look().pitch - 0.08) / 0.4)) } : null) : others.get(id) ?? null), dt);
  if (me) {
    hud.calm(me.alive ? me.calm : 0);
    if (S.wasRiding && !me.riding && me.alive && S.phase !== 'freeze' && performance.now() - (S.usedAt ?? 0) > 700) hud.center('Too low for a rider – you got off', 2.5);
    S.wasRiding = me.riding; if (input.using()) S.usedAt = performance.now();
    const bomb = S.snap.bomb;
    const here = prompts({ me, bomb, snap: S.snap, body: predictor.body, level, phase: S.phase, nameOf });
    playAmbientSounds(dt, me, others, bomb);
    audio.heartbeat(dt, lowHealth(me.hp, me.alive));
    const body = predictor.body;
    hud.update({
      spread: moveSpread(Math.hypot(body.vx, body.vz), body.onGround),
      alive: me.alive, hp: me.hp, team: me.team, current: me.current, weapons: me.weapons, money: me.money, phase: S.phase,
      timeLeft: S.snap.timeLeft, fuse: bomb.state === 'planted' && S.phase === 'live' ? bomb.timeLeft : null, round: S.snap.round, roundsToWin: S.snap.roundsToWin,
      score: S.snap.score, reloading: me.reloading, zoomed, progress: me.alive ? bomb.progress : 0, objective: here.objective, prompt: here.prompt,
      whiskey: me.whiskey, lasso: me.lasso, drinking: me.drinking,
    });
    hud.fade(dt);
    controls?.update({
      alive: me.alive, use: here.use, current: me.current, lasso: me.lasso, whiskey: me.whiskey, lobby: S.phase === 'lobby',
      shop: me.alive && (S.phase === 'lobby' || S.phase === 'freeze'), canFly: canFly(), aiming: input.aimKey(), scores: S.tabDown,
    });
    tips.update(dt, { lasso: me.lasso, phase: S.phase, alive: me.alive, team: me.team, current: me.current, hp: me.hp, whiskey: me.whiskey, carrier: !!bomb.mine, planted: bomb.state === 'planted', deadCam: S.snap.deadCam });
    for (const [id, p] of S.pings) if (performance.now() >= p.until) S.pings.delete(id);
    hud.setSpectating(endScreen.isOpen() ? '' : spectating);
    $('paused').hidden = !S.snap.paused;
    hud.showScoreboard(S.tabDown && !endScreen.isOpen(), S.roster, S.snap.score, S.team);
    const duel = S.snap.showdown?.ids;
    minimap.draw({ train: S.snap.train, me: { ...predictor.body, alive: me.alive }, myYaw: input.look().yaw, myId: S.id, myTeam: S.team, others, bomb, kegs: S.snap.kegs, pings: [...S.pings.values()], horses: (S.snap.horses ?? []).filter(h => h.by === null), enemies: performance.now() < S.flashUntil, rival: duel?.includes(S.id) ? duel.find(id => id !== S.id) : null });
  }
  $('smokescreen').style.opacity = renderer.smokeAt(S.cam ?? [0, 0, 0]) * 0.96;
  renderer.render(dt);
}
requestAnimationFrame(frame);

$('team-switch').addEventListener('click', requestTeamSwitch);
// A clicked button must not keep the focus, or Space (jump) would press it again.
$('hud').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
addEventListener('beforeunload', e => { if (S.connected) { e.preventDefault(); e.returnValue = ''; } });   // Ctrl+W / reload mid-match asks first
$('join-btn').addEventListener('click', () => join($('name').value).catch(() => {}));
$('name').addEventListener('keydown', e => { if (e.key === 'Enter') $('join-btn').click(); });
try { $('name').value = localStorage.getItem('highnoon-name') ?? ''; } catch {}
updateMusic();

// The test hooks (scripted input, invented events) are for the host's own machine; a phone cannot switch them on by
// adding ?debug to the address.
if (new URLSearchParams(location.search).has('debug') && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  installDebug({
    state: () => ({
      connected: S.connected, id: S.id, team: S.team, phase: S.phase, look: input.look(), me: S.snap?.me ?? null, bomb: S.snap?.bomb ?? null,
      predicted: { x: predictor.body.x, y: predictor.body.y, z: predictor.body.z },
      render: renderer.stats(), quality: chosenQuality === 'auto' ? auto.level() : chosenQuality,
      hud: Object.fromEntries([['health', 'hp'], ['money', 'money'], ['ammo', 'ammo'], ['timer', 'timer'], ['score', 'score'], ['center', 'center'], ['spectating', 'spectating'],
        ['chat', 'chat'], ['tip', 'tip'], ['streak', 'streak'], ['combo', 'combo'], ['whiskey', 'whiskey'], ['poster', 'poster'], ['badge', 'team-badge'], ['round', 'round'], ['objective', 'objective'], ['prompt', 'prompt'], ['death', 'deathinfo']].map(([k, id]) => [k, $(id).textContent])),
      said: audio.said, buyMenuOpen: buyMenu.isOpen(), killFeed: hud.killFeedLines(), endScreenOpen: endScreen.isOpen(), settingsOpen: settings.isOpen(), guideOpen: calls.guideOpen(), shoutsOpen: calls.menuOpen(), music: music.state(),
    }),
    join: name => join(name), dropConnection: () => S.conn?.close(), setOverride: o => input.setOverride(o), key: code => input.press(code), feed: events => events.forEach(handleEvent),
  });
}
