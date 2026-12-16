// The art we ask AI image generators for, in one place. The prompt pack (art/PROMPTS.md), the status board
// (art/STATUS.md; both written by `npm run art:docs`) and the ingest tool (`npm run art`) all read this, so names,
// sizes and budgets cannot drift apart.
//
// kind: 'tile'     seamless square texture, multiplied over the colours of a surface
//       'matcap'   a lit sphere: a surface that looks like metal or polished wood without any lights
//       'backdrop' a wide strip of distant land wrapped around the map; the green sky is cut out
//       'swatches' a grid of small material samples on one sheet, cut apart and laid out again as one picture of cells
//                  (an atlas), each cell made to repeat and kept as a pattern around middle grey (see detail() in
//                  tools/art-logic.js); cells: [name, strength, turn a quarter, keep its tint] in reading order
// size: [width, height] of the file that goes into the game. maxKB: the most one file may weigh.
// round: 1 is what the first pass of the game uses, 2 is what comes next. Keep the assets in order of rounds.

export const STYLE = 'Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.';
export const KEY = [0, 255, 0];                     // the flat green that is cut out
export const TOTAL_BUDGET_KB = 3072;                // everything in public/art together

const tile = (subject, extra = {}) => ({
  kind: 'tile', round: 1, size: [512, 512], maxKB: 80, quality: 82,
  prompt: `Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). ${subject}. `
    + 'Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). '
    + 'The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. '
    + STYLE,
  ...extra,
});

const matcap = (material, extra = {}) => ({
  kind: 'matcap', round: 1, size: [256, 256], maxKB: 30, quality: 90,
  prompt: 'A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. '
    + 'The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. '
    + 'Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. '
    + `Material: ${material}. ` + STYLE,
  ...extra,
});

const backdrop = (land, extra = {}) => ({
  kind: 'backdrop', round: 1, size: [2048, 512], maxKB: 250, quality: 80,
  prompt: `A very wide panoramic landscape illustration of ${land}, in several hazy layers (the farther ones paler and bluer-violet: atmospheric perspective), `
    + 'in a very wide picture (16:9 or wider) with the horizon about halfway up and everything inside the middle third of the height, because the top and bottom are cropped away. The sky above the land is one flat, solid, pure green (#00FF00): no clouds, no sun, no gradient. The haze between the layers is violet-grey or sand-coloured, never green. '
    + 'Below the land the picture ends in plain pale sand-coloured haze (#E8C89A). The left and right edges must match so that the picture can wrap around a cylinder. No buildings. '
    + STYLE,
  ...extra,
});

