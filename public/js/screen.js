// The big screen: watches the match with a circling camera. It receives no secrets (see Game.spectatorSnapshot).
import { WEAPONS } from '../../shared/weapons.js';
import { createRenderer } from './renderer.js';
import { createInterpolator } from './interpolation.js';
import { qrCanvas } from './qr.js';
import { awardText, roundText, surfaceNormal } from './logic.js';
import { createBallot } from './ballot.js';
import { timeOfDay } from '../../shared/hours.js';
import { createDirector } from './spectate.js';
import { createAudio } from './audio.js';
import { createScreenSound } from './screensound.js';
import { materialAt } from './soundscape.js';
import { mapById } from '../../shared/maps.js';
import { TEAM_MARKS, TEAM_NAMES, TEAMS } from '../../shared/constants.js';
import { createDecoder } from '../../shared/wire.js';
import { pinataWords } from './pinatawords.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const renderer = createRenderer($('game'));
let level = mapById('gulch');
renderer.buildMap(level);
addEventListener('resize', () => renderer.resize());
const interp = createInterpolator();
let votes = 'null', snap = null, roster = [], phase = null, awards = [], mvp = null, info = { urls: [], board: [] };
const ballot = createBallot(); $('sc-vote').append(ballot.root);
const director = createDirector(); let shot = { shot: 'orbit' };
// Sound: a browser keeps quiet until somebody clicks the page or presses a key once.
const audio = createAudio(); audio.setAmbient(level.ambient);
const ear = () => ({ at: [shot.x ?? 0, shot.y ?? 17, shot.z ?? 0], yaw: shot.yaw ?? 0 });
const sound = createScreenSound(audio, { ear, mouth: dir => [-dir * (level.train?.span?.[1] ?? 40), 2, level.train?.z ?? 0],
  view: () => ({ team: null, myId: null, phase, teams: new Map(snap.players.map(p => [p.id, p.team])), alive: new Set(snap.players.filter(p => p.alive).map(p => p.id)) }) });
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { audio.unlock(); $('sc-sound').hidden = true; }, { once: true });
const nameOf = id => roster.find(p => p.id === id)?.name ?? '?';

let bannerTimer = 0;
function banner(text, seconds = 4) { $('sc-banner').textContent = text; clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { $('sc-banner').textContent = ''; }, seconds * 1000); }
function feed(text) {
  const row = el('div', text); $('sc-feed').append(row);
  while ($('sc-feed').children.length > 6) $('sc-feed').firstChild.remove();
  setTimeout(() => row.remove(), 8000);
}

function handle(e) {
  sound.event(e);
  switch (e.type) {
    case 'trainWhistle': feed(`🚂 A train is coming from the ${e.dir > 0 ? 'west' : 'east'}!`); break;
    case 'shot': if (e.weapon === 'gatling') renderer.gatlingShot(e.id); if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) for (const end of e.ends) {
      renderer.tracer(e.from, end); const normal = surfaceNormal(end, level.boxes); if (normal) renderer.bulletHole(end, normal, materialAt(end, level.boxes));
    } renderer.flashAt(e.from); break;
    case 'hit': renderer.flinch(e.target, e.from, e.damage); break;
    case 'explode': case 'keg': renderer.explosion(e.pos); break;
    case 'bombExplode': renderer.bigExplosion(e.pos); break;
    case 'pinata': {
      const say = pinataWords(e, { myId: null, myTeam: null, nameOf, teamOf: () => '' });
      if (say.center) banner(say.center); if (say.feed) feed(say.feed);
      if (e.what === 'hit') renderer.pinataHit(); if (e.what === 'boom') renderer.explosion(e.pos);
      if (e.pos && e.what !== 'up') renderer.confetti(e.pos, e.what === 'hit' ? 24 : 150, e.what === 'hit' ? 3 : 9);
      break;
    }
    case 'kill':
      if (e.headshot) renderer.noteHeadshot(e.victim);
      if (where(e.victim)) director.kill(where(e.victim), e.killer === null ? null : where(e.killer), performance.now() / 1000);
      feed(`${e.killer === null ? '💥' : nameOf(e.killer)} ▸ ${nameOf(e.victim)}${e.headshot ? ' ✶' : ''}`); break;
    case 'planted': banner(`The dynamite is planted${e.name ? ` at the ${e.name}` : ''}!`); break;
    case 'defused': banner('Dynamite defused!'); break;
    case 'roundWon': banner(roundText(e.reason, e.team)); mvp = e.mvp ?? null; drawCards(); break;
    case 'matchWon': awards = e.awards ?? []; banner(e.hero ? `${e.hero.name} FINISHES THE GUN GAME – ${TEAM_NAMES[e.team].toUpperCase()} WIN` : `${TEAM_NAMES[e.team].toUpperCase()} WIN THE MATCH`, 10); refresh(); break;
    case 'showdown': banner(`SHOWDOWN: ${nameOf(e.ids[0])} vs ${nameOf(e.ids[1])}`); break;
    case 'draw': banner('DRAW!', 2); break;
    case 'wanted': banner(`WANTED: ${nameOf(e.id)} – $${e.amount}`); break;
    case 'bounty': feed(`★ ${nameOf(e.id)} collects the bounty on ${nameOf(e.target)}`); break;
    default: break;
  }
}

