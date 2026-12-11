const $ = id => document.getElementById(id);
const post = (path, body) => fetch('/api/admin/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }).then(r => r.json());
const REASONS = { 'not-in-lobby': 'A match is already running.', 'no-players': 'No players have joined yet.', invalid: 'Enter a whole number from 1 to 30.' };
const msg = r => { $('msg').textContent = r.ok ? '' : (REASONS[r.reason] ?? 'Failed: ' + r.reason); };
let editing = false;

async function refresh() {
  try {
    const s = await (await fetch('/api/admin/state')).json();
    $('status').textContent = `Phase: ${s.phase} · Round ${s.round} · Outlaws ${s.score.outlaws} – ${s.score.lawmen} Lawmen`;
    $('urls').textContent = 'Players join at: ' + (s.urls.length ? s.urls.join('  or  ') : 'http://localhost:' + location.port);
    if (!editing) $('rtw').value = s.roundsToWin;
    $('players').replaceChildren(...s.players.map(p => {
      const tr = document.createElement('tr');
      for (const v of [p.name, p.team, p.kills, p.deaths, '$' + p.money, p.alive ? 'yes' : 'no']) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      const td = document.createElement('td'), b = document.createElement('button');
      b.textContent = 'Kick'; b.className = 'kick'; b.onclick = () => post('kick', { id: p.id }).then(refresh); td.append(b); tr.append(td); return tr;
    }));
  } catch { $('status').textContent = 'Server unreachable'; }
}
$('start').onclick = () => post('start').then(r => { msg(r); refresh(); });
$('stop').onclick = () => post('stop').then(() => { msg({ ok: true }); refresh(); });
$('save').onclick = () => post('config', { roundsToWin: Number($('rtw').value) }).then(r => { msg(r); editing = false; refresh(); });
$('rtw').oninput = () => { editing = true; };
refresh(); setInterval(refresh, 1000);
