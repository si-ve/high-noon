# Art prompts

Generated from `art/specs.js` by `npm run art:docs`: change the specs, not this file. What is still open is in [STATUS.md](STATUS.md); how to help is in [CONTRIBUTING.md](CONTRIBUTING.md).

1. Paste one prompt into an image generator (ChatGPT, Gemini, Midjourney, ...), a new chat for each asset.
2. Save the picture as the file name shown. Any size and format (PNG, JPG, WebP) is fine; bigger is better.
3. Put the files in `art/incoming/` (then `npm run art`) or, to hand them in, in `art/submissions/<your name>/`.
4. Look at `test-output/art-sheet.png` (written by `npm run art`) before anything is used.

Budget: 3072 KB for everything together. If a picture comes out wrong, ask again; the style is in every prompt so the set stays consistent.

## Surface textures

Square pictures that repeat. They are multiplied over the colours the town already has, so they are kept calm and mid-toned.

### planks.png

Round 1. Used for: building walls, boardwalks, crates. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Weathered horizontal wooden planks, six or seven boards one above the other, visible grain, a few nail heads and hairline cracks, slight differences in tone from board to board, sun-bleached grey-brown, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### sand.png

Round 1. Used for: the street and the ground. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Dry desert dirt and fine sand with tiny pebbles and faint cracks, pale tan, very low contrast, no footprints, no wheel tracks, no plants. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### adobe.png

Round 1. Used for: plastered and stone buildings. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Rough sandy stucco or adobe plaster wall with soft patches, a few small chips and faint hairline cracks, warm light beige, low contrast. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### brick.png

Round 1. Used for: the red buildings, chimneys. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Old fired bricks in running bond with pale mortar, worn and slightly uneven, soot-faded red-brown, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### canvas.png

Round 1. Used for: awnings, tents, sacks. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Coarse woven canvas cloth with visible warp and weft threads, off-white, one even weave all over, completely clean: NO stains, NO marks, NO dirt, NO patches, NO folds, so that no single spot stands out. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### rock.png

Round 1. Used for: the mine, cliffs, the creek. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Layered sandstone canyon rock with horizontal strata in tan, ochre and rust red, rough surface, low contrast. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### rust-metal.png

Round 1. Used for: the train, the water tower, Gatling guns. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Dark worn cast-iron plate with with fine, evenly spread orange rust speckles and mottling over the whole surface, matte, low contrast: NO large distinct rust patches, NO rivets, NO deep scratches, so that no single spot stands out. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### leather.png

Round 2. Used for: holsters, belts, boots, saddles. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Worn brown leather with fine creases, soft scuffs and a little edge wear, even mid-brown tone. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### felt.png

Round 2. Used for: hats, vests. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Dense wool felt with fine soft fibres, evenly dyed, a neutral mid-grey so that the game can tint it any colour, faint wear. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### fabric.png

Round 2. Used for: shirts, bandanas, sleeves. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Plain cotton cloth with a fine weave and a few soft wrinkles, a neutral light grey so that the game can tint it any colour. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### shingles.png

Round 2. Used for: roofs. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Weathered wooden roof shingles in overlapping rows, some curled or cracked, grey-brown, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### wood-dark.png

Round 2. Used for: barrels, the bar, furniture. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Dark stained wooden boards running vertically, close grain, a few knots, deep brown, low contrast. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### cobble.png

Round 2. Used for: steps, the mine floor, the bank. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Rough grey flagstones or cobblestones with dark mortar gaps, worn and uneven, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### hay.png

Round 2. Used for: the stables, hay bales. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Dry golden straw or hay, tangled stalks lying in all directions, evenly lit. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### cactus.png

Round 2. Used for: cacti. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Green cactus skin with vertical ribs and tiny pale spines in rows, desaturated sage green. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### water.png

Round 2. Used for: the creek on Nugget Creek. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Calm creek water seen from straight above, soft ripples and gentle light streaks, muted teal. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### gravel.png

Round 3. Used for: the railway bed between and beside the rails. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Railway ballast: crushed angular grey stones about the size of a thumb, tightly packed, a little sand between them, dull grey and pale tan, low contrast. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### stone-blocks.png

Round 3. Used for: the tunnel portals, the Bank, the vault, the signal tower foot. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Large squared limestone blocks laid in courses with narrow dark joints, rough chiselled faces, slightly different tones from block to block, pale grey-beige, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### painted-boards.png

Round 3. Used for: the cool south half of the town, the pump house, the Depot. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Old wooden boards running horizontally, covered in peeling whitewash paint that shows grey wood underneath, a few nail heads, a neutral light grey so that the game can tint it any colour. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### vault-steel.png

Round 3. Used for: the Bank vault, the water tank bands, the boxcar. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Heavy riveted steel plates joined by seams with rows of round rivets, dark blue-grey painted iron, a little wear on the edges, matte. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### palisade.png

Round 3. Used for: the stockade round each team's court. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). A wall of upright rough logs standing side by side, bark and grain visible, small gaps between logs, weathered brown-grey, low contrast. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### roof-clay.png

Round 3. Used for: the roofs of the south half of the town. Ends up 512×512, at most 80 KB. Status: done (Gemini).

