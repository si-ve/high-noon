# The Almighty Piñata: design

Simon asked to take over the piñata of the Godot fork (`high-noon-internal`, v1.1.9). Only the idea and the rules come from there. The
fork has no licence, so its model, sounds, voice lines and texts are not copied: everything here is made anew.

## Rules
- Team Deathmatch and Gun Game only, while the match runs. The host can switch it off (`pinata`, on at first, remembered).
- It hangs on neutral ground: about as far from one camp as from the other, on a spot people can walk to, under the open sky if there is one.
- Only the knife breaks it, and only with a stroke that meets no enemy. It takes three to five strokes; nobody is told how many.
- Whoever strikes last is **MEGA** for 30 seconds: 200 armor, five times the damage, light feet (a quarter of the usual gravity), and in a
  Team Deathmatch the best of every slot, loaded.
- Then they blow up like the piñata: 260 damage in the middle, nothing 9 m away, own side spared, no point lost. Somebody who is killed
  before goes off where they fall. Kills of the blast count.

## What differs from the fork, and why
| | Fork | Here | Why |
|---|---|---|---|
| First one | after 3 to 5 minutes | after 45 to 75 seconds | bots end a Team Deathmatch here in 3 to 4½ minutes; it would hardly ever hang |
| The next | 3 to 5 minutes later | 90 to 150 seconds after the last broke | the same |
| Guns | every gun | Evans, Twin Colts, dynamite, knife | one weapon a slot here, and a phone has no room for fourteen buttons |
| Gun Game | every gun, taken away again at once | you keep the gun of your step | the ladder decides there |
| Light | its own lamp | none | one point light is the limit for phones |
| Voice | recorded | the browser's announcer, like all our lines | no licence |

Five times the damage goes for what is carried (guns, knife, throwables), not for the Gatling, kegs, horses or fire breath.
Light feet reach roofs, and from a roof the 6 m walls round the map: so nobody with light feet gets past the map's edge
(`boxes.size`, in `shared/physics.js`, for the server and the browser's prediction alike). On horseback feet are not light.

## Bots
After 12 seconds (people first) every other bot within 30 m that sees no enemy goes there and strikes every 2 seconds.

## Left out
The question "piñata on or off" in the vote, and a count of broken piñatas in the hall of fame. The award at the end of the match has one.
