# Mobile controls

**Request (2026-12-14):** "we want mobile support. The game needs smart phone controls. Orient on pubg mobile for how it should be done."

**Who:** colleagues at a team event who play on their own phone, in the same match as colleagues on laptops.

**Goal:** a phone on the same Wi-Fi scans the QR code and can do everything a laptop player can, with two thumbs.

**Not goals:** a native app, portrait play, a layout editor, a change to game rules, server or protocol.

## Approach

Touch controls are a second input source for the existing `input.js`; the game loop keeps reading the same
commands. A device whose main pointer is coarse (a finger) gets them; `?touch=1` / `?touch=0` overrides.

Considered and left out:
- *Analog movement* (any angle, any speed) needs new protocol fields and a change to shared physics and prediction.
  The joystick gives 8 directions with the two speeds the game already has.
- *Gyroscope aiming* needs a secure context (HTTPS). The LAN server is plain HTTP.
- *A separate mobile page* would double the HUD and drift from the desktop one.

## Controls (landscape, after PUBG Mobile's default layout)

| Where | Control | Behaviour |
|---|---|---|
| left half, lower | floating joystick | appears under the thumb; light push = sneak, full push = run; drag far up and let go = auto-run until the stick is touched again |
| anywhere else | swipe | look around |
| right, big | fire | hold to shoot; dragging it also looks. A quick tap always fires once |
| left, upper | second fire | as above |
| right | sights | toggles aim (long guns zoom, revolver aims) |
| right | jump, sneak (toggle), reload | |
| centre right | use | shown only when something can be done, labelled with it: Plant, Defuse, Ride, Get off, Man, Leave, Take; hold to plant/defuse |
| bottom centre | weapon slots, health, ammo | tap a slot to switch |
| top | shop, mark, shout, scores, settings | |
| when carried | lasso, whiskey | |
| warm-up | duel, switch team | |
| dead | tap the view for the next teammate; fly button for the free camera (stick flies) | |

## Comfort

- **Aim assist:** look speed drops to 45 % while the crosshair is close to a visible, living enemy. Never turns the
  view by itself, never through walls. Setting, default on.
- Settings on touch: look speed, aim assist, button size. Key bindings are hidden.
- Entering the game asks for full screen and landscape (iPhone Safari has no full screen; "Add to Home Screen" gives it).
- Held upright, the game shows "turn your phone".
- Pinch zoom, scrolling and long-press menus are off in the game.
- Phones start with shadows off and draw at no more than 1.5 device pixels per CSS pixel.
- Texts that name keys ("Hold E", "B opens the shop") name the buttons instead.
- A lost connection (phone locked) offers "tap to rejoin"; the server already recognises the browser.

## Proof

Pure mappings (stick, run lock, aim assist, texts, use label) and the input source have unit tests. A browser
stage drives an emulated phone with real multi-touch events. Real iPhones and Android phones still need a human.
