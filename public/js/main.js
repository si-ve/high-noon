import { connect } from './net.js';
import { installDebug } from './debug.js';

const $ = id => document.getElementById(id);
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
  c.on('snap', snap => { S.snap = snap; S.phase = snap.phase; });
  c.on('roster', m => { S.roster = m.players; });
  c.on('teamResult', m => {
    if (m.ok) { S.team = m.team; updateTeamButton(); }
    else say(m.reason === 'unbalanced' ? 'Teams would be unbalanced' : 'Cannot switch teams now', 2);
  });
  c.on('close', () => { S.connected = false; say('Disconnected from the server'); });
  refreshCenter(); updateTeamButton();
  setInterval(() => { updateTeamButton(); }, 500);
}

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
      predicted: null, render: { remotePlayers: 0, effects: 0 },
      hud: { health: $('hp').textContent, money: $('money').textContent, ammo: $('ammo').textContent, timer: $('timer').textContent, score: $('score').textContent, center: $('center').textContent },
      buyMenuOpen: false, killFeed: [],
    }),
    join: name => join(name), setOverride: o => { S.override = o; }, key: code => onKey(code), feed: () => {},
  });
}
