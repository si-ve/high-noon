export const WEAPONS = {
  rifle: { id: 'rifle', name: 'Lever-Action Rifle', short: 'Rifle', slot: 1, kind: 'hitscan', price: 2700, killReward: 300, damage: 45, interval: 0.75, range: 150, mag: 8, reserve: 32, reloadTime: 3.0, spread: 0.003, pellets: 1 },
  shotgun: { id: 'shotgun', name: 'Double-Barrel Shotgun', short: 'Shotgun', slot: 1, kind: 'hitscan', price: 1800, killReward: 900, damage: 14, interval: 0.3, range: 30, mag: 2, reserve: 24, reloadTime: 2.6, spread: 0.06, pellets: 9 },
  revolver: { id: 'revolver', name: 'Revolver', slot: 2, kind: 'hitscan', price: 0, killReward: 300, damage: 30, interval: 0.35, range: 80, mag: 6, reserve: 36, reloadTime: 2.2, spread: 0.012, pellets: 1 },
  knife: { id: 'knife', name: 'Bowie Knife', short: 'Knife', slot: 3, kind: 'melee', price: 0, killReward: 1500, damage: 55, interval: 0.6, range: 2.0 },
  dynamite: { id: 'dynamite', name: 'Dynamite', slot: 4, kind: 'throw', price: 300, killReward: 300, damage: 100, interval: 1.0, fuse: 2.5, radius: 6, throwSpeed: 14, maxCarry: 1 },
};
// Not carried: it stands on a roof, see server/gatling.js.
export const GATLING = Object.freeze({ id: 'gatling', name: 'Gatling Gun', kind: 'hitscan', killReward: 300, damage: 14, interval: 0.09, range: 70, mag: 40, coolTime: 4, spread: 0.03, pellets: 1 });
// Shop goods that are not weapons.
export const ITEMS = { whiskey: { id: 'whiskey', name: 'Whiskey (+50 health)', price: 300 }, lasso: { id: 'lasso', name: 'Lasso (X drags an enemy)', price: 400 } };
export const BUYABLE = ['rifle', 'shotgun', 'dynamite', 'whiskey', 'lasso'];
export function weaponBySlot(slot, ownedIds) {
  return ownedIds.find(id => WEAPONS[id] && WEAPONS[id].slot === slot) ?? null;
}
// Extra inaccuracy from moving: jumping is worst, running is bad, sneaking and standing are accurate.
export function moveSpread(speed, onGround) { return !onGround ? 0.06 : speed > 3.5 ? 0.028 : 0; }