export const ASSETS = {
  // Round one
  planks: tile('Weathered horizontal wooden planks, six or seven boards one above the other, visible grain, a few nail heads and hairline cracks, slight differences in tone from board to board, sun-bleached grey-brown, low saturation', { use: 'building walls, boardwalks, crates' }),
  sand: tile('Dry desert dirt and fine sand with tiny pebbles and faint cracks, pale tan, very low contrast, no footprints, no wheel tracks, no plants', { use: 'the street and the ground' }),
  adobe: tile('Rough sandy stucco or adobe plaster wall with soft patches, a few small chips and faint hairline cracks, warm light beige, low contrast', { use: 'plastered and stone buildings' }),
  brick: tile('Old fired bricks in running bond with pale mortar, worn and slightly uneven, soot-faded red-brown, low saturation', { use: 'the red buildings, chimneys' }),
  canvas: tile('Coarse woven canvas cloth with visible warp and weft threads, off-white, one even weave all over, completely clean: NO stains, NO marks, NO dirt, NO patches, NO folds, so that no single spot stands out', { use: 'awnings, tents, sacks' }),
  rock: tile('Layered sandstone canyon rock with horizontal strata in tan, ochre and rust red, rough surface, low contrast', { use: 'the mine, cliffs, the creek' }),
  'rust-metal': tile('Dark worn cast-iron plate with with fine, evenly spread orange rust speckles and mottling over the whole surface, matte, low contrast: NO large distinct rust patches, NO rivets, NO deep scratches, so that no single spot stands out', { use: 'the train, the water tower, Gatling guns' }),
  'matcap-steel': matcap('dark, slightly blued gun steel with fine wear on the highlights, satin finish, faint brushed streaks', { use: 'revolver, rifle and shotgun barrels' }),
  'matcap-brass': matcap('old brass, warm yellow-gold with gentle tarnish, semi-gloss', { use: 'hammers, trim, cartridges' }),
  'matcap-walnut': matcap('polished dark walnut wood, fine grain visible, glossy varnish with a soft highlight', { use: 'grips and stocks' }),
  'backdrop-mesas': backdrop('distant desert mesas, buttes and low mountain ridges. Every mesa top and ridge line is bare rock (red-brown and tan, paler blue-violet farther away) with a clean, sharp edge against the sky: NO grass, NO bushes and NO green anywhere on the land, the only green in the whole picture is the sky', { note: 'two mesa tops keep a green tint, the source picture was only 1728 px wide; a retry painted bushes on a mesa top and left smudges, so this older one stays', use: 'the horizon all around the town' }),

  // Round two
  leather: tile('Worn brown leather with fine creases, soft scuffs and a little edge wear, even mid-brown tone', { round: 2, use: 'holsters, belts, boots, saddles' }),
  felt: tile('Dense wool felt with fine soft fibres, evenly dyed, a neutral mid-grey so that the game can tint it any colour, faint wear', { round: 2, use: 'hats, vests' }),
  fabric: tile('Plain cotton cloth with a fine weave and a few soft wrinkles, a neutral light grey so that the game can tint it any colour', { round: 2, use: 'shirts, bandanas, sleeves' }),
  shingles: tile('Weathered wooden roof shingles in overlapping rows, some curled or cracked, grey-brown, low saturation', { round: 2, use: 'roofs' }),
  'wood-dark': tile('Dark stained wooden boards running vertically, close grain, a few knots, deep brown, low contrast', { round: 2, use: 'barrels, the bar, furniture' }),
  cobble: tile('Rough grey flagstones or cobblestones with dark mortar gaps, worn and uneven, low saturation', { round: 2, use: 'steps, the mine floor, the bank' }),
  hay: tile('Dry golden straw or hay, tangled stalks lying in all directions, evenly lit', { round: 2, use: 'the stables, hay bales' }),
  cactus: tile('Green cactus skin with vertical ribs and tiny pale spines in rows, desaturated sage green', { round: 2, note: 'very regular stripes; fine for a thin cactus, a more organic skin would be better', use: 'cacti' }),
  water: tile('Calm creek water seen from straight above, soft ripples and gentle light streaks, muted teal', { round: 2, use: 'the creek on Nugget Creek' }),
  'matcap-iron': matcap('black cast iron, slightly rough, with soft grey highlights and a hint of rust at the edges', { round: 2, use: 'Gatling guns, stoves, the train' }),
  'matcap-nickel': matcap('bright nickel-plated metal, cool silver with warm reflections, lightly worn', { round: 2, use: 'plated revolvers, buckles, badges' }),
  'matcap-red-paint': matcap('glossy red enamel paint, slightly chipped, with a soft white highlight', { round: 2, use: 'dynamite, powder kegs' }),
  'backdrop-hills': backdrop('rolling green and brown hills with scattered pine trees and one far mountain range. The far mountains are pale blue-violet and bare, with a clean, sharp ridge line against the sky and NO green on them; only the near hills are green, and the only green behind the land is the sky', { round: 2, note: 'drier than the prompt asks for (few green hills); the source picture was only 1728 px wide', use: 'the horizon of Nugget Creek' }),

  // Round three: what the rebuilt Dusty Gulch adds (railway, tunnel portals, the Bank's vault, the court stockade, the cool south half)
  gravel: tile('Railway ballast: crushed angular grey stones about the size of a thumb, tightly packed, a little sand between them, dull grey and pale tan, low contrast', { round: 3, use: 'the railway bed between and beside the rails' }),
  'stone-blocks': tile('Large squared limestone blocks laid in courses with narrow dark joints, rough chiselled faces, slightly different tones from block to block, pale grey-beige, low saturation', { round: 3, use: 'the tunnel portals, the Bank, the vault, the signal tower foot' }),
  'painted-boards': tile('Old wooden boards running horizontally, covered in peeling whitewash paint that shows grey wood underneath, a few nail heads, a neutral light grey so that the game can tint it any colour', { round: 3, use: 'the cool south half of the town, the pump house, the Depot' }),
  'vault-steel': tile('Heavy riveted steel plates joined by seams with rows of round rivets, dark blue-grey painted iron, a little wear on the edges, matte', { round: 3, use: 'the Bank vault, the water tank bands, the boxcar' }),
  palisade: tile('A wall of upright rough logs standing side by side, bark and grain visible, small gaps between logs, weathered brown-grey, low contrast', { round: 3, use: 'the stockade round each team\'s court' }),
  'roof-clay': tile('Curved clay roof tiles in overlapping rows, sun-faded terracotta with moss-free chips and uneven tones, muted orange-brown, low saturation', { round: 3, use: 'the roofs of the south half of the town' }),
  'matcap-copper': matcap('polished copper with a soft green-brown patina in the crevices, semi-gloss, warm orange highlights', { round: 3, use: 'the boiler, the signal lamps, the water tower pipes' }),

  // Round four: the finishes of the guns in your hands (art/guns/). One sheet of nine swatches, cut into one atlas.
  'gun-finishes': {
    kind: 'swatches', round: 4, size: [384, 384], grid: [3, 3], inset: 0.13, maxKB: 30, quality: 80,
    cells: [['walnut', 1, true, false], ['hickory', 1, true, false], ['blued', 1.6, false, false], ['case-hardened', 0.9, false, true], ['nickel', 1.1, false, false], ['brass', 1.4, false, false], ['bone', 1.2, true, false], ['leather', 0.9, false, false], ['iron', 1.3, false, true]],
    prompt: 'Create an image (an actual generated picture, not a description). A flat 3 by 3 grid of nine square material swatches for gun finishes, separated by thin pure green (#00FF00) lines, each swatch filling its square edge to edge, seen straight on, flat even lighting, no shadows, no objects, no highlights. The swatches, in reading order: (1) dark walnut gun-stock wood with fine straight grain; (2) pale hickory wood with warm grain; (3) blued steel, dark blue-black with subtle wear and a few tiny scratches; (4) case-hardened steel with swirling blue, purple and straw-yellow colours; (5) engraved nickel-plated steel with fine scroll engraving; (6) aged brass with small dents and dull patina; (7) white bone grip material with faint cracks and tiny pores; (8) rawhide-wrapped leather with visible stitching; (9) worn dark cast iron with a little rust. Hand-painted, slightly stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, true proportions of the real guns but a little chunky and simplified, clean readable silhouettes, slightly desaturated warm palette, not photorealistic. No text, no labels, no numbers, no logos, no people, no hands.',
    use: 'the guns in your hands: wood grain, bluing, case-hardening, engraving, brass, bone',
  },
};

export const nameOf = file => file.replace(/\.[^.]+$/, '').toLowerCase();
