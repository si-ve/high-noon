// May this be bought? The server decides with it, and the shop in the browser greys out with it.
import { ITEMS, WEAPONS } from './weapons.js';

// carried: the ids of everything the buyer has, weapons and supplies alike. free: the warm-up.
// Returns null, or why not.
export function buyProblem(carried, money, id, free = false) {
  const goods = WEAPONS[id] ?? ITEMS[id];
  if (carried.includes(id)) return 'already-owned';
  // What was paid for is not swapped by a stray key press. The free revolver gives way to anything.
  if (!free && goods.slot && carried.some(o => WEAPONS[o]?.slot === goods.slot && WEAPONS[o].price > 0)) return 'slot-taken';
  if (!free && money < goods.price) return 'no-money';
  return null;
}