const where = id => { const p = snap.players.find(q => q.id === id); return p ? [p.x, p.y, p.z] : null; };

function table(head, rows) {
  const t = el('table'), line = (cells, tag) => { const tr = el('tr'); tr.append(...cells.map(c => el(tag, c))); return tr; };
  t.append(line(head, 'th'), ...rows.map(r => line(r, 'td')));
  return t;
}
function panel(id, show, build) { const p = $(id); p.hidden = !show; if (show) p.replaceChildren(...build()); }
let code = { url: null, canvas: null };                  // drawn once per address
function joinCode(url) {
  if (code.url !== url) code = { url, canvas: Object.assign(qrCanvas(url), { id: 'sc-qr' }) };
  return code.canvas;
}
function drawCards() {
  const lobby = phase === 'lobby', end = phase === 'matchEnd';
  panel('sc-join', lobby, () => [el('h2', 'Join the game'), ...(info.urls.length ? [joinCode(info.urls[0])] : []),        // a code for localhost would lead nowhere
    ...(info.urls.length ? info.urls : [location.origin]).map(u => el('div', u, 'url')), ...(info.urls.length ? [el('div', `or, on most devices: ${info.short}`, 'hint')] : []), el('div', 'Play on a computer, or on a phone held sideways', 'hint'), el('div', `${roster.length} in town`)]);
  panel('sc-mvp', phase === 'roundEnd' && !!mvp, () => [el('h2', '★ Hand of the round'), el('div', mvp.name, 'name'), el('div', mvp.why)]);
  panel('sc-awards', end && awards.length > 0, () => [el('h2', 'Awards'), ...awards.map(a => el('div', awardText(a)))]);
  $('sc-vote').hidden = !snap?.vote; ballot.draw(snap?.vote ?? null, { nameOf });
  panel('sc-board', (lobby || end) && !snap?.vote && info.board.length > 0, () => [el('h2', 'Hall of fame'),
    table(['', 'Name', 'Wins', 'Kills', 'Deaths'], info.board.map((e, i) => [i + 1, e.name, e.wins, e.kills, e.deaths]))]);
}
function drawTeams() {
  for (const team of TEAMS) {
    const list = roster.filter(p => p.team === team).sort((a, b) => b.kills - a.kills);
    const rows = list.map(p => {
      const state = snap?.players.find(q => q.id === p.id);
      const row = el('div', undefined, state && !state.alive ? 'dead' : '');
      row.append(el('span', `${state?.wanted ? '★ ' : ''}${p.touch ? '📱 ' : ''}${p.name}`), el('span', `${p.kills} / ${p.deaths}`));
      return row;
    });
    const box = $(`sc-team-${team}`); box.hidden = list.length === 0; box.replaceChildren(el('b', `${TEAM_MARKS[team]} ${TEAM_NAMES[team]}`), ...rows);
  }
}
async function refresh() {
  try {
    const get = async path => (await fetch('/api/admin/' + path)).json();
    const { urls, short } = await get('state'); info = { urls, short, board: await get('leaderboard') };
    drawCards();
  } catch { /* the server is away; the socket handler reports it */ }
}

