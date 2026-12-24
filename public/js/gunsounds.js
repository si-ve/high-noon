// Recorded gunshots (where they come from: public/sounds/CREDITS.md): two takes from close by and two from some way off for each gun.
// audio.js plays them, and synthesizes the shot as long as they have not arrived.
export const FAR_TAKE = 45;                        // metres from where on only the far take is heard
const NEAR_TAKE = 10, WOBBLE = 0.08;               // up to here only the near one; how much the pitch differs from shot to shot
// gun: whose recording, how fast it is played (slower is bigger), and how loud (measured
// in the game's own mix against the synthesized shots, so that the guns keep their order)
export const TAKES = {
  revolver: { gun: 'revolver', rate: 1, gain: 2.5 }, walker: { gun: 'revolver', rate: 0.8, gain: 3.2 }, colts: { gun: 'twins', rate: 1, gain: 1.6 },
  rifle: { gun: 'rifle', rate: 1, gain: 2.8 }, carbine: { gun: 'carbine', rate: 1, gain: 1.8 }, evans: { gun: 'carbine', rate: 1.14, gain: 1.25 },
  shotgun: { gun: 'shotgun', rate: 1, gain: 3 }, sawedoff: { gun: 'sawedoff', rate: 0.94, gain: 3.4 }, buffalo: { gun: 'buffalo', rate: 1, gain: 2.4 }, gatling: { gun: 'gatling', rate: 1, gain: 0.5 },
};
export const takeNames = () => [...new Set(Object.values(TAKES).map(t => t.gun))].flatMap(g => ['n0', 'n1', 'f0', 'f1'].map(k => `gun-${g}-${k}`));
// What to play for a shot `distance` metres away: [{ name, rate, gain, part }], or null for something that is not a gun.
export function takesFor(weapon, distance, rng = Math.random) {
  if (!Object.hasOwn(TAKES, weapon)) return null;
  const { gun, rate, gain } = TAKES[weapon], which = rng() < 0.5 ? 0 : 1, speed = rate * (1 + (rng() - 0.5) * WOBBLE);
  const far = Math.max(0, Math.min(1, (distance - NEAR_TAKE) / (FAR_TAKE - NEAR_TAKE))), mix = far * Math.PI / 2;
  return /** @type {[string, number][]} */ ([['n', far === 1 ? 0 : Math.cos(mix)], ['f', far === 0 ? 0 : Math.sin(mix)]]).filter(([, part]) => part > 0).map(([k, part]) => ({ name: `gun-${gun}-${k}${which}`, rate: speed, gain: gain * part, part }));
}
// Seconds of (near) silence at the start of a recording, less a millisecond: an mp3 begins with some.
export function onsetOf(data, sampleRate) {
  let peak = 0; for (const x of data) if (Math.abs(x) > peak) peak = Math.abs(x);
  if (!peak) return 0;
  return Math.max(0, data.findIndex(x => Math.abs(x) > peak * 0.12) / sampleRate - 0.001);
}
