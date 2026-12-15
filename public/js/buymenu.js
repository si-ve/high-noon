import { ITEMS, SHOP, WEAPONS } from '../../shared/weapons.js';
import { buyProblem } from '../../shared/shop.js';

const GOODS = { ...WEAPONS, ...ITEMS };
const WHY = { 'already-owned': 'yours', 'slot-taken': 'hands full', 'no-money': 'too dear' };

// 1 to 5 dots for how hard a gun hits, how fast it fires and how far it is any use.
const dots = (value, steps) => { const n = 1 + steps.filter(s => value > s).length; return '●'.repeat(n) + '○'.repeat(5 - n); };
export function ratings(w) {
  if (w.kind !== 'hitscan') return [];
  const spread = w.spread * (w.scope ? w.aimSpread ?? 0.5 : 1);
  return [
    ['Power', dots(w.damage * w.pellets, [20, 35, 45, 80])],
    ['Speed', dots(-(w.autoReload ? w.reloadTime : w.interval), [-0.8, -0.5, -0.38, -0.22])],
    ['Reach', dots(Math.min(w.range, w.falloff?.[1] ?? Infinity, 0.6 / spread), [12, 25, 45, 80])],
  ];
}

// The store: every shelf on show at once. Number keys pick a shelf and then a thing on it; a click or tap buys as well.
export function createBuyMenu(root, { onBuy, onOpenChange = () => {} }) {
  let open = false, money = 0, owned = [], shelf = null, warmup = false;
  const el = (cls, text = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = text; return e; };
  function card(id, key) {
    const w = GOODS[id], problem = buyProblem(owned, money, id, warmup);
    const d = el(`item buy-${id}${problem ? ' off' : ''}${problem === 'already-owned' ? ' mine' : ''}`);
    const head = el('head');
    head.append(el('key', String(key)), el('name', w.name.replace(/ \(.*\)/, '')), el('price', problem ? WHY[problem] : warmup || !w.price ? 'free' : `$${w.price}`));
    d.append(head, el('blurb', w.blurb));
    const marks = ratings(w);
    if (marks.length) { const bars = el('bars'); for (const [label, value] of marks) bars.append(el('label', label), el('dots', value)); d.append(bars); }
    if (problem === 'no-money') d.append(el('cost', `$${w.price}`));
    d.addEventListener('click', () => onBuy(id));
    return d;
  }
  const render = () => {
    const title = el('title');
    title.append(el('heading', 'General Store'), el('purse', warmup ? 'Warm-up: everything is free' : `Buy time · you have $${money}`));
    const shelves = el('shelves');
    SHOP.forEach((s, i) => {
      const column = el(`shelf${shelf === i ? ' chosen' : ''}${shelf !== null && shelf !== i ? ' other' : ''}`);
      column.append(el('shelf-name', `${i + 1}  ${s.title}`), ...s.items.map((id, j) => card(id, j + 1)));
      shelves.append(column);
    });
    const close = el('item close', '0  Close');
    close.addEventListener('click', () => api.close());
    const foot = el('foot');
    foot.append(el('hint', shelf === null ? 'Press the number of a shelf, or click what you want' : `${SHOP[shelf].title}: press the number of what you want (0 back)`), close);
    root.replaceChildren(title, shelves, foot);
  };
  const api = {
    open() { if (open) return; open = true; shelf = null; root.hidden = false; render(); onOpenChange(true); },
    close() { if (!open) return; open = false; root.hidden = true; onOpenChange(false); },
    toggle() { open ? api.close() : api.open(); },
    isOpen: () => open,
    update(m, phase, ownedIds = []) {
      if (phase !== 'freeze' && phase !== 'lobby') { api.close(); return; }
      if (warmup !== (phase === 'lobby')) { api.close(); warmup = phase === 'lobby'; }
      if (m !== money || ownedIds.join() !== owned.join()) { money = m; owned = [...ownedIds]; if (open) render(); }
    },
    handleDigit(n) {
      if (!open) return false;
      if (n === 0) { if (shelf === null) api.close(); else { shelf = null; render(); } return true; }
      if (shelf === null) { if (!SHOP[n - 1]) return false; shelf = n - 1; render(); return true; }
      const id = SHOP[shelf].items[n - 1]; if (!id) return true;       // no such thing: swallowed, not a weapon switch
      shelf = null; render(); onBuy(id); return true;
    },
  };
  return api;
}
