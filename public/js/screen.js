// The big screen: watches the match with a circling camera. It receives no secrets (see Game.spectatorSnapshot).
import { WEAPONS } from '../../shared/weapons.js';
import { createRenderer } from './renderer.js';
import { createInterpolator } from './interpolation.js';
import { qrCanvas } from './qr.js';
import { awardText, roundText, surfaceNormal, timeOfDay } from './logic.js';
import { orbit } from './spectate.js';
import { materialAt } from './soundscape.js';
import { mapById } from '../../shared/maps.js';
import { TEAM_NAMES, TEAMS } from '../../shared/constants.js';
import { createDecoder } from '../../shared/wire.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const renderer = createRenderer($('game'));
let level = mapById('gulch');
renderer.buildMap(level);
addEventListener('resize', () => renderer.resize());
const interp = createInterpolator();
let snap = null, roster = [], phase = null, awards = [], mvp = null, info = { urls: [], board: [] };
const nameOf = id => roster.find(p => p.id === id)?.name ?? '?';

let bannerTimer = 0;
function banner(text, seconds = 4) { $('sc-banner').textContent = text; clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { $('sc-banner').textContent = ''; }, seconds * 1000); }
function feed(text) {
  const row = el('div', text); $('sc-feed').append(row);
  while ($('sc-feed').children.length > 6) $('sc-feed').firstChild.remove();
  setTimeout(() => row.remove(), 8000);
}

function handle(e) {
  switch (e.type) {
    case 'trainWhistle': feed(`🚂 A train is coming from the ${e.dir > 0 ? 'west' : 'east'}!`); break;
    case 'shot': if (e.weapon === 'gatling') renderer.gatlingShot(e.id); if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) for (const end of e.ends) {
      renderer.tracer(e.from, end); const normal = surfaceNormal(end, level.boxes); if (normal) renderer.bulletHole(end, normal, materialAt(end, level.boxes));
    } renderer.flashAt(e.from); break;
    case 'hit': renderer.flinch(e.target, e.from, e.damage); break;
    case 'explode': case 'keg': renderer.explosion(e.pos); break;
    case 'bombExplode': renderer.bigExplosion(e.pos); break;
    case 'kill':
      if (e.headshot) renderer.noteHeadshot(e.victim);
      feed(`${e.killer === null ? '💥' : nameOf(e.killer)} ▸ ${nameOf(e.victim)}${e.headshot ? ' ✶' : ''}`); break;
    case 'planted': banner(`The dynamite is planted${e.name ? ` at the ${e.name}` : ''}!`); break;
    case 'defused': banner('Dynamite defused!'); break;
    case 'roundWon': banner(roundText(e.reason, e.team)); mvp = e.mvp ?? null; drawCards(); break;
    case 'matchWon': awards = e.awards ?? []; banner(`${TEAM_NAMES[e.team].toUpperCase()} WIN THE MATCH`, 10); refresh(); break;
    case 'showdown': banner(`SHOWDOWN: ${nameOf(e.ids[0])} vs ${nameOf(e.ids[1])}`); break;
    case 'draw': banner('DRAW!', 2); break;
    case 'wanted': banner(`WANTED: ${nameOf(e.id)} – $${e.amount}`); break;
    case 'bounty': feed(`★ ${nameOf(e.id)} collects the bounty on ${nameOf(e.target)}`); break;
    default: break;
  }
}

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
    ...(info.urls.length ? info.urls : [location.origin]).map(u => el('div', u, 'url')), el('div', 'Play on a computer, or on a phone held sideways', 'hint'), el('div', `${roster.length} in town`)]);
  panel('sc-mvp', phase === 'roundEnd' && !!mvp, () => [el('h2', '★ Hand of the round'), el('div', mvp.name, 'name'), el('div', mvp.why)]);
  panel('sc-awards', end && awards.length > 0, () => [el('h2', 'Awards'), ...awards.map(a => el('div', awardText(a)))]);
  panel('sc-board', (lobby || end) && info.board.length > 0, () => [el('h2', 'Hall of fame'),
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
    const box = $(`sc-team-${team}`); box.hidden = list.length === 0; box.replaceChildren(el('b', TEAM_NAMES[team]), ...rows);
  }
}
async function refresh() {
  try {
    const get = async path => (await fetch('/api/admin/' + path)).json();
    info = { urls: (await get('state')).urls, board: await get('leaderboard') };
    drawCards();
  } catch { /* the server is away; the socket handler reports it */ }
}

function onSnap(m) {
  if (m.map !== level.id) { level = mapById(m.map); renderer.buildMap(level); }
  snap = m; interp.push(m.time * 1000, m.players, performance.now());
  renderer.syncDynamites(m.dyn); renderer.syncClouds(m.clouds, m.time); renderer.syncTraps(m.traps); renderer.setKegs(m.kegs); renderer.setWind(m.wind); renderer.syncDrops(m.drops); renderer.setTrain(m.train); renderer.setSignal(m.signal);
  if (phase !== m.phase) {
    phase = m.phase;
    if (phase === 'freeze' || phase === 'lobby') { renderer.clearRound(); mvp = null; if (phase === 'freeze') awards = []; }
    if (phase === 'lobby') { clearTimeout(bannerTimer); $('sc-banner').textContent = ''; $('sc-feed').replaceChildren(); }     // nothing left over from the match
    renderer.setTimeOfDay(timeOfDay(phase === 'lobby' ? 0 : m.round));
    refresh(); drawCards();
  }
  for (const e of m.ev) handle(e);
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

let last = performance.now(), angle = 0.6;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  angle += dt * 0.06;
  const o = orbit(level.size, angle); renderer.setCamera(o.x, o.y, o.z, o.yaw, o.pitch);
  renderer.syncPlayers(interp.sample(now), null, null, { allTags: true, nameOf });
  renderer.setBomb(snap?.bomb);
  const sampled = interp.sample(now); renderer.setGatlings(snap?.gatlings, id => sampled.get(id));
  renderer.render(dt);
}
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__screen = () => ({ phase, render: renderer.stats(), roster: roster.length, feed: $('sc-feed').children.length, join: !$('sc-join').hidden, board: $('sc-board').textContent, awards: $('sc-awards').textContent, mvp: $('sc-mvp').hidden ? '' : $('sc-mvp').textContent, score: $('sc-top').textContent });
}
