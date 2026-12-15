// Which painted tile (public/art) covers which box of a map. The map says colour and kind; this says what the surface is made of.
// [tile, metres per repeat]. A colour beats the kind; a box with neither keeps the old procedural grain or rock.
const BY_COLOR = {
  '#5c4033': ['palisade', 2.4],                                   // the stockade round the town
  '#a8452f': ['brick', 1.6],                                      // the red houses
  '#c9b27c': ['stone-blocks', 2.2], '#6f6a60': ['stone-blocks', 2.2], '#9a9488': ['stone-blocks', 2.2], '#6f6a5e': ['stone-blocks', 2.2],
  '#d9cfba': ['adobe', 3], '#7c8a97': ['painted-boards', 2],
  '#555b61': ['vault-steel', 1.6], '#4a4d55': ['vault-steel', 1.6], '#5a5a5a': ['rust-metal', 1.6],
  '#c8a165': ['adobe', 3], '#d9cdb0': ['canvas', 1.2],
  '#6b4423': ['planks', 2], '#7a5a3a': ['planks', 2], '#8a5a33': ['planks', 2],
  '#4a3320': ['shingles', 1.4], '#5a3a20': ['shingles', 1.4], '#3d3a36': ['roof-clay', 1.4],
};
const BY_KIND = { rock: ['rock', 4], roof: ['shingles', 1.4], wall: ['planks', 2], building: ['planks', 2], prop: ['wood-dark', 1.6], cover: ['planks', 1.2] };

// How much of the picture's pattern shows on top of the colour (see art.detail). Soft pictures need more, to read at all.
const STRENGTH = { adobe: 2.6, 'vault-steel': 2.2, planks: 1.6, 'wood-dark': 1.6, 'stone-blocks': 1.4, rock: 1.5, palisade: 1.4, 'rust-metal': 2, canvas: 1.6 };

export function surfaceOf(box) {
  const [tile, metres] = BY_COLOR[box.color] ?? BY_KIND[box.kind] ?? [];
  return tile ? { tile, metres, strength: STRENGTH[tile] ?? 1 } : null;
}
