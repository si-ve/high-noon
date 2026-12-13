// Hat and bandana choice on the join screen, remembered in the browser.
import { HATS, SCARF_COLORS } from '../../shared/constants.js';
import { HAT_NAMES } from './cowboy.js';

export function createLookPicker(root) {
  const random = n => Math.floor(Math.random() * n);
  let look = { hat: random(HATS), scarf: random(SCARF_COLORS.length) };
  try { const saved = JSON.parse(localStorage.getItem('highnoon-look')); if (saved?.hat < HATS && saved?.scarf < SCARF_COLORS.length) look = saved; } catch {}
  const choose = (key, value) => { look = { ...look, [key]: value }; try { localStorage.setItem('highnoon-look', JSON.stringify(look)); } catch {} render(); };
  const button = (label, selected, onClick) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = selected ? 'chosen' : ''; b.addEventListener('click', onClick); return b;
  };
  function render() {
    const hats = HAT_NAMES.map((name, i) => button(name, look.hat === i, () => choose('hat', i)));
    const scarves = SCARF_COLORS.map((color, i) => {
      const b = button('', look.scarf === i, () => choose('scarf', i));
      b.classList.add('swatch'); b.style.background = color; b.title = 'Bandana colour'; return b;
    });
    const row = items => { const d = document.createElement('div'); d.className = 'row'; d.append(...items); return d; };
    root.replaceChildren(row(hats), row(scarves));
  }
  render();
  return { value: () => look };
}
