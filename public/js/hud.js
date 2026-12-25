import { TEAM_MARKS, TEAM_NAMES } from '../../shared/constants.js';
import { LADDER } from '../../shared/modes.js';
import { WEAPONS } from '../../shared/weapons.js';
import { ammoStyle, scoreName } from './logic.js';

const $ = id => document.getElementById(id);
const fmtTime = s => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

// Two looks for the same HUD: the settings (or F8) switch between them, ?hud=western or ?hud=minimal picks one for this visit.
const STYLES = ['western', 'minimal'];

// say: rewrites a message before it is shown (a phone names its buttons instead of keys).
export function createHud({ say = text => text } = {}) {
  let hitSum = 0, hitAt = 0, shownBoard = '';
  let style = STYLES[0];
  function setStyle(name) {
    style = STYLES.includes(name) ? name : STYLES[0];
    $('hud').classList.remove(...STYLES); $('hud').classList.add(style);
  }
  setStyle(null);
  const cache = {};
  const set = (id, text) => { if (cache[id] !== text) { cache[id] = text; $(id).textContent = say(String(text)); } };
  let posterTimer = 0, markTimer = 0, subtitleTimer = 0, ammoKey = '';
  // The revolver's cylinder (or a row of cartridges) shows what is loaded.
  function cylinder(v) {
    const w = WEAPONS[v.current], st = v.weapons[v.current], show = v.alive && w?.kind === 'hitscan' && st;
    const key = show ? `${v.current}:${st.mag}` : '';
    if (key === ammoKey) return; ammoKey = key;
    const root = $('cylinder'), style = show ? ammoStyle(v.current) : ''; root.className = style; root.replaceChildren();
    if (!show) return;
    for (let i = 0; i < w.mag; i++) {
      const c = document.createElement('i'); if (i < st.mag) c.className = 'loaded';
      if (style === 'revolver') { const a = i / w.mag * Math.PI * 2; c.style.left = `${32 + Math.sin(a) * 23}px`; c.style.top = `${32 - Math.cos(a) * 23}px`; }
      root.append(c);
    }
  }
  let baseMsg = '', centerTimer = 0, damageAmount = 0, dirAmount = 0, weaponKey = '';
  const showBase = () => set('center', baseMsg);

  function ammoText(v) {
    const w = WEAPONS[v.current], st = v.weapons[v.current];
    if (!w || !st) return '';
    if (w.kind === 'hitscan') return `${st.mag} / ${st.reserve}`;
    if (w.kind === 'throw' || w.kind === 'trap') return `x${st.count}`;
    return '—';
  }
  function weaponBar(v) {
    const key = v.alive ? Object.keys(v.weapons).join() + v.current : '';
    if (key === weaponKey) return; weaponKey = key;
    const items = v.alive ? Object.keys(v.weapons).map(id => WEAPONS[id]).sort((a, b) => a.slot - b.slot).map(w => {
      const d = document.createElement('div'); d.textContent = `${w.slot}  ${(document.body.classList.contains('touch') && w.short) || w.name}`; d.dataset.slot = w.slot; if (w.id === v.current) d.className = 'current'; return d;
    }) : [];
    $('weapons').replaceChildren(...items);
  }
  return {
    setStyle, nextStyle: () => STYLES[(STYLES.indexOf(style) + 1) % STYLES.length],
    update(v) {
      set('hp', v.alive ? `♥ ${v.hp}${v.armor > 0 ? ` 🛡 ${v.armor}` : ''}` : '☠ dead');
      $('hp').style.setProperty('--hp', v.alive ? v.hp : 0); $('hp').classList.toggle('low', v.alive && v.hp <= 30); $('hp').classList.toggle('armored', v.alive && v.armor > 0);      // the bar under the number
      set('ammo', v.alive ? ammoText(v) : '');
      set('money', `$${v.money}`);
      set('timer', v.phase === 'lobby' ? '' : v.fuse !== null ? `🧨 ${fmtTime(v.fuse)}` : fmtTime(v.timeLeft));
      $('timer').classList.toggle('fuse', v.fuse !== null);
      set('score', `${TEAM_NAMES.outlaws} ${v.score.outlaws} – ${v.score.lawmen} ${TEAM_NAMES.lawmen}`);
      set('round', v.goal);
      set('team-badge', `${TEAM_MARKS[v.team]} You ride with the ${TEAM_NAMES[v.team].toUpperCase()}`);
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
    // Where something was heard (soundarcs.js): one arc each round the crosshair, thick for shots and thin for boots.
    heard(arcs) {
      const root = $('heard'); if (!arcs.length && !root.childElementCount) return;
      while (root.childElementCount > arcs.length) root.lastChild.remove();
      while (root.childElementCount < arcs.length) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M-26 -86 A90 90 0 0 1 26 -86'); root.append(p); }
      arcs.forEach((a, i) => { const p = root.children[i]; p.setAttribute('class', a.kind); p.setAttribute('transform', `rotate(${(a.angle * 180 / Math.PI).toFixed(1)})`); p.style.opacity = a.opacity.toFixed(2); });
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
    // A cigarette combo fired: its line, stacked when one cigarette sets off several.
    combo(text) {
      const box = $('combo'), d = document.createElement('div');
      d.textContent = text; box.append(d);
      while (box.children.length > 3) box.firstChild.remove();
      setTimeout(() => d.remove(), 3500);
    },
    // What somebody is saying, in two languages.
    subtitle(text, seconds) {
      const s = $('subtitle'); s.textContent = text; s.hidden = false;
      clearTimeout(subtitleTimer); subtitleTimer = setTimeout(() => { s.hidden = true; s.textContent = ''; }, seconds * 1000);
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
    // The cross on a hit, and what the hit took: numbers add up while they are still showing.
    hitMarker(damage = 0, headshot = false) {
      const h = $('hitmarker'); h.classList.add('on'); setTimeout(() => h.classList.remove('on'), 120);
      if (!(damage > 0)) return;
      const n = $('hitnum'), now = performance.now();
      hitSum = now - hitAt < 900 ? hitSum + damage : damage; hitAt = now;
      n.textContent = `${Math.round(hitSum)}`; n.classList.toggle('head', headshot);
      n.classList.remove('on'); void n.offsetWidth; n.classList.add('on');
    },
    habit(text) { const c = $('calm'); c.hidden = !text; if (text && c.textContent !== text) c.textContent = text; },      // the cigarette, the habit, the fire
    setSpectating(text) { set('spectating', text); },
    // Built again only when something shown has changed (it is asked for every frame while the key is held). The other
    // team's money is not shown: the shop plans of the enemy are theirs.
    showScoreboard(visible, roster, score, myTeam) {
      const el = $('scoreboard'); el.hidden = !visible; if (!visible) { shownBoard = ''; return; }
      const rows = roster.map(p => [p.team, p.alive, p.away, p.asleep, p.touch, p.name, p.kills, p.deaths, p.ping, p.team === myTeam ? p.money : null, p.step]);
      const signature = JSON.stringify([score, rows]);
      if (signature === shownBoard) return;
      shownBoard = signature; el.replaceChildren();
      for (const team of ['outlaws', 'lawmen']) {
        const sec = document.createElement('div'); sec.className = team;
        const h = document.createElement('h3'); h.textContent = `${TEAM_MARKS[team]} ${TEAM_NAMES[team]} – ${score[team]}`; sec.append(h);
        const t = document.createElement('table');
        const ladder = roster.some(p => p.step !== undefined);          // a Gun Game: how far, instead of the money
        t.innerHTML = `<tr><th>Name</th><th>Kills</th><th>Deaths</th><th>Ping</th><th>${ladder ? 'Gun' : 'Money'}</th></tr>`;
        for (const p of roster.filter(r => r.team === team).sort((a, b) => (b.step ?? 0) - (a.step ?? 0) || b.kills - a.kills)) {
          const tr = document.createElement('tr'); if (!p.alive) tr.className = 'dead';
          for (const v of [scoreName(p), p.kills, p.deaths, p.ping ?? '–', ladder ? Math.min(p.step + 1, LADDER.length) : p.team === myTeam ? '$' + p.money : '–']) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
          t.append(tr);
        }
        sec.append(t); el.append(sec);
      }
    },
  };
}
