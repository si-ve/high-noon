const $ = id => document.getElementById(id);
const post = (path, body) => fetch('/api/admin/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => r.json());
import { framesText } from './logic.js';
import { qrCanvas } from './qr.js';
const REASONS = { 'server-full': 'The town is full.', 'no-bots': 'There are no bots to remove.', 'already-voting': 'They are voting already.', 'not-in-lobby': 'Only possible in the lobby (stop the match first).', 'no-players': 'No players have joined yet.', invalid: 'Value out of range.' };
const msg = r => { $('msg').textContent = r.ok ? '' : (REASONS[r.reason] ?? 'Failed: ' + r.reason); };
const hostSet = changes => post('host', changes).then(r => { msg(r); refresh(); });
const FIELDS = ['roundsToWin', 'roundTime', 'freezeTime', 'bombTime', 'killsToWin', 'matchTime'];
const USED_BY = { dynamite: ['roundsToWin', 'roundTime', 'freezeTime', 'bombTime'], deathmatch: ['killsToWin', 'matchTime', 'freezeTime'], gungame: ['matchTime'] };
const TEAM = { outlaws: 'Outlaws', lawmen: 'Lawmen' };
let editing = false, paused = false, phase = 'lobby';
const PRESETS = {
  quick: { roundsToWin: 5, roundTime: 90, freezeTime: 10, bombTime: 35 },
  standard: { roundsToWin: 8, roundTime: 120, freezeTime: 12, bombTime: 40 },
  long: { roundsToWin: 13, roundTime: 150, freezeTime: 15, bombTime: 45 },
};

const button = (label, cls, onclick) => { const b = document.createElement('button'); b.textContent = label; b.className = cls; b.onclick = onclick; return b; };
// The address as a code for phones, redrawn only when it changes.
let coded = null;
function showCode(url) {
  if (url === coded) return;
  coded = url;
  const caption = document.createElement('figcaption'); caption.textContent = `Scan with a phone to join: ${url}`;
  $('join-qr').replaceChildren(...(url ? [qrCanvas(url), caption] : []));
}
// The maps in the order they are played: a tick puts one at the end of the list, taking it off removes it.
let hosting = null;
function showHosting(h) {
  if (!h) return;
  const before = JSON.stringify([hosting?.playlist, hosting?.rounds]); hosting = h;
  for (const id of ['autoStart', 'botFill', 'rotation']) if (document.activeElement !== $(id)) $(id).value = h[id];
  for (const id of ['voteMode', 'evenTeams']) $(id).checked = h[id];
  $('night').textContent = h.night ? 'Game night is on: switch it off' : 'Game night'; $('vote').disabled = h.voting;
  $('night-text').textContent = h.night ? `A match starts when ${h.autoStart} people are there. Before each one everybody votes on the game and the map; bots fill the sides, which are evened out after each match.` : 'One click: votes, starts, bots and even sides, all by themselves.';
  if (before === JSON.stringify([h.playlist, h.rounds])) return;
  const maps = [...$('map').options].map(o => ({ id: o.value, name: o.textContent })), at = id => { const i = h.playlist.indexOf(id); return i < 0 ? 99 : i; };
  $('playlist').replaceChildren(...maps.sort((a, b) => at(a.id) - at(b.id)).map(m => {
    const label = document.createElement('label'), on = document.createElement('input'), rounds = document.createElement('input');
    Object.assign(on, { type: 'checkbox', checked: h.playlist.includes(m.id), onchange: () => hostSet({ playlist: on.checked ? [...hosting.playlist, m.id] : hosting.playlist.filter(x => x !== m.id) }).then(() => { on.checked = hosting.playlist.includes(m.id); }) }); on.dataset.map = m.id;
    Object.assign(rounds, { type: 'number', min: 1, max: 30, value: h.rounds[m.id] ?? '', title: 'Rounds to win on this map', onchange: () => { const { [m.id]: _, ...rest } = hosting.rounds; hostSet({ rounds: rounds.value === '' ? rest : { ...rest, [m.id]: Number(rounds.value) } }); } }); rounds.style.width = '56px'; rounds.dataset.rounds = m.id;
    label.append(on, ` ${h.playlist.includes(m.id) ? `${at(m.id) + 1}. ` : ''}${m.name} `, rounds); return label;
  }));
}
async function refresh() {
  try {
    const s = await (await fetch('/api/admin/state')).json();
    $('status').textContent = `Phase: ${s.phase} · Round ${s.round} · Outlaws ${s.score.outlaws} – ${s.score.lawmen} Lawmen`;
    $('urls').textContent = 'Players join at: ' + (s.urls.length ? s.urls.join('  or  ') : 'http://localhost:' + location.port) + (s.urls.length ? `  or, on most devices:  ${s.short}` : '');
    showCode(s.urls[0] ?? '');                          // a code for localhost would lead nowhere
    if (!editing) for (const f of FIELDS) $(f).value = s.config[f];
    $('deadCam').checked = s.config.deadCam; $('nightRounds').checked = s.config.nightRounds; $('pinata').checked = s.config.pinata;
    if (document.activeElement !== $('botSkill')) $('botSkill').value = s.config.botSkill;
    if (document.activeElement !== $('map')) $('map').value = s.config.map;
    phase = s.phase; showHosting(s.host);
    if (document.activeElement !== $('mode')) $('mode').value = s.config.mode;
    $('map').disabled = $('mode').disabled = s.phase !== 'lobby';
    for (const f of FIELDS) $(f).closest('label').hidden = !USED_BY[s.config.mode].includes(f);
    for (const p of document.querySelectorAll('.lengths')) p.hidden = s.config.mode !== 'dynamite';
    paused = s.paused; $('pause').textContent = paused ? 'Resume' : 'Pause';
    $('players').replaceChildren(...s.players.map(p => {
      const tr = document.createElement('tr');
      for (const v of [(p.touch ? '📱 ' : '') + p.name + (p.kind ? ` · ${p.kind}` : '') + (p.away ? ' (reconnecting…)' : p.asleep ? ' (asleep: the page is not open in front)' : ''), TEAM[p.team], p.kills, p.deaths, '$' + p.money, p.alive ? 'yes' : 'no', p.ping === null ? '–' : `${p.ping} ms`, framesText(p.frames)]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      const other = p.team === 'outlaws' ? 'lawmen' : 'outlaws';
      const td = document.createElement('td');
      if (s.phase === 'lobby') td.append(button(`→ ${TEAM[other]}`, 'kick', () => post('team', { id: p.id, team: other }).then(r => { msg(r); refresh(); })), ' ');
      td.append(button('Kick', 'kick', () => post('kick', { id: p.id }).then(refresh))); tr.append(td); return tr;
    }));
    $('board').replaceChildren(...(await (await fetch('/api/admin/leaderboard')).json()).map(e => {
      const tr = document.createElement('tr');
      for (const v of [e.name, e.matches, e.wins, e.kills, e.deaths, e.headshots]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      return tr;
    }));
  } catch { $('status').textContent = 'Server unreachable'; }
}
$('start').onclick = () => post('start').then(r => { msg(r); refresh(); });
$('stop').onclick = () => post('stop').then(() => { msg({ ok: true }); refresh(); });
$('pause').onclick = () => post('pause', { on: !paused }).then(r => { msg(r); refresh(); });
for (const id of ['autoStart', 'botFill']) $(id).onchange = () => { hostSet({ [id]: Number($(id).value) }); $(id).blur(); };
$('rotation').onchange = () => { hostSet({ rotation: $('rotation').value }); $('rotation').blur(); };
$('map').onchange = () => { post('config', { map: $('map').value }).then(r => { msg(r); refresh(); }); $('map').blur(); };
$('mode').onchange = () => { post('config', { mode: $('mode').value }).then(r => { msg(r); refresh(); }); $('mode').blur(); };
$('botSkill').onchange = () => post('config', { botSkill: $('botSkill').value }).then(r => { msg(r); refresh(); });
for (const k of ['deadCam', 'nightRounds', 'pinata']) $(k).onchange = () => post('config', { [k]: $(k).checked }).then(r => { msg(r); refresh(); });
for (const b of document.querySelectorAll('[data-preset]')) b.onclick = () => post('config', PRESETS[b.dataset.preset]).then(r => { msg(r); editing = false; refresh(); });
for (const k of ['voteMode', 'evenTeams']) $(k).onchange = () => hostSet({ [k]: $(k).checked });
for (const k of ['night', 'vote']) $(k).onclick = () => post(k).then(r => { msg(r); refresh(); });
$('next').onclick = () => { if (phase === 'lobby' || confirm('This ends the match. Go to the next map?')) post('next').then(r => { msg(r); refresh(); }); };
$('balance').onclick = () => post('balance').then(r => { msg(r); refresh(); });
$('shuffle').onclick = () => post('shuffle').then(r => { msg(r); refresh(); });
$('save').onclick = () => post('config', Object.fromEntries(FIELDS.map(f => [f, Number($(f).value)]))).then(r => { msg(r); editing = false; refresh(); });
$('reset-board').onclick = () => { if (confirm('Delete the all-time list?')) post('leaderboard-reset').then(refresh); };
$('bot-add').onclick = () => post('bot-add').then(r => { msg(r); refresh(); });
$('bot-remove').onclick = () => post('bot-remove').then(r => { msg(r); refresh(); });
for (const f of FIELDS) $(f).oninput = () => { editing = true; };
refresh(); setInterval(refresh, 1000);
