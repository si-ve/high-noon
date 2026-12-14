import { TEAM_NAMES } from '../../shared/constants.js';
import { awardText } from './logic.js';

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };

export function createEndScreen(root) {
  const api = {
    show(winner, score, roster, myId, awards = []) {
      root.replaceChildren(el('h2', `${TEAM_NAMES[winner].toUpperCase()} WIN THE MATCH`, winner), el('div', `Outlaws ${score.outlaws} – ${score.lawmen} Lawmen`, 'final'));
      const list = el('div', undefined, 'awards');
      for (const a of awards) list.append(el('div', `★ ${awardText(a)}`, a.id === myId ? 'me' : ''));
      root.append(list);
      const table = el('table');
      const head = el('tr'); for (const h of ['Name', 'Team', 'Kills', 'Deaths', 'Plants', 'Defuses']) head.append(el('th', h)); table.append(head);
      for (const p of [...roster].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)) {
        const tr = el('tr', undefined, p.id === myId ? 'me' : '');
        for (const v of [p.name, TEAM_NAMES[p.team], p.kills, p.deaths, p.plants, p.defuses]) tr.append(el('td', v));
        table.append(tr);
      }
      const close = el('button', 'Close (Enter)'); close.tabIndex = -1; close.addEventListener('click', () => { root.hidden = true; });
      root.append(table, close);
      root.hidden = false;
    },
    hide() { root.hidden = true; },
    isOpen: () => !root.hidden,
  };
  return api;
}

const DEFAULTS = { sensitivity: 1, sfx: 0.8, music: 0.5, fancy: true, announcer: true };
export function createSettings(root, { onChange, onResume }) {
  let values = { ...DEFAULTS };
  try { values = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('highnoon-settings') ?? '{}') }; } catch {}
  const save = () => { try { localStorage.setItem('highnoon-settings', JSON.stringify(values)); } catch {} };
  root.append(el('h3', 'Settings'));
  for (const [key, label, min, max] of [['sensitivity', 'Mouse sensitivity', 0.2, 3], ['sfx', 'Sound effects', 0, 1], ['music', 'Music', 0, 1]]) {
    const row = el('label', label), input = el('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = 0.05; input.value = values[key]; input.id = 'set-' + key;
    input.addEventListener('input', () => { values[key] = Number(input.value); save(); onChange(values); });
    row.append(input); root.append(row);
  }
  for (const [key, label] of [['fancy', 'Shadows and wood grain'], ['announcer', 'Announcer voice']]) {
    const row = el('label', label, 'check'), input = el('input');
    input.type = 'checkbox'; input.checked = values[key]; input.id = 'set-' + key; input.tabIndex = -1;
    input.addEventListener('change', () => { values[key] = input.checked; save(); onChange(values); input.blur(); });
    row.append(input); root.append(row);
  }
  const resume = el('button', 'Back to the game'); resume.tabIndex = -1;
  const api = {
    values: () => values,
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
