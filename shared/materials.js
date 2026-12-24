// What the boxes of a map are made of. The map says colour and kind; this says the surface (the browser paints it with the
// tile of that name, public/js/surfaces.js) and whether it burns (server/blaze.js). [tile, metres per repeat]; a colour
// beats the kind.
export const BY_COLOR = {
  '#5c4033': ['palisade', 2.4],                                   // the stockade round the town
  '#a8452f': ['brick', 1.6],                                      // the red houses
  '#c9b27c': ['stone-blocks', 2.2], '#6f6a60': ['stone-blocks', 2.2], '#9a9488': ['stone-blocks', 2.2], '#6f6a5e': ['stone-blocks', 2.2],
  '#d9cfba': ['adobe', 3], '#7c8a97': ['painted-boards', 2],
  '#555b61': ['vault-steel', 1.6], '#4a4d55': ['vault-steel', 1.6], '#5a5a5a': ['rust-metal', 1.6],
  '#c8a165': ['adobe', 3], '#d9cdb0': ['canvas', 1.2],
  '#c98f5f': ['adobe', 3], '#b5784c': ['adobe', 3], '#d6a273': ['adobe', 3], '#ece2cc': ['adobe', 3], '#cfc4ac': ['adobe', 3], '#e3d6b8': ['adobe', 3], '#d9b48a': ['adobe', 4],   // San Perdido: red clay and whitewash
  '#a8553a': ['roof-clay', 1.4], '#8a4a36': ['roof-clay', 1.4], '#a08a70': ['stone-blocks', 2.2],
  '#6b4423': ['planks', 2], '#7a5a3a': ['planks', 2], '#8a5a33': ['planks', 2],
  '#4a3320': ['shingles', 1.4], '#5a3a20': ['shingles', 1.4], '#3d3a36': ['roof-clay', 1.4],
};
export const BY_KIND = { rock: ['rock', 4], roof: ['shingles', 1.4], wall: ['planks', 2], building: ['planks', 2], prop: ['wood-dark', 1.6], cover: ['planks', 1.2] };

// Burning Habit: wood, shingles and canvas burn; brick, stone, adobe, metal and rock do not. A keg is powder (it blows).
const BURNS = new Set(['palisade', 'painted-boards', 'canvas', 'planks', 'shingles', 'wood-dark']);
export const tileOf = box => (BY_COLOR[box.color] ?? BY_KIND[box.kind] ?? [])[0] ?? null;
export const burns = box => box.kind !== 'keg' && BURNS.has(tileOf(box));
