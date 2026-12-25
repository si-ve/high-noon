# Real-device checklist

The automatic checks drive an emulated phone in Chromium. They cannot see what a real phone does when its screen goes dark, when it
finds out that the Wi-Fi has no internet, or what Safari thinks of it. Go through this list on **one Android phone and one iPhone**
before an event, and after every change to the connection, the touch controls, sound or graphics. About 15 minutes a phone.

Write down: phone, system version, browser, date, version of the game (bottom of the join screen), and what failed.

## Set up

- [ ] Screen timeout to its **shortest** (15 or 30 s) for this test, so that a missing wake lock shows. Players set it long.
- [ ] Battery saver **on** for the first half, **off** for the second.
- [ ] A Wi-Fi **without internet** (a router with its cable pulled, or the host laptop's hotspot).

## Joining

- [ ] The QR code opens the game. The button counts up and says *Ride in*.
- [ ] Android asks whether to stay on a Wi-Fi without internet: *stay connected*. Without an answer, does it leave after a minute?
- [ ] Full screen and sideways after joining (Android). iPhone: from the home screen icon.
- [ ] `/check` says the device is ready.

## Staying in (the reason this list exists)

- [ ] Put the phone down for 2 minutes during a match, without touching it. The screen stays on and the player stays in.
- [ ] The same while dead, and in buy time.
- [ ] Lock the phone for 5 s and unlock: back in the round, same cowboy, same health.
- [ ] Lock it for 60 s: after 30 s the scoreboard shows 💤 and nobody can shoot it. Unlocked it is back with team, money and score.
- [ ] Switch to another app and back. Take a phone call.
- [ ] Walk out of the Wi-Fi and back in. *Reconnecting… (try n)* counts, then it is back by itself.
- [ ] Restart the server: *The server is restarting*, then back in.

## Playing

- [ ] Walk, look and shoot at the same time (three fingers). Drag the fire button to follow a target.
- [ ] Put the crosshair on an enemy without touching 🔥: it fires after a short moment, and stops when the crosshair leaves. Does it feel like help, or like somebody else is playing?
- [ ] Swipe along with somebody who walks to the side: the view helps you to stay on them, and stands still when the thumb does. Does it tug at the wrong one when two cross? Try Off, Mid and High in Settings: which one would you keep?
- [ ] Team Deathmatch, the piñata: tap the knife, hold 🔥 until it breaks. Can you steer with light feet? Does the picture stay smooth in the confetti?
- [ ] ☰ opens Scores, Guide and Settings; each is easy to hit, and ☰ closes it again.
- [ ] The vote after a match: every card is easy to hit.
- [ ] A light push of the stick is silent, a full one runs.
- [ ] No button lies under the notch, the rounded corners or the home bar.
- [ ] Swiping never scrolls, zooms, selects text or goes back a page.
- [ ] Sound plays after joining, and still plays after a call. The arcs show where shots come from.
- [ ] Ten minutes of play: frame rate (Settings), warm or hot, battery used.

## Afterwards

- [ ] `data/connections.log` on the host: no drop that nobody noticed, no `browser-error`.
- [ ] Screen timeout and battery saver back to what they were.