function onSnap(m) {
  if (m.map !== level.id) { level = mapById(m.map); renderer.buildMap(level); audio.setAmbient(level.ambient); }
  snap = m; interp.push(m.time * 1000, m.players, performance.now());
  renderer.syncDynamites(m.dyn); renderer.syncClouds(m.clouds, m.time); renderer.syncTraps(m.traps); renderer.setKegs(m.kegs); renderer.syncPinata(m.pinata); renderer.setWind(m.wind); renderer.syncDrops(m.drops); renderer.setTrain(m.train); renderer.setSignal(m.signal);
  if (phase !== m.phase) {
    phase = m.phase;
    if (phase === 'freeze' || phase === 'lobby') { renderer.clearRound(); mvp = null; if (phase === 'freeze') awards = []; }
    if (phase === 'lobby') { clearTimeout(bannerTimer); $('sc-banner').textContent = ''; $('sc-feed').replaceChildren(); }     // nothing left over from the match
    renderer.setTimeOfDay(m.dark ? 'night' : timeOfDay(phase === 'lobby' ? 0 : m.round));
    refresh(); drawCards();
  }
  for (const e of m.ev) handle(e);
  if (votes !== (votes = JSON.stringify(m.vote ?? null))) drawCards();
  $('sc-outlaws').textContent = `Outlaws ${m.score.outlaws}`; $('sc-lawmen').textContent = `${m.score.lawmen} Lawmen`;
  const planted = m.bomb.state === 'planted' && phase === 'live', left = Math.ceil(planted ? m.bomb.timeLeft : m.timeLeft);
  $('sc-timer').textContent = phase === 'lobby' ? 'HIGH NOON' : `${planted ? '🧨 ' : ''}${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}
function connect() {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  const decode = createDecoder();
  ws.onopen = () => ws.send(JSON.stringify({ t: 'watch' }));
  ws.onmessage = e => { const m = decode(JSON.parse(e.data)); if (m.t === 'snap') onSnap(m); else if (m.t === 'roster') { roster = m.players; drawTeams(); drawCards(); } };
  ws.onclose = () => { banner('Waiting for the server…', 3); setTimeout(connect, 2000); };
}
connect();
setInterval(drawTeams, 500);
setInterval(refresh, 5000);

let last = performance.now(), angle = 0.6, chugIn = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  angle += dt * 0.06;
  const sampled = interp.sample(now), people = [...sampled].map(([id, p]) => ({ ...p, id }));
  shot = director.view(now / 1000, { phase, players: people, pair: snap?.showdown?.ids ?? (snap?.duel ? [snap.duel.a, snap.duel.b] : null), bomb: snap?.bomb, boxes: level.boxes, size: level.size, angle });
  renderer.setCamera(shot.x, shot.y, shot.z, shot.yaw, shot.pitch);
  if ((chugIn -= dt) <= 0) { chugIn = 0.22; sound.train(snap?.train, level.train?.z ?? 0); }
  audio.ambient(dt, ear().at);
  renderer.syncPlayers(sampled, null, null, { allTags: true, nameOf });
  renderer.setBomb(snap?.bomb);
  renderer.setGatlings(snap?.gatlings, id => sampled.get(id));
  renderer.render(dt);
}
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__screen = () => ({ phase, shot: shot.shot, camera: [shot.x, shot.y, shot.z], sound: audio.context()?.state ?? null, vote: $('sc-vote').hidden ? '' : $('sc-vote').textContent, render: renderer.stats(), roster: roster.length, feed: $('sc-feed').children.length, join: !$('sc-join').hidden, board: $('sc-board').textContent, awards: $('sc-awards').textContent, mvp: $('sc-mvp').hidden ? '' : $('sc-mvp').textContent, score: $('sc-top').textContent });
}
