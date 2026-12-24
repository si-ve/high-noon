import { TEAM_NAMES } from '../../shared/constants.js';
import { LADDER } from '../../shared/modes.js';
import { createBallot } from './ballot.js';
import { awardText, summaryLines } from './logic.js';
import { assistLevel } from './touch.js';

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

export function createEndScreen(root, { touch = false, onVote = (_question, _n) => {} } = {}) {
  const ballot = createBallot({ keys: !touch, onVote }); let asked = false, alone = false;
  const closer = () => { const b = el('button', touch ? 'Close' : 'Close (Enter)'); b.tabIndex = -1; b.addEventListener('click', () => { root.hidden = true; }); return b; };
  const api = {
    show(winner, score, roster, myId, awards = [], { mode = 'dynamite', hero = null, tales = [] } = {}) {
      root.replaceChildren(el('h2', `${TEAM_NAMES[winner].toUpperCase()} WIN THE MATCH`, winner), el('div', `Outlaws ${score.outlaws} – ${score.lawmen} Lawmen`, 'final'));
      if (hero) root.append(el('div', `🔪 ${hero.id === myId ? 'You' : hero.name} finished the Gun Game`, 'hero'));
      const mine = summaryLines(tales.find(t => t.id === myId));
      if (mine.length) root.append(el('div', mine.join(' · '), 'tale'));
      const list = el('div', undefined, 'awards');
      for (const a of awards) list.append(el('div', `★ ${awardText(a)}`, a.id === myId ? 'me' : ''));
      root.append(list);
      const table = el('table');
      const head = el('tr'); const own = mode === 'gungame' ? ['Gun'] : mode === 'deathmatch' ? [] : ['Plants', 'Defuses'];
      for (const h of ['Name', 'Team', 'Kills', 'Deaths', ...own]) head.append(el('th', h)); table.append(head);
      for (const p of [...roster].sort((a, b) => (b.step ?? 0) - (a.step ?? 0) || b.kills - a.kills || a.deaths - b.deaths)) {
        const tr = el('tr', undefined, p.id === myId ? 'me' : '');
        for (const v of [p.name, TEAM_NAMES[p.team], p.kills, p.deaths, ...(mode === 'gungame' ? [Math.min((p.step ?? 0) + 1, LADDER.length)] : mode === 'deathmatch' ? [] : [p.plants, p.defuses])]) tr.append(el('td', v));
        table.append(tr);
      }
      root.append(table, closer()); root.children[1].after(ballot.root);                  // the vote right under the result: that is what there is to do now
      alone = false; root.classList.remove('alone'); root.hidden = false;
    },
    // What do we play next? In the warm-up the ballot comes up by itself, without the end screen of a match round it.
    vote(vote, who) {
      if (vote && !asked && root.hidden) { root.replaceChildren(ballot.root, closer()); alone = true; root.classList.add('alone'); root.hidden = false; }
      asked = !!vote; ballot.draw(vote, who);
      if (!vote && alone) { alone = false; root.hidden = true; }
    },
    hide() { root.hidden = true; },
    isOpen: () => !root.hidden,
  };
  return api;
}

