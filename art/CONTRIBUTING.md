# Helping with the art

High Noon is a small western shooter that runs in a browser. All of it is drawn by code today. We are adding AI-made pictures on top (wood, sand, brick, metal, a mountain horizon, ...), kept tiny: **3 MB for everything**. You do not need to run the game, and you do not need to code.

What is still to make is in **[STATUS.md](STATUS.md)**. The prompt for each picture is in **[PROMPTS.md](PROMPTS.md)**.

## What to do (a few minutes per picture)

1. **Pick** assets marked `OPEN` in [STATUS.md](STATUS.md). To avoid doubles, open an issue called "Art: brick, canvas" with the names you take (optional but friendly).
2. **Copy the prompt** from [PROMPTS.md](PROMPTS.md) into an image generator (ChatGPT, Gemini, Midjourney, anything). Use it **unchanged**, in a **new chat for each picture**: the style sentence at the end is what keeps all the pictures looking like one set.
3. **Check the picture** (below). Ask again if it fails; three tries is normal.
4. **Name it after the asset**: `brick.png`, `matcap-steel.jpg`, `backdrop-hills.webp`. Any size and format is fine, bigger is better. Do not edit it by hand: the tool crops, scales, makes edges repeat and cuts out the green.
5. **Hand it in**: open a pull request that adds the files to `art/submissions/<your name>/` (see [that folder](submissions/README.md)), or attach them to an issue, or send them to whoever runs the game.
6. **Say which generator made them** ("Gemini", "ChatGPT", ...). It is written into the credits list.

## Checking a picture

| Kind | Good | Send it back if |
|---|---|---|
| **tile** (wood, sand, brick, ...) | square; evenly lit; calm mid tones; the pattern runs off all four edges | shadows, highlights, a darker corner, a border or frame, one big object in the middle, text |
| **matcap** (steel, brass, ...) | one sphere, centred, filling about 90 % of the width, on flat pure green (#00FF00), light from the upper left | the green is a different green or a gradient, the sphere is cut off, there is a floor or a shadow |
| **backdrop** (mesas, hills) | very wide; land inside the middle third; flat pure green sky; pale haze at the bottom | clouds, a sun or a gradient in the sky, buildings, the land touching the top or bottom |

## If you have a coding assistant

Give it this:

```
You are helping with the art for "High Noon", a low-poly western team shooter that runs in a web
browser (https://github.com/si-ve/high-noon, branch "art"). Make the pictures that are still open.

1. Read art/STATUS.md and take the assets marked OPEN (ask me which, or take the first five).
2. For each one, give its prompt from art/PROMPTS.md to the image generator exactly as written, in a
   fresh conversation, one picture per conversation. Do not shorten or restyle the prompt.
3. Look at every result. Throw it away and ask again (up to 3 tries) if: text, logos, people or a
   frame appear; a tile has shadows, highlights, a vignette or a visible line where it would repeat;
   a sphere is not centred on flat pure green (#00FF00); a backdrop has a gradient sky, not flat green.
4. Save each accepted picture under exactly the asset's name, as png, jpg or webp.
5. Put them in art/submissions/<my name>/ and open a pull request, or give them to me. Say which
   generator made them.
Never use real people, brands, logos or copyrighted characters. Do not change the game code.
```

## For whoever runs the game

```
npm install
npx playwright install chromium          # once
npm run art -- --from art/submissions/<name> --source "ChatGPT"
```

That writes the WebP files and `manifest.json` to `public/art/`, updates [STATUS.md](STATUS.md) and [PROMPTS.md](PROMPTS.md), and draws `test-output/art-sheet.png`: **look at it** (tiles are shown 3 × 3 so a seam shows). Then commit `public/art/` and `art/STATUS.md`. The game does not load these files yet; that is the next step once there is a set to try.

## Rules

- Only send pictures you are allowed to share. No real people, no brands or logos, no copyrighted characters. By sending a picture you let this project use it.
- Check that your generator's terms allow this use (free plans are sometimes limited). AI-made pictures are probably not protected by copyright, and this repository is public, so anyone may reuse them.
- Picture metadata (including generator marks stored in the file) is dropped when the tool re-encodes the picture.