```
Seamless tileable texture, perfectly square, seen straight on (flat, orthographic: no perspective, no vanishing point). Curved clay roof tiles in overlapping rows, sun-faded terracotta with moss-free chips and uneven tones, muted orange-brown, low saturation. Even, flat lighting with NO cast shadows, NO highlights and NO vignette; the tones stay mid-range (no pure black, no pure white). The pattern runs off every edge and must continue seamlessly: the left edge matches the right edge and the top edge matches the bottom edge. No border, no frame, no objects. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

## Metal, wood and paint for the guns and props

A lit ball. The game paints a gun with it, so it looks like steel or wood without any lights.

### matcap-steel.png

Round 1. Used for: revolver, rifle and shotgun barrels. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: dark, slightly blued gun steel with fine wear on the highlights, satin finish, faint brushed streaks. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-brass.png

Round 1. Used for: hammers, trim, cartridges. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: old brass, warm yellow-gold with gentle tarnish, semi-gloss. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-walnut.png

Round 1. Used for: grips and stocks. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: polished dark walnut wood, fine grain visible, glossy varnish with a soft highlight. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-iron.png

Round 2. Used for: Gatling guns, stoves, the train. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: black cast iron, slightly rough, with soft grey highlights and a hint of rust at the edges. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-nickel.png

Round 2. Used for: plated revolvers, buckles, badges. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: bright nickel-plated metal, cool silver with warm reflections, lightly worn. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-red-paint.png

Round 2. Used for: dynamite, powder kegs. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: glossy red enamel paint, slightly chipped, with a soft white highlight. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### matcap-copper.png

Round 3. Used for: the boiler, the signal lamps, the water tower pipes. Ends up 256×256, at most 30 KB. Status: done (Gemini).

```
A single perfect sphere (a "material ball" for a matcap), centred in a square image on a flat, solid, pure green (#00FF00) background, seen straight on with an orthographic camera. The sphere fills about 90 percent of the image width. No floor, no cast shadow, nothing reflected from the background. Soft studio light: a large soft key light from the upper left, a warm orange bounce from the lower right, a thin rim light. Material: polished copper with a soft green-brown patina in the crevices, semi-gloss, warm orange highlights. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

## The horizon

A wide strip of distant land that goes around the map. The green is cut out by the tool.

### backdrop-mesas.png

Round 1. Used for: the horizon all around the town. Ends up 2048×512, at most 250 KB. Status: done (Gemini).

```
A very wide panoramic landscape illustration of distant desert mesas, buttes and low mountain ridges. Every mesa top and ridge line is bare rock (red-brown and tan, paler blue-violet farther away) with a clean, sharp edge against the sky: NO grass, NO bushes and NO green anywhere on the land, the only green in the whole picture is the sky, in several hazy layers (the farther ones paler and bluer-violet: atmospheric perspective), in a very wide picture (16:9 or wider) with the horizon about halfway up and everything inside the middle third of the height, because the top and bottom are cropped away. The sky above the land is one flat, solid, pure green (#00FF00): no clouds, no sun, no gradient. The haze between the layers is violet-grey or sand-coloured, never green. Below the land the picture ends in plain pale sand-coloured haze (#E8C89A). The left and right edges must match so that the picture can wrap around a cylinder. No buildings. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

### backdrop-hills.png

Round 2. Used for: the horizon of Nugget Creek. Ends up 2048×512, at most 250 KB. Status: done (Gemini).

```
A very wide panoramic landscape illustration of rolling green and brown hills with scattered pine trees and one far mountain range. The far mountains are pale blue-violet and bare, with a clean, sharp ridge line against the sky and NO green on them; only the near hills are green, and the only green behind the land is the sky, in several hazy layers (the farther ones paler and bluer-violet: atmospheric perspective), in a very wide picture (16:9 or wider) with the horizon about halfway up and everything inside the middle third of the height, because the top and bottom are cropped away. The sky above the land is one flat, solid, pure green (#00FF00): no clouds, no sun, no gradient. The haze between the layers is violet-grey or sand-coloured, never green. Below the land the picture ends in plain pale sand-coloured haze (#E8C89A). The left and right edges must match so that the picture can wrap around a cylinder. No buildings. Hand-painted, stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, a slightly desaturated warm desert palette, not photorealistic. No text, no logos, no people.
```

## Finishes for the guns in your hands

A grid of small material samples on one sheet. The tool cuts the cells apart, makes each repeat, and keeps only its pattern, which the game lays over the colours of the guns.

### gun-finishes.png

Round 4. Used for: the guns in your hands: wood grain, bluing, case-hardening, engraving, brass, bone. Ends up 384×384, at most 30 KB. Status: done (Gemini).

```
Create an image (an actual generated picture, not a description). A flat 3 by 3 grid of nine square material swatches for gun finishes, separated by thin pure green (#00FF00) lines, each swatch filling its square edge to edge, seen straight on, flat even lighting, no shadows, no objects, no highlights. The swatches, in reading order: (1) dark walnut gun-stock wood with fine straight grain; (2) pale hickory wood with warm grain; (3) blued steel, dark blue-black with subtle wear and a few tiny scratches; (4) case-hardened steel with swirling blue, purple and straw-yellow colours; (5) engraved nickel-plated steel with fine scroll engraving; (6) aged brass with small dents and dull patina; (7) white bone grip material with faint cracks and tiny pores; (8) rawhide-wrapped leather with visible stitching; (9) worn dark cast iron with a little rust. Hand-painted, slightly stylised look for a low-poly western video game: soft painterly shading with a gentle brush texture, true proportions of the real guns but a little chunky and simplified, clean readable silhouettes, slightly desaturated warm palette, not photorealistic. No text, no labels, no numbers, no logos, no people, no hands.
```

