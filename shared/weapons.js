// Every weapon and everything in the shop. Damage and times were checked with `npm run balance`.
// Besides the plain numbers a gun may have:
//   headshot   damage multiplier for the head (default 2)
//   aimSpread  what the sights leave of the spread (default 0.5)
//   zoom       field of view down the sights; `scope` adds the scope picture and hides the hands
//   autoReload loads again by itself once empty      saddle  as true from horseback as on foot
//   silent     others see no flash and no tracer     fan     right mouse fans the hammer
//   falloff    [near, far] in metres: the punch fades between them
//   settle     seconds the sights must be up before they are true
//   smoke      how much bigger than usual its cloud of black powder is (others can see where it came from)
export const WEAPONS = {
  rifle: { id: 'rifle', name: 'Lever-Action Rifle', short: 'Rifle', slot: 1, kind: 'hitscan', price: 2700, killReward: 300, damage: 50, interval: 0.75, range: 150, mag: 8, reserve: 32, reloadTime: 3.0, spread: 0.003, pellets: 1, aimSpread: 1, zoom: 32, scope: true, blurb: 'Accurate at any distance. Two hits kill.' },
  shotgun: { id: 'shotgun', name: 'Double-Barrel Shotgun', short: 'Shotgun', slot: 1, kind: 'hitscan', price: 1800, killReward: 900, damage: 14, interval: 0.3, range: 30, mag: 2, reserve: 24, reloadTime: 2.6, spread: 0.06, pellets: 9, falloff: [10, 26], blurb: 'Deadly in a doorway, useless across the street.' },
  carbine: { id: 'carbine', name: 'Cavalry Carbine', short: 'Carbine', slot: 1, kind: 'hitscan', price: 1500, killReward: 300, damage: 34, interval: 0.4, range: 90, mag: 10, reserve: 40, reloadTime: 2.8, spread: 0.005, pellets: 1, saddle: true, blurb: 'The cheap long gun. Shoots true from the saddle.' },
  evans: { id: 'evans', name: 'Evans Repeater', short: 'Evans', slot: 1, kind: 'hitscan', price: 3100, killReward: 300, damage: 25, interval: 0.18, range: 70, mag: 28, reserve: 56, reloadTime: 4.5, spread: 0.023, pellets: 1, blurb: '28 rounds, fired fast. Slow to load.' },
  buffalo: { id: 'buffalo', name: 'Buffalo Rifle', short: 'Buffalo', slot: 1, kind: 'hitscan', price: 4500, killReward: 150, damage: 110, interval: 1.0, range: 200, mag: 1, reserve: 12, reloadTime: 2.0, spread: 0.1, pellets: 1, aimSpread: 0.012, zoom: 22, scope: true, settle: 0.35, autoReload: true, smoke: 2.8, blurb: 'One shot, one kill. Only through the scope.' },
  revolver: { id: 'revolver', name: 'Revolver', slot: 2, kind: 'hitscan', price: 0, killReward: 300, damage: 30, interval: 0.35, range: 80, mag: 6, reserve: 36, reloadTime: 2.2, spread: 0.012, pellets: 1, fan: true, blurb: 'Free and honest. Fans the hammer.' },
  walker: { id: 'walker', name: 'Walker .44', short: 'Walker', slot: 2, kind: 'hitscan', price: 700, killReward: 300, damage: 40, headshot: 2.5, interval: 0.7, range: 90, mag: 6, reserve: 24, reloadTime: 2.6, spread: 0.004, pellets: 1, blurb: 'A heavy hand cannon. One shot to the head kills.' },
  sawedoff: { id: 'sawedoff', name: 'Sawed-Off', short: 'Sawed-Off', slot: 2, kind: 'hitscan', price: 600, killReward: 600, damage: 13, interval: 0.25, range: 18, mag: 2, reserve: 16, reloadTime: 2.4, spread: 0.085, pellets: 8, falloff: [6, 16], blurb: 'Two barrels of surprise, at arm’s length only.' },
  colts: { id: 'colts', name: 'Twin Colts', short: 'Colts', slot: 2, kind: 'hitscan', price: 1000, killReward: 300, damage: 26, interval: 0.2, range: 50, mag: 12, reserve: 48, reloadTime: 3.5, spread: 0.024, pellets: 1, blurb: 'A gun in each hand. Fast and loose.' },
  bow: { id: 'bow', name: 'Hunting Bow', short: 'Bow', slot: 2, kind: 'hitscan', price: 800, killReward: 600, damage: 55, interval: 0.3, range: 45, mag: 1, reserve: 14, reloadTime: 1.2, spread: 0.006, pellets: 1, silent: true, autoReload: true, blurb: 'Silent. No flash, no tracer.' },
  knife: { id: 'knife', name: 'Bowie Knife', short: 'Knife', slot: 3, kind: 'melee', price: 0, killReward: 1500, damage: 55, interval: 0.6, range: 2.0 },
  dynamite: { id: 'dynamite', name: 'Dynamite', slot: 4, kind: 'throw', effect: 'blast', price: 300, killReward: 300, damage: 100, interval: 1.0, fuse: 2.5, radius: 6, throwSpeed: 16.8, maxCarry: 1, blurb: 'Blows up after 2.5 seconds.' },
  smokepot: { id: 'smokepot', name: 'Smoke Pot', short: 'Smoke pot', slot: 4, kind: 'throw', effect: 'smoke', price: 300, killReward: 0, interval: 1.0, fuse: 2.5, radius: 4.5, duration: 12, onImpact: true, throwSpeed: 16.8, maxCarry: 1, blurb: 'A thick cloud for 12 seconds.' },
  firebottle: { id: 'firebottle', name: 'Fire Bottle', short: 'Fire bottle', slot: 4, kind: 'throw', effect: 'fire', price: 500, killReward: 300, damage: 10, every: 0.5, interval: 1.0, fuse: 2.5, radius: 3.5, duration: 6, onImpact: true, throwSpeed: 16.8, maxCarry: 1, blurb: 'Burns everybody who stands in it.' },
  beartrap: { id: 'beartrap', name: 'Bear Trap', short: 'Bear trap', slot: 4, kind: 'trap', price: 350, killReward: 300, damage: 20, hold: 2.5, radius: 0.7, interval: 1.0, maxCarry: 1, blurb: 'Bites an enemy and holds them fast.' },
};
export const LONG_GUNS = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot === 1);
// Not carried: it stands on a roof, see server/gatling.js.
export const GATLING = Object.freeze({ id: 'gatling', name: 'Gatling Gun', kind: 'hitscan', killReward: 300, damage: 14, interval: 0.09, range: 70, mag: 40, coolTime: 4, spread: 0.03, pellets: 1 });
// Shop goods that are not weapons.
export const ITEMS = {
  whiskey: { id: 'whiskey', name: 'Whiskey (+50 health)', price: 300, blurb: 'Drink with Q: +50 health, then the view sways.' },
  lasso: { id: 'lasso', name: 'Lasso (X drags an enemy)', price: 400, blurb: 'One throw: drags an enemy to you.' },
};
// The shop's shelves. Two number keys reach everything: the shelf, then the thing on it.
export const SHOP = [
  { title: 'Long guns', items: ['carbine', 'shotgun', 'rifle', 'evans', 'buffalo'] },
  { title: 'Sidearms', items: ['revolver', 'sawedoff', 'walker', 'bow', 'colts'] },
  { title: 'Throwables', items: ['dynamite', 'smokepot', 'beartrap', 'firebottle'] },
  { title: 'Supplies', items: ['whiskey', 'lasso'] },
];
export const BUYABLE = SHOP.flatMap(shelf => shelf.items);
export function weaponBySlot(slot, ownedIds) {
  return ownedIds.find(id => WEAPONS[id] && WEAPONS[id].slot === slot) ?? null;
}
// Extra inaccuracy from moving: jumping is worst, running is bad, sneaking and standing are accurate.
export function moveSpread(speed, onGround) { return !onGround ? 0.06 : speed > 3.5 ? 0.028 : 0; }
