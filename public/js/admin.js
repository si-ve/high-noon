const $ = id => document.getElementById(id);
const post = (path, body) => fetch('/api/admin/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => r.json());
const REASONS = { 'not-in-lobby': 'Only possible in the lobby (stop the match first).', 'no-players': 'No players have joined yet.', invalid: 'Value out of range.' };
const msg = r => { $('msg').textContent = r.ok ? '' : (REASONS[r.reason] ?? 'Failed: ' + r.reason); };
const FIELDS = ['roundsToWin', 'roundTime', 'freezeTime', 'bombTime'];
const TEAM = { outlaws: 'Outlaws', lawmen: 'Lawmen' };
let editing = false;

const button = (label, cls, onclick) => { const b = document.createElement('button'); b.textContent = label; b.className = cls; b.onclick = onclick; return b; };
async function refresh() {
  try {
    const s = await (await fetch('/api/admin/state')).json();
    $('status').textContent = `Phase: ${s.phase} · Round ${s.round} · Outlaws ${s.score.outlaws} – ${s.score.lawmen} Lawmen`;
    $('urls').textContent = 'Players join at: ' + (s.urls.length ? s.urls.join('  or  ') : 'http://localhost:' + location.port);
    if (!editing) for (const f of FIELDS) $(f).value = s.config[f];
    $('players').replaceChildren(...s.players.map(p => {
      const tr = document.createElement('tr');
      for (const v of [p.name, TEAM[p.team], p.kills, p.deaths, '$' + p.money, p.alive ? 'yes' : 'no']) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      const other = p.team === 'outlaws' ? 'lawmen' : 'outlaws';
      const td = document.createElement('td');
      if (s.phase === 'lobby') td.append(button(`→ ${TEAM[other]}`, 'kick', () => post('team', { id: p.id, team: other }).then(r => { msg(r); refresh(); })), ' ');
      td.append(button('Kick', 'kick', () => post('kick', { id: p.id }).then(refresh))); tr.append(td); return tr;
    }));
  } catch { $('status').textContent = 'Server unreachable'; }
}
$('start').onclick = () => post('start').then(r => { msg(r); refresh(); });
$('stop').onclick = () => post('stop').then(() => { msg({ ok: true }); refresh(); });
$('shuffle').onclick = () => post('shuffle').then(r => { msg(r); refresh(); });
$('save').onclick = () => post('config', Object.fromEntries(FIELDS.map(f => [f, Number($(f).value)]))).then(r => { msg(r); editing = false; refresh(); });
for (const f of FIELDS) $(f).oninput = () => { editing = true; };
refresh(); setInterval(refresh, 1000);
