# Cigarette combos: design

## Intent

The cigarette (Z / 🚬) gets hidden combinations: easter eggs, good, bad and risky. Players find them by playing and tell each other. Nobody is told in advance; a short pop-up appears when one fires.

**Goals:** 14 combos that feel logically connected to their trigger, work the same on laptop and phone, and make stories in the room.

**Not wanted:** new buttons, a mention in the in-game guide or tips, bots that smoke, anything on the big screen, the rare random "Mystery Tobacco" (dropped).

**Would be a failure:** a combo that decides matches, fires over and over, or can't be noticed by the player it happened to.

## Rules for all combos

- **Once per player per match** (all rounds together), per combo. It counts as used only when it fires; a risky one is used up whichever way it goes.
- Used combos are reset when a match starts. A player who drops out and rejoins the same match keeps their list.
- **Off in the warm-up and during buy time**: combos fire only during a round and its closing seconds.
- Peace Pipe needs both smokers to still have it. Got a Light works if only one does.
- One cigarette can fire several combos at once.
- "Smoking" means the 6 s after lighting up.
- A cigarette, its flame and its horse **never kill**: that damage stops at 1 health. A powder keg and a thrown stick are real explosives and can kill.
- The pop-up goes only to the smoker and to anyone the combo acts on.
- A cigarette given to a horse can fire only Nicotine Horse.
- Everything still running (keg hiss, peace, reveal, short fuse, hooked horse, cough count, wet tobacco) ends with the round.

## The combos

| # | Name | Trigger | Effect | Pop-up |
|---|---|---|---|---|
| 1 | Last Smoke | Last one alive on your team (which had at least 2 at round start) | Enemies show on your minimap for 2 s; steady hand for 12 s, even if it isn't due yet | "Nobody left to share it with." |
| 2 | Got a Light? | Two teammates smoking within 2.5 m | Each gets +15 health (up to 100) | "Smokes better in company." |
| 3 | Cool Guys | Smoking, and looking away from the planted bundle when it blows | That blast does you no damage | "Didn't even look." |
| 4 | Rope Burn | Light up while a lasso drags you | The rope snaps | "Burned right through." |
| 5 | Peace Pipe | Two enemies within 4 m, facing each other, both smoking | For 6 s neither can hurt the other | "Not today, partner." |
| 6 | No Smoking! | Light up within 2 m of an intact keg | It hisses for 3 s, then blows as if you had shot it | "Can't you read?!" |
| 7 | Three on a Match | Third different teammate to light up within 5 s | The enemy sees you through walls for 3 s | "Third light is bad luck." |
| 8 | Smoker's Cough | Your third cigarette in one round | A loud cough everyone nearby hears, even while you sneak | "*KOFF KOFF*" |
| 9 | Soggy | Light up while wading (Nugget Creek) | No steady hand, and your next cigarette fizzles | "Wet tobacco." |
| 10 | Firewater | Light up while still tipsy from whiskey (4 s) | 75 %: a flame burns enemies within 3 m in front of you for 30. 25 %: you lose 15 | "Don't breathe near the flame!" |
| 11 | Playing It Cool | Smoke while Wanted | Bounty +$200; alive at the end of the round, you get the $200 | "They'll pay more for that face." |
| 12 | Short Fuse | Light up with a dynamite stick in hand | Your next throw: 1.2 s fuse instead of 2.5, 8 m radius instead of 6, and it can hurt you too | "That fuse looks short..." |
| 13 | Nicotine Horse | Give a horse its second cigarette of the round | Your next ride on it: 50 % much faster for the rest of the round, 50 % it throws you off (10 damage) | "Gaul is hooked." |
| 14 | Stare-down | Light up during the showdown countdown | 50 %: your opponent's view sways for 4 s after DRAW. 50 %: yours does | "Who blinks first?" |

## One change to today's cigarette

Enemies will **see your smoke puffs** in the world. Your line and its voice stay with your team. Without this, Peace Pipe and Stare-down would be invisible to the other side. Walls still hide the puffs.

## Approaches

1. **One combo module on the server (chosen).** All triggers, limits and numbers in one place, called when someone lights up and at the few moments that need it (blast, mount, throw, round end). The browser only shows what the server decided. Easy to tune or switch one off.
2. **Each combo inside its own feature** (kegs, horses, showdown...). Less new structure, but the shared once-per-match rule and the numbers end up scattered.
3. **Detect in the browser.** Rejected: players would see different things and could cheat.

## Constraints

- The server decides every effect, including the dice, using the game's own random source so tests can fix the outcome.
- Events are filtered by team today; a filter for a single player is needed for pop-ups.
- Movement is predicted in the browser, so the faster horse must be known there too.

## Testing

A server test for each combo (fires, does not fire just outside its condition, does not fire twice in a match), and a browser stage showing a pop-up.

## Left to the builder

Pop-up look and placement, the cough and flame sounds and visuals, file and function names.
