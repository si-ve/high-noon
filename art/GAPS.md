# What the art does in the game, and where it falls short

Written after the first pass of wiring (`npm run art:tour` takes the pictures: `test-output/tour/`). The painted pictures in
`public/art/` are loaded by `public/js/art.js`; `public/js/surfaces.js` says which tile covers which box.

## In the game now
- **Walls, roofs, crates, rock** (every box of every map): one baked mesh per painted tile. The tile only adds its pattern
  to the colour the map gives the box ("detail" mode), so the warm north and the cool south of Dusty Gulch stay readable.
- **The horizon**: `backdrop-mesas` round Dusty Gulch, `backdrop-hills` round Nugget Creek, tinted with the time of day.
- **Ground**: `sand` multiplied over the painted field (pretty settings only). **Railway bed**: `gravel`. **Creek**: `water`.

## Tried, and left out
- **Matcaps on the guns in the hand.** The guns are one vertex-coloured mesh per material group; a matcap multiplied by those
  colours came out darker and flatter than the Phong shading it replaced (the part colours were authored for lamps, not for a
  picture of a lamp). To use matcaps the models have to be split by material (steel, brass, wood) with no vertex colours.

## Gaps (what to make or build next), most noticeable first
1. **Facade details.** Every house is a plain box: no windows, doors, trim, porch posts, cornices. The tiles cannot give
   that. Needs either modelled boxes (cheap) or a few painted strips: window, door, storefront, bank columns/vault door.
2. **Characters and horses.** `leather`, `felt` and `fabric` are not used: the people and horses are vertex-coloured and
   have no texture coordinates. Needs UVs on the skinned models first, then the art is there.
3. **Matcaps, all seven, are unused** (guns, Gatlings, the train, kegs, lamps). Same cause as above: split by material.
4. **The train** is flat colour. `rust-metal`, `vault-steel`, `planks` fit a boxcar and `matcap-iron`/`matcap-copper` the engine.
5. **`hay`, `cactus`** are unused: no bales on the map, the cacti are capsules without coordinates.
6. **Nugget Creek's walls and the mine** have no horizon strip of their own (the mine is a canyon: a rock wall or a sky
   strip would do); the endless ground beyond the field is still the old procedural dirt.
7. **Soft tiles** (`adobe`, `canvas`, `sand`) are low contrast on purpose; they needed a stronger "detail" setting
   (`STRENGTH` in `surfaces.js`) to show at all. If more pattern is wanted, remake them with a bolder prompt.

## Costs
- Draw calls in the lobby went from about 78 to about 91: each tile is its own baked mesh and is drawn twice with shadows.
  The browser check's limit is 110 now.
- A match on Dusty Gulch loads about 14 tiles and the backdrop, roughly 400 KB, once per page load.
