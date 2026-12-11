import { TEAM_NAMES } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';

const $ = id => document.getElementById(id);
const fmtTime = s => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

export function createHud() {
  const cache = {};
  const set = (id, text) => { if (cache[id] !== text) { cache[id] = text; $(id).textContent = text; } };
  let baseMsg = '', centerTimer = 0;
  const showBase = () => set('center', baseMsg);

  function ammoText(v) {
    const w = WEAPONS[v.current], st = v.weapons[v.current];
    if (!w || !st) return '';
    if (w.kind === 'hitscan') return `${st.mag} / ${st.reserve}`;
    if (w.kind === 'throw') return `x${st.count}`;
    return '—';
  }
  return {
    update(v) {
      set('hp', v.alive ? `♥ ${v.hp}` : '☠ dead');
      set('ammo', v.alive ? ammoText(v) : '');
      set('money', `$${v.money}`);
      set('timer', v.phase === 'lobby' ? '' : fmtTime(v.timeLeft));
      set('score', `${TEAM_NAMES.outlaws} ${v.score.outlaws} – ${v.score.lawmen} ${TEAM_NAMES.lawmen}`);
      $('crosshair').style.display = v.alive ? '' : 'none';
      $('ammo').style.opacity = v.reloading ? '0.5' : '1';
    },
    setBaseMessage(text) { baseMsg = text; if (!centerTimer) showBase(); },
    center(text, seconds = 0) {
      clearTimeout(centerTimer); centerTimer = 0; set('center', text);
      if (seconds) centerTimer = setTimeout(() => { centerTimer = 0; showBase(); }, seconds * 1000);
    },
    addKill(text) {
      const feed = $('killfeed'), d = document.createElement('div');
      d.textContent = text; feed.append(d);
      while (feed.children.length > 5) feed.firstChild.remove();
      setTimeout(() => d.remove(), 5000);
    },
    killFeedLines: () => [...$('killfeed').children].map(c => c.textContent),
    hitMarker() { const h = $('hitmarker'); h.classList.add('on'); setTimeout(() => h.classList.remove('on'), 120); },
    setSpectating(text) { set('spectating', text); },
    showScoreboard(visible, roster, score) {
      const el = $('scoreboard'); el.hidden = !visible; if (!visible) return;
      el.replaceChildren();
      for (const team of ['outlaws', 'lawmen']) {
        const sec = document.createElement('div'); sec.className = team;
        const h = document.createElement('h3'); h.textContent = `${TEAM_NAMES[team]} – ${score[team]}`; sec.append(h);
        const t = document.createElement('table');
        t.innerHTML = '<tr><th>Name</th><th>Kills</th><th>Deaths</th></tr>';
        for (const p of roster.filter(r => r.team === team).sort((a, b) => b.kills - a.kills)) {
          const tr = document.createElement('tr'); if (!p.alive) tr.className = 'dead';
          for (const v of [(p.alive ? '' : '☠ ') + p.name, p.kills, p.deaths]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
          t.append(tr);
        }
        sec.append(t); el.append(sec);
      }
    },
  };
}
