// First-time tips: each appears once, when it is useful. The browser remembers which ones were shown.
import { WEAPONS } from '../../shared/weapons.js';

export const TIPS = {
  welcome: 'WASD walks, the mouse looks. B opens the free shop, G challenges someone to a duel, H explains the rest.',
  shop: 'Buy time: in the shop press the number of a shelf, then of the thing on it. Whiskey heals you, smoke hides you.',
  carry: 'You carry the dynamite: stand in the red ring and hold E.',
  defuse: 'The dynamite is planted: stand next to it and hold E.',
  whiskey: 'Hurt? Press Q to drink your whiskey (+50 health).',
  lasso: 'Look at an enemy and press X to throw your lasso.',
  fan: 'Right-click with the revolver to fan the hammer: fast, but wild. Hold C to aim down the sights, or tap C to keep them up.',
  throwing: 'The dotted line shows where it flies, the ring how far it reaches. Click to throw.',
  trap: 'The ring shows where the trap goes. Click to set it where an enemy will step.',
  smoke: 'Z lights a cigarette: after 3 seconds one shot flies dead true. Two are free in a round.',
  dead: "You're down. Click to watch another teammate, F to fly around.",
};
// The same tips with a phone's buttons.
export const TOUCH_TIPS = {
  welcome: 'Left thumb walks, swipe to look, 🔥 shoots. 🛒 opens the free shop, ⚔ challenges someone to a duel, ? explains the rest.',
  shop: 'Buy time: tap what you want in the shop. Whiskey heals you, smoke hides you.',
  carry: 'You carry the dynamite: stand in the red ring and hold PLANT.',
  defuse: 'The dynamite is planted: stand next to it and hold DEFUSE.',
  whiskey: 'Hurt? Tap 🥃 to drink your whiskey (+50 health).',
  lasso: 'Look at an enemy and tap ➰ to throw your lasso.',
  fan: '💥 fans the revolver hammer: fast, but wild. 🎯 aims down the sights.',
  throwing: 'The dotted line shows where it flies, the ring how far it reaches. 🔥 throws.',
  trap: 'The ring shows where the trap goes. 🔥 sets it where an enemy will step.',
  smoke: '🚬 lights a cigarette: after 3 seconds one shot flies dead true. Two are free in a round.',
  dead: "You're down. Tap the view to watch another teammate, 🕊 to fly around.",
};
// The first tip that fits the situation and has not been shown.
/** @type {[string, (c: any) => any][]} */
const WHEN = [
  ['dead', c => c.phase === 'live' && !c.alive && c.deadCam],
  ['welcome', c => c.phase === 'lobby'],
  ['shop', c => c.phase === 'freeze' && c.shop !== false],
  ['carry', c => c.phase === 'live' && c.alive && c.carrier],
  ['defuse', c => c.phase === 'live' && c.alive && c.planted && c.team === 'lawmen'],
  ['whiskey', c => c.phase === 'live' && c.alive && c.whiskey > 0 && c.hp < 100],
  ['lasso', c => c.alive && c.lasso > 0],
  ['fan', c => c.phase === 'live' && c.alive && c.current === 'revolver'],
  ['throwing', c => c.alive && WEAPONS[c.current]?.kind === 'throw'],
  ['trap', c => c.alive && WEAPONS[c.current]?.kind === 'trap'],
  ['smoke', c => c.phase === 'live' && c.alive],
];
export const pickTip = (seen, context) => WHEN.find(([id, fits]) => !seen.has(id) && fits(context))?.[0] ?? null;

export function createTips(element, { touch = false } = {}) {
  const texts = touch ? TOUCH_TIPS : TIPS;
  let seen = new Set(), timer = 0;
  try { seen = new Set(JSON.parse(localStorage.getItem('highnoon-tips')) ?? []); } catch {}
  return {
    // Call once per frame; one tip at a time, with a pause between two.
    update(dt, context) {
      if ((timer -= dt) > 0) { if (timer < 4) element.hidden = true; return; }
      element.hidden = true;
      const id = pickTip(seen, context); if (!id) return;
      seen.add(id); try { localStorage.setItem('highnoon-tips', JSON.stringify([...seen])); } catch {}
      element.textContent = texts[id]; element.hidden = false; timer = 11;      // 7 s shown, 4 s quiet
    },
  };
}