const DEFAULTS = { sensitivity: 1, sfx: 0.8, music: 0.5, quality: 'auto', fpsCap: 0, post: false, announcer: true, subtitles: true, fps: true, hud: 'western', keys: {}, touchSens: 1, touchSize: 1, assist: 'mid', autoFire: true, arcs: null, killcam: true, colors: 'usual', textSize: 1, fov: 75, calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches };
// What can be put on another key: [action, label, the key it has by default].
export const ACTIONS = [
  ['forward', 'Forward', 'KeyW'], ['back', 'Back', 'KeyS'], ['left', 'Left', 'KeyA'], ['right', 'Right', 'KeyD'], ['jump', 'Jump', 'Space'], ['sneak', 'Sneak', 'ShiftLeft'], ['crouch', 'Crouch / fly', 'KeyF'],
  ['use', 'Use / ride', 'KeyE'], ['aim', 'Aim', 'KeyC'], ['reload', 'Reload', 'KeyR'], ['drink', 'Whiskey', 'KeyQ'], ['buy', 'Buy', 'KeyB'],
  ['smoke', 'Smoke', 'KeyZ'], ['lasso', 'Lasso', 'KeyX'], ['duel', 'Duel / give gun', 'KeyG'], ['guide', 'Guide', 'KeyH'], ['team', 'Switch team', 'KeyM'],
];
const keyName = code => code.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'Shift (right)').replace('ControlLeft', 'Ctrl').replace('AltLeft', 'Alt').replace(/^Arrow/, '');
// The game only knows the default keys. This says which default key a pressed key stands for (a key given away means nothing).
export function keyRemap(keys = {}) {
  const now = Object.fromEntries(ACTIONS.map(([id, , def]) => [id, keys[id] ?? def])), used = new Set(Object.values(now)), map = {};
  for (const [id, , def] of ACTIONS) { if (now[id] !== def) map[now[id]] = def; if (!used.has(def)) map[def] = 'Unbound'; }
  return map;
}
// touch: a phone gets look speed, button size and aim assist instead of the mouse and the keys.
export function createSettings(root, { onChange, onResume, touch = false }) {
  let values = { ...DEFAULTS };
  try { values = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('highnoon-settings') ?? '{}') }; } catch {}
  const save = () => { try { localStorage.setItem('highnoon-settings', JSON.stringify(values)); } catch {} };
  root.append(el('h3', 'Settings'));
  const speed = touch ? [['touchSens', 'Look speed', 0.3, 3], ['touchSize', 'Button size', 0.8, 1.25]] : [['sensitivity', 'Mouse sensitivity', 0.2, 3]];
  for (const [key, label, min, max] of /** @type {[string, string, number, number][]} */ ([...speed, ['fov', 'Field of view', 60, 100], ['sfx', 'Sound effects', 0, 1], ['music', 'Music', 0, 1]])) {
    const row = el('label', label), input = el('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = max - min > 10 ? 1 : 0.05; input.value = values[key]; input.id = 'set-' + key;
    input.addEventListener('input', () => { values[key] = Number(input.value); save(); onChange(values); });
    row.append(input); root.append(row);
  }
  const controls = {};
  values.assist = assistLevel(values.assist);          // an old file has true or false
  values.arcs ??= touch;                                 // a phone has one speaker
  for (const [key, label] of [...(touch ? [['autoFire', 'Fire by itself at an enemy in the crosshair']] : []), ['post', 'Glow and film colours (slower, High only)'], ['calm', 'Calm view (no screen shake or sway)'], ['announcer', 'Announcer voice'], ['arcs', 'Show where shots and footsteps come from'], ['killcam', 'Show how you died (kill cam)'], ['subtitles', 'Subtitles for what smokers say (with English)'], ['fps', touch ? 'Show frame rate' : 'Show frame rate (F9)']]) {
    const row = el('label', label, 'check'), input = el('input');
    input.type = 'checkbox'; input.checked = values[key]; input.id = 'set-' + key; input.tabIndex = -1;
    input.addEventListener('change', () => { values[key] = input.checked; save(); onChange(values); input.blur(); });
    row.append(input); root.append(row); controls[key] = v => { input.checked = v; };
  }
  for (const [key, label, options] of /** @type {[string, string, [any, string][]][]} */ ([
    ...(touch ? [['assist', 'Aim assist', [['off', 'Off'], ['mid', 'Mid (slows the view on an enemy)'], ['high', 'High (slows it a lot, and catches a wider zone)']]]] : []),
    ['quality', 'Graphics', [['auto', 'Auto (eases off to medium if it stutters)'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]],
    ['fpsCap', 'Frame rate limit', [[0, 'none'], [60, '60'], [30, '30 (saves battery)']]],
    ['colors', 'Team colours', [['usual', 'Red and blue'], ['safe', 'Orange and blue (colour-blind safe)']]],
    ['textSize', 'Text size', touch ? [[1, 'normal'], [1.15, 'large'], [1.3, 'very large']] : [[0.85, 'small'], [1, 'normal'], [1.2, 'large'], [1.4, 'very large']]],
    ['hud', touch ? 'HUD style' : 'HUD style (F8)', [['western', 'western'], ['minimal', 'minimal']]],
  ])) {
    const row = el('label', label), select = el('select'); select.id = 'set-' + key; select.tabIndex = -1;
    for (const [value, name] of options) { const o = el('option', name); o.value = value; select.append(o); }
    select.value = values[key];
    select.addEventListener('change', () => { values[key] = typeof options[0][0] === 'number' ? Number(select.value) : select.value; save(); onChange(values); select.blur(); });
    row.append(select); root.append(row); controls[key] = v => { select.value = v; };
  }
  // Keys: click one, then press the key it should be on. A key that was taken swaps with the one given up.
  const keysBox = el('div', '', 'keys'); let waiting = null;
  const bound = id => values.keys[id] ?? ACTIONS.find(a => a[0] === id)[2];
  function drawKeys() {
    keysBox.replaceChildren(...ACTIONS.map(([id, label]) => {
      const b = el('button', waiting === id ? `${label}: press a key…` : `${label}: ${keyName(bound(id))}`, waiting === id ? 'key waiting' : 'key'); b.tabIndex = -1; b.type = 'button';
      b.addEventListener('click', () => { waiting = waiting === id ? null : id; drawKeys(); });
      return b;
    }));
  }
  addEventListener('keydown', e => {
    if (!waiting || root.hidden) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code !== 'Escape' && !/^(Digit[1-4]|Tab|F\d+|KeyO|Meta|OS)/.test(e.code)) {
      const other = ACTIONS.find(([id]) => id !== waiting && bound(id) === e.code);
      if (other) values.keys[other[0]] = bound(waiting);
      values.keys[waiting] = e.code;
      for (const [id, , def] of ACTIONS) if (values.keys[id] === def) delete values.keys[id];
      save(); onChange(values);
    }
    waiting = null; drawKeys();
  }, true);
  const resetKeys = el('button', 'Default keys', 'key reset'); resetKeys.tabIndex = -1; resetKeys.type = 'button';
  resetKeys.addEventListener('click', () => { values.keys = {}; waiting = null; save(); onChange(values); drawKeys(); });
  if (!touch) { root.append(el('h3', 'Keys'), keysBox, resetKeys); drawKeys(); }
  const resume = el('button', 'Back to the game'); resume.tabIndex = -1;
  const api = {
    values: () => values,
    set(key, value) { values[key] = value; controls[key]?.(value); save(); onChange(values); },
    capturing: () => waiting !== null,
    open() { root.hidden = false; },
    close() { root.hidden = true; },
    toggle() { root.hidden = !root.hidden; },
    isOpen: () => !root.hidden,
  };
  resume.addEventListener('click', () => { api.close(); onResume(); });
  root.append(resume);
  onChange(values);
  return api;
}
