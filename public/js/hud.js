import { TEAM_NAMES } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';

const $ = id => document.getElementById(id);
const fmtTime = s => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

export function createHud() {
  const cache = {};
  const set = (id, text) => { if (cache[id] !== text) { cache[id] = text; $(id).textContent = text; } };
  let posterTimer = 0, markTimer = 0, ammoKey = '';
  // The revolver's cylinder (or a row of cartridges) shows what is loaded.
  function cylinder(v) {
    const w = WEAPONS[v.current], st = v.weapons[v.current], show = v.alive && w?.kind === 'hitscan' && st;
    const key = show ? `${v.current}:${st.mag}` : '';
    if (key === ammoKey) return; ammoKey = key;
    const root = $('cylinder'); root.className = show ? v.current : ''; root.replaceChildren();
    if (!show) return;
    for (let i = 0; i < w.mag; i++) {
      const c = document.createElement('i'); if (i < st.mag) c.className = 'loaded';
      if (v.current === 'revolver') { const a = i / w.mag * Math.PI * 2; c.style.left = `${32 + Math.sin(a) * 23}px`; c.style.top = `${32 - Math.cos(a) * 23}px`; }
      root.append(c);
    }
  }
  let baseMsg = '', centerTimer = 0, damageAmount = 0, dirAmount = 0, weaponKey = '';
  const showBase = () => set('center', baseMsg);

  function ammoText(v) {
    const w = WEAPONS[v.current], st = v.weapons[v.current];
    if (!w || !st) return '';
    if (w.kind === 'hitscan') return `${st.mag} / ${st.reserve}`;
    if (w.kind === 'throw') return `x${st.count}`;
    return '—';
  }
  function weaponBar(v) {
    const key = v.alive ? Object.keys(v.weapons).join() + v.current : '';
    if (key === weaponKey) return; weaponKey = key;
    const items = v.alive ? Object.keys(v.weapons).map(id => WEAPONS[id]).sort((a, b) => a.slot - b.slot).map(w => {
      const d = document.createElement('div'); d.textContent = `${w.slot}  ${w.name}`; if (w.id === v.current) d.className = 'current'; return d;
    }) : [];
    $('weapons').replaceChildren(...items);
  }
  return {
    update(v) {
      set('hp', v.alive ? `♥ ${v.hp}` : '☠ dead');
      set('ammo', v.alive ? ammoText(v) : '');
      set('money', `$${v.money}`);
      set('timer', v.phase === 'lobby' ? '' : v.fuse !== null ? `🧨 ${fmtTime(v.fuse)}` : fmtTime(v.timeLeft));
      $('timer').classList.toggle('fuse', v.fuse !== null);
      set('score', `${TEAM_NAMES.outlaws} ${v.score.outlaws} – ${v.score.lawmen} ${TEAM_NAMES.lawmen}`);
      set('round', v.phase === 'lobby' ? `First to ${v.roundsToWin} rounds` : `Round ${v.round} · first to ${v.roundsToWin}`);
      set('team-badge', `You ride with the ${TEAM_NAMES[v.team].toUpperCase()}`);
      $('team-badge').className = v.team;
      weaponBar(v);
      cylinder(v);
      const carried = v.alive ? [v.whiskey && (v.drinking ? '🥃 Drinking…' : '🥃 Q  Whiskey'), v.lasso && '➰ X  Lasso'].filter(Boolean) : [];
      set('whiskey', carried.join('   '));
      $('crosshair').style.display = v.alive && !v.zoomed ? '' : 'none';
      $('crosshair').style.transform = `scale(${(1 + v.spread * 22).toFixed(2)})`;    // wider while running or jumping
      $('scope').hidden = !v.zoomed;
      $('ammo').style.opacity = v.reloading ? '0.5' : '1';
      set('reloading', v.alive && v.reloading ? 'Reloading…' : '');
      set('objective', v.objective);
      set('prompt', v.prompt);
      $('progress').hidden = !(v.progress > 0);
      if (v.progress > 0) $('progress-fill').style.width = `${Math.min(100, v.progress * 100)}%`;
    },
    // fade the damage indicators; call every frame
    fade(dt) {
      damageAmount = Math.max(0, damageAmount - dt * 1.4); dirAmount = Math.max(0, dirAmount - dt * 0.8);
      $('damage').style.opacity = damageAmount; $('hitdir').style.opacity = Math.min(1, dirAmount);
    },
    damaged(amount, angle) {
      damageAmount = Math.min(0.9, damageAmount + 0.3 + amount / 100);
      if (angle !== null) { dirAmount = 1.4; $('hitdir').style.transform = `rotate(${angle}rad)`; }
    },
    setDeathInfo(text) { set('deathinfo', text); },
    // A skull over the crosshair for your kill, with a shout for a streak.
    killMark(text) {
      const mark = $('killmark'); mark.hidden = false; mark.classList.remove('pop'); void mark.offsetWidth; mark.classList.add('pop');
      set('streak', text); clearTimeout(markTimer); markTimer = setTimeout(() => { mark.hidden = true; set('streak', ''); }, 1600);
    },
    // The wanted poster slides in when somebody earns a bounty.
    poster(name, amount) {
      const root = $('poster');
      const line = (text, cls) => { const d = document.createElement('div'); d.textContent = text; d.className = cls; return d; };
      root.replaceChildren(line('WANTED', 'title'), line('DEAD OR ALIVE', 'sub'), line(name, 'name'), line(`$${amount} REWARD`, 'reward'));
      root.hidden = false; clearTimeout(posterTimer); posterTimer = setTimeout(() => { root.hidden = true; }, 3500);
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
        t.innerHTML = '<tr><th>Name</th><th>Kills</th><th>Deaths</th><th>Money</th></tr>';
        for (const p of roster.filter(r => r.team === team).sort((a, b) => b.kills - a.kills)) {
          const tr = document.createElement('tr'); if (!p.alive) tr.className = 'dead';
          for (const v of [(p.alive ? '' : '☠ ') + p.name, p.kills, p.deaths, '$' + p.money]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
          t.append(tr);
        }
        sec.append(t); el.append(sec);
      }
    },
  };
}
