# Gun pictures

The guns in your hands are still built from shapes in public/js/viewmodel.js. Two things come from painted pictures:

- **Outlines.** The frames, grips, receivers and stocks of some guns are traced from painted side views. The game only
  carries the numbers (public/js/gunshapes.js, about 6 KB), not the pictures.
- **Finishes.** public/art/gun-finishes.webp (384 x 384, 3 x 3 cells) holds wood grain, bluing, case hardening,
  engraving and so on. Each gun part is multiplied by the cell its colour calls for (see FINISH_OF in viewmodel.js).
  The low graphics setting never fetches the picture, and without it the guns keep their plain colours.

## The sheets

The prompts are in PROMPTS.md. Save each picture as art/guns/incoming/<name>.jpg (revolvers, rifles, shotguns, props,
finishes, evans-shotgun). That folder is not in git: the sheets are big and the game does not need them.

## Tracing outlines

    node tools/trace-guns.js            # prints the outlines and draws test-output/guns/trace-<sheet>.png
    node tools/trace-guns.js --write    # also writes public/js/gunshapes.js
    node tools/trace-guns.js --only rifle,revolver

What gets traced is set in TRACES at the top of tools/trace-guns.js. For each gun it lists which painted gun to use,
the anchor (where the muzzle, the butt and the top of the barrel are in the game) and the parts. Each part is a box in
game metres, minus the boxes it should not cover, made of the materials it should keep. Check the trace picture
(wood orange, brass yellow, steel blue, light white, the outlines on top). Then look at the gun with
`node tools/gun-shots.js --only <id>`, which saves pictures in test-output/guns/.

A new sheet changes every outline, so screenshot the guns again before keeping them.
The pure functions are in tools/trace-logic.js (tested in test/trace.test.js).

## Rebuilding the finishes

    node tools/ingest-art.js --from <folder with gun-finishes.jpg> --source Gemini

The 'gun-finishes' entry in art/specs.js gives the grid, the cell order and, for each cell, its strength, whether to
turn it a quarter (the grain must run along the gun) and whether to keep its colour (case hardening and rust do). Each
cell is brought to middle grey, so that it adds only its pattern. The cell order must match FINISH in viewmodel.js.
