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
  ['🎯 Throwing', 'With dynamite, smoke or fire in hand a dotted line shows where it lands.'],
  ['🌫 Smoke and fire', 'Nobody sees through smoke, computer players neither. Fire burns friend and foe.'],
  ['🪤 Bear trap', 'Holds an enemy fast for a moment. You only see one of theirs from 4 m away, from 8 m when you sneak.'],
  ['➰ Lasso', `$${ITEMS.lasso.price} in the shop. X throws it (${LASSO_RANGE} m): your enemy is dragged over and cannot shoot.`],
  ['⚔ Duel', 'Warm-up only. Look at someone and press G; they press G back. Wait for DRAW!'],
  ['🔫 Gatling', 'On the two north roofs, up the crate steps. E mans it; 40 rounds, then it cools.'],
  ['🚂 Train', 'A 44 m train along the rails, rock to rock. The lamp goes red 7 s ahead, the whistle gives you 4 s and says which way it runs. It stops bullets, shuts the rails for 5 s and runs over whoever is on them.'],
  ['🎯 Aiming', 'Hold C (or right mouse, except on the revolver) for the sights. Guns kick: pull down.'],
  ['🪵 Planks', 'Fences and hitching rails only halve a bullet.'],
  ['🚬 Cigarette', `Z lights one: “${SMOKE_LINE}”. After 3 s one dead-on shot. Two are free, then it costs health and the habit shakes your hands. Z again flicks it: wood catches fire.`],
  ['🔥 Fire', 'Smoking, the whiskey key lights a burning bottle: throw it in 3 s. Fire spreads on wood with the wind (the arrow on the map); water and a Smoke Pot put it out.'],
  ['✋ Loose guns', 'A dead player’s long gun stays. Walk over it, or press E to swap. G gives yours to the comrade you look at, or throws it down.'],
];
const KEYS = [['WASD / Space', 'walk, jump'], ['Shift / F', 'sneak / crouch (both silent)'], ['1–4 / wheel', 'weapons'], ['R', 'reload'], ['B', 'shop'], ['C', 'aim'], ['E', 'plant, defuse, swap, Gatling'], ['X / G', 'lasso / give your gun (warm-up: duel)'], ['T / middle click', 'mark a spot (dead: once a round)'], ['Z', 'smoke a cigarette'], ['V', 'shout'], ['F when dead', 'fly around'], ['Tab', 'scores'], ['O', 'settings']];

// On a phone the same features are buttons, not keys.
const TOUCH_TEXT = {
  '🥃 Whiskey': `$${ITEMS.whiskey.price} in the shop. 🥃 drinks: +${WHISKEY_HEAL} health, then your view sways for ${TIPSY_TIME} seconds.`,
  '🔫 Fanning': '💥 with the revolver: the whole cylinder, fast and wild.',
  '🧨 Dynamite': 'Outlaws plant it in the red ring (hold PLANT). Lawmen defuse it (hold DEFUSE).',
  '➰ Lasso': `$${ITEMS.lasso.price} in the shop. ➰ throws it (${LASSO_RANGE} m): your enemy is dragged over and cannot shoot.`,
  '⚔ Duel': 'Warm-up only. Look at someone and tap ⚔; they tap it back. Wait for DRAW!',
  '🔫 Gatling': 'On the two north roofs, up the crate steps. MAN takes it; 40 rounds, then it cools.',
  '🎯 Aiming': '🎯 brings up the sights, again to lower them. Guns kick: pull down.',
  '🚬 Cigarette': `🚬 lights one: “${SMOKE_LINE}”. After 3 s one dead-on shot. Two are free, then the button shows the price in health. 🚬 again flicks it.`,
  '🔥 Fire': '🥃 while smoking lights a burning bottle: throw it in 3 s. Fire spreads on wood with the wind (the arrow on the map); water and a Smoke Pot put it out.',
  '✋ Loose guns': 'A dead player’s long gun stays. Walk over it, or tap TAKE to swap. 🤝 gives yours to the comrade you look at, or throws it down.',
};
const TOUCH_KEYS = [['Left thumb', 'walk, as fast as you push (lightly: silent); far up keeps running'], ['Swipe', 'look around'], ['🔥', 'shoot; drag it to follow a target'], ['🎯', 'sights'], ['⤒ / ⤓', 'jump / crouch'], ['↻', 'reload'],
  ['Bottom bar', 'weapons'], ['🛒', 'shop'], ['📍 / 📢', 'mark a spot / shout'], ['☰', 'scores'], ['⚙', 'settings'], ['🕊', 'fly around when dead']];
export const guideContent = touch => (touch
  ? { title: 'Trail guide (tap to close)', features: FEATURES.map(([name, text]) => [name, TOUCH_TEXT[name] ?? text]), keys: TOUCH_KEYS }
  : { title: 'Trail guide (H closes)', features: FEATURES, keys: KEYS });

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };

// onPick(n): a shout was tapped (on a laptop its number key does that).
export function createCalls({ menu, chat, guide, touch = false, onPick }) {
  menu.replaceChildren(...SHOUTS.map((s, i) => { const row = el('div', touch ? s : `${i + 1}  ${s}`); row.addEventListener('click', () => onPick?.(i + 1)); return row; }));
  const content = guideContent(touch);
  const features = el('div', '', 'features'), keys = el('div', '', 'keys');
  for (const [name, text] of content.features) features.append(el('b', name), el('span', text));
  for (const [key, text] of content.keys) keys.append(el('kbd', key), el('span', text));
  guide.replaceChildren(el('h3', content.title), features, keys);
  if (touch) guide.addEventListener('click', () => { guide.hidden = true; });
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
