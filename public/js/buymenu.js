import { BUYABLE, ITEMS, WEAPONS } from '../../shared/weapons.js';

const SHOP = { ...WEAPONS, ...ITEMS };

// CS-1.6-style number-key buy menu.
export function createBuyMenu(root, { onBuy }) {
  let open = false, money = 0, owned = [];
  let warmup = false;
  const render = () => {
    root.replaceChildren();
    const h = document.createElement('h3'); h.textContent = warmup ? 'WARM-UP – everything is free' : 'BUY – freeze time'; root.append(h);
    BUYABLE.forEach((id, i) => {
      const w = SHOP[id], d = document.createElement('div');
      d.className = 'item' + (owned.includes(id) || (!warmup && (money < w.price || (w.slot && owned.some(o => WEAPONS[o]?.slot === w.slot)))) ? ' off' : '');
      d.textContent = `${i + 1}  ${w.name}  ${warmup ? 'free' : '$' + w.price}`; d.addEventListener('click', () => api.handleDigit(i + 1)); root.append(d);
    });
    const c = document.createElement('div'); c.className = 'item'; c.textContent = '0  Close'; c.addEventListener('click', () => api.handleDigit(0)); root.append(c);
  };
  const api = {
    open() { open = true; root.hidden = false; render(); },
    close() { open = false; root.hidden = true; },
    toggle() { open ? api.close() : api.open(); },
    isOpen: () => open,
    update(m, phase, ownedIds = []) {
      if (phase !== 'freeze' && phase !== 'lobby') { if (open) api.close(); return; }
      if (warmup !== (phase === 'lobby')) { warmup = phase === 'lobby'; if (open) api.close(); }
      if (m !== money || ownedIds.join() !== owned.join()) { money = m; owned = ownedIds; if (open) render(); }
    },
    handleDigit(n) {
      if (!open) return false;
      if (n === 0) { api.close(); return true; }
      const item = BUYABLE[n - 1]; if (!item) return false;
      onBuy(item); return true;
    },
  };
  return api;
}
