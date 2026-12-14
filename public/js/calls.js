// Team calls (shout menu and the lines on screen) and the guide card.
import { BOUNTY, LASSO_RANGE, SHOWDOWN_BONUS, SHOWDOWN_HOLD, SMOKE_LINE, TIPSY_TIME, WANTED_STREAK, WHISKEY_HEAL } from '../../shared/constants.js';
import { ITEMS } from '../../shared/weapons.js';

export const SHOUTS = ['Cover me!', 'Follow me!', 'Enemy here!', 'Yee-haw!'];

const FEATURES = [
  ['🔔 Showdown', `When it is one against one, the bell tolls. ${SHOWDOWN_HOLD} seconds without shooting, then DRAW! Win it for $${SHOWDOWN_BONUS} extra.`],
  ['★ Wanted', `${WANTED_STREAK} kills without dying put a star over your head. Whoever gets you collects $${BOUNTY}.`],
  ['🥃 Whiskey', `$${ITEMS.whiskey.price} in the shop. Q drinks: +${WHISKEY_HEAL} health, then your view sways for ${TIPSY_TIME} seconds.`],
  ['🛢 Powder kegs', 'Red barrels. One hit blows them up, friend and foe alike.'],
  ['🔫 Fanning', 'Right-click with the revolver: the whole cylinder, fast and wild.'],
  ['🧨 Dynamite', 'Outlaws plant it in the red ring (hold E). Lawmen defuse it (hold E).'],
  ['➰ Lasso', `$${ITEMS.lasso.price} in the shop. X throws it (${LASSO_RANGE} m): your enemy is dragged over and cannot shoot.`],
  ['⚔ Duel', 'Warm-up only. Look at someone and press G; they press G back. Wait for DRAW!'],
  ['🔫 Gatling', 'On the two north roofs, up the crate steps. E mans it; 40 rounds, then it cools.'],
  ['🚂 Train', 'Runs through the north alley. The whistle gives you 3 seconds. It stops bullets.'],
  ['🎯 Aiming', 'Hold C (or right mouse with shotgun and rifle) for the sights. Guns kick: pull down.'],
  ['🪵 Planks', 'Fences and hitching rails only halve a bullet.'],
  ['🚬 Cigarette', `Z lights one, free of charge: “${SMOKE_LINE}”. Your team hears it.`],
  ['✋ Loose guns', 'A dead player’s rifle or shotgun stays. Walk over it, or press E to swap.'],
];
const KEYS = [['WASD / Space', 'walk, jump'], ['Shift', 'sneak (silent, accurate)'], ['1–4 / wheel', 'weapons'], ['R', 'reload'], ['B', 'shop'], ['C', 'aim'], ['E', 'plant, defuse, swap, Gatling'], ['X / G', 'lasso / duel'], ['T / middle click', 'mark a spot'], ['Z', 'smoke a cigarette'], ['V', 'shout'], ['F', 'fly around when dead'], ['Tab', 'scores'], ['O', 'settings']];

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

export function createCalls({ menu, chat, guide }) {
  menu.replaceChildren(...SHOUTS.map((s, i) => el('div', `${i + 1}  ${s}`)));
  const features = el('div', '', 'features'), keys = el('div', '', 'keys');
  for (const [name, text] of FEATURES) features.append(el('b', name), el('span', text));
  for (const [key, text] of KEYS) keys.append(el('kbd', key), el('span', text));
  guide.replaceChildren(el('h3', 'Trail guide (H closes)'), features, keys);
  let menuTimer = 0;
  const closeMenu = () => { menu.hidden = true; clearTimeout(menuTimer); };
  return {
    menuOpen: () => !menu.hidden,
    toggleMenu() { if (!menu.hidden) return closeMenu(); menu.hidden = false; menuTimer = setTimeout(closeMenu, 4000); },
    closeMenu,
    guideOpen: () => !guide.hidden,
    toggleGuide() { guide.hidden = !guide.hidden; },
    closeGuide() { guide.hidden = true; },
    line(name, text) {
      const row = el('div', '', 'line'); row.append(el('b', `${name}: `), text); chat.append(row);
      while (chat.children.length > 4) chat.firstChild.remove();
      setTimeout(() => row.remove(), 4500);
    },
  };
}
