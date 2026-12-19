// Which painted tile (public/art) covers which box of a map. The map says colour and kind; this says what the surface is made of.
// The tables are in shared/materials.js (the server reads them too: what burns). A box with neither keeps the old
// procedural grain or rock.
import { BY_COLOR, BY_KIND } from '../../shared/materials.js';

// How much of the picture's pattern shows on top of the colour (see art.detail). Soft pictures need more, to read at all.
const STRENGTH = { adobe: 2.6, 'vault-steel': 2.2, planks: 1.6, 'wood-dark': 1.6, 'stone-blocks': 1.4, rock: 1.5, palisade: 1.4, 'rust-metal': 2, canvas: 1.6 };

export function surfaceOf(box) {
  const [tile, metres] = BY_COLOR[box.color] ?? BY_KIND[box.kind] ?? [];
  return tile ? { tile, metres, strength: STRENGTH[tile] ?? 1 } : null;
}
