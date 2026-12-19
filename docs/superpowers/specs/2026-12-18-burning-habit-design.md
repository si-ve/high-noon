# Burning Habit: feature proposal

*Proposal, 2026-12-18. Replaces today's cigarette (a steady hand on a timer) and turns part of the hidden cigarette combos into rules.*

## In short

Smoking becomes a bad habit with real power. A cigarette is the calm before the shot: the longer it burns, the deadlier your next shot. After the first few, every cigarette costs health and makes the next one stronger, and when you stop, your hands shake. And the cigarette is fire. Flick it, light your whiskey with it, or drop it when you're shot, and the town starts to burn wherever the wind takes it, maybe with you in it.

## A round, as one player might play it

Paul starts the round Hooked: he smoked his way through the last one. His hands shake as he walks to the Bank, so he lights up in the doorway. That costs 10 health, his crosshair calms, and the ash grows. An Outlaw sees the smoke drifting out of the door and waits. Paul's first shot is a Dead Calm shot and drops the Outlaw at once, but the second Outlaw hits him for 30. The cigarette falls from his mouth onto the Bank's plank floor. The wind blows into the building. Ten seconds later the hall is burning and the second Outlaw is cut off from the site. Paul, coughing behind the counter with 60 health, lights another one to stop the shaking (another 10). Then he reaches for his whiskey, and because the cigarette is lit, he doesn't get a drink: he gets a burning bottle in his hand. He has three seconds to decide where to throw it.

## Why this design

It follows the rules for a signature feature we went through:

- **A real choice every time:** light up or not, how long to wait for the shot, one more or quit. Every answer costs something.
- **A cost you can feel:** time with the gun lowered, health, shaking hands, a position given away, and a fire you can't steer.
- **Easy to read, for you and for the enemy:** the ash is your meter, the price is printed on the button, the shake is in your view, and enemies see the smoke and the glow and hear the cough.
- **Straight from the Western:** the stare before the draw, the chain-smoking gunslinger, the saloon going up in flames.
- **Skill, freedom and a story about you:** timing the Dead Calm shot is a skill; fire gives many ways to play; the habit turns each player's match into a story ("Paul was a chain smoker by round six").
- **Few rules, many outcomes:** three fire rules replace six one-off combos, so players can work out tricks nobody wrote down.

## Goals, not wanted, failure

**Goals**
- Smoking matters in most rounds for whoever chooses to smoke.
- Fire is a show for the room and the big screen, and nobody fully controls it.
- One button stays one button: Z on a laptop, 🚬 on a phone.

**Not wanted**
- New buttons.
- Bots that smoke (unchanged from the combos design). Bots do need to survive fire.
- A full fire simulation that phones can't run.

**Would be a failure**
- One way of smoking that everyone must use to win, for example "chain smoking is simply best".
- Fire that decides a match by itself, or burns so long that a site can't be played.
- A player who loses health or dies and can't tell why.
- Fire that makes phones stutter.

## Part 1: The cigarette

- **Z lights up.** It takes 0.8 s, with the gun lowered and no shooting. Then the cigarette burns for 10 s. If you're hit while lighting, the cigarette drops.
- **Steady hand while it burns.** How steady depends on your habit (table in Part 2).
- **The ash is the meter.** Ash grows on the cigarette in your hand. After 3 s of burning, your next shot is a **Dead Calm shot**: it goes exactly where the crosshair points (shotguns: half their pellet spread), with extra damage at higher habit levels. One Dead Calm shot per cigarette. The ember flares when it's ready.
- **It gives you away.** The puffs grow while the cigarette burns (enemies see them, as they do today), and the ember glows in dark rooms and at a distance.
- **A hit knocks it out.** A hit of 20 damage or more knocks the cigarette from your mouth. The bonus is gone and the cigarette falls at your feet, still burning (Part 3).
- **Z again flicks it** (Part 3). Once it is burnt out or flicked, you can light the next one.
- The voice line "Erstma eene rooochen" plays when you light up (your team hears it, as today).

## Part 2: The habit

Every cigarette you light adds one to your habit. The habit sets the price of the next cigarette, how strong it is, and how badly you shake without one.

| Level | Cigarettes in your habit | Price to light | Steady hand (spread ×) | Dead Calm extra damage | Without a lit cigarette |
|---|---|---|---|---|---|
| Casual | 0–2 | free | 0.7 | none | nothing |
| Smoker | 3–4 | 5 health | 0.6 | +10 % | slight shake (spread × 1.2) |
| Hooked | 5–6 | 10 health | 0.5 | +20 % | shake (× 1.4), coughing fits |
| Chain smoker | 7 or more | 15 health | 0.4 | +30 %, ready after 1.5 s | heavy shake (× 1.7), coughing fits, careless ash |

- **You pay when you light up**, and the price is shown on the 🚬 button before you press it (−5, −10, −15). The health loss has a clear cause.
- **Smoking can kill.** Lighting a cigarette you can't afford kills you, and the kill feed says so. If an enemy hurt you in the last 5 s, the kill is theirs, so you can't smoke yourself to death to deny an enemy a kill.
- **Withdrawal.** From Smoker up, every moment without a lit cigarette makes your aim worse and your view sway slowly. From Hooked up you also get a coughing fit every 8–15 s, which everyone nearby hears, even while you sneak. Smoker's Cough becomes a rule instead of a combo.
- **Quitting.** For every 20 s you go without smoking, your habit drops by one. Going from Hooked (5) back to Casual (2) takes a minute of shaking, half a round.
- **Careless ash.** At Chain smoker, each cigarette has a 1 in 4 chance to drop hot ash at your feet. If you're standing on wood, a fire starts there.
- **Between rounds** your habit carries over, minus two: buy time counts as a rest. It resets when a new match starts. Over a match, everyone can see who turned into the chain smoker.
- **Smoking and whiskey don't mix peacefully.** While a cigarette is lit you can't drink: Q lights the bottle instead (Part 3). A smoker who wants to heal has to flick the cigarette or let it burn out first.

## Part 3: The fire

### Three rules

1. **Fire lights whatever burns.** Burns: wood (plank floors and walls, crates, barrels, hay), canvas, rope, powder (kegs, fuses), whiskey, and people. Doesn't burn: sand, stone, brick, adobe, metal, water.
2. **Fire spreads by itself, mostly with the wind.** You can start it. You can't steer it.
3. **Water and the Smoke Pot put fire out:** the creek, the horse troughs, a Smoke Pot cloud.

Whiskey falls under rule 1: drinking it leaves you flammable for as long as you're tipsy (4 s).

### Ways a smoker starts a fire

| You do this | What happens | What can go wrong |
|---|---|---|
| Flick the cigarette (Z while lit) | It flies about 6 m. If it lands on something that burns, a small fire starts | It hits a wall close by and drops at your own feet |
| Light your whiskey (Q while lit) | Instead of drinking, you stuff a rag in the bottle and light it. Fire throws it. Where it breaks, a fire starts and spreads | You have 3 s. Hold it longer and it bursts in your hand. An enemy who shoots the bottle bursts it on you. Die holding it and it bursts where you fall |
| Smoke after whiskey (Z while tipsy) | Fire breath: a 3 m cone in front of you, 25 damage, and whoever it reaches catches fire | 1 in 3 times you catch fire yourself |
| Light up with dynamite in hand | Your next throw has a 1.2 s fuse and an 8 m blast (Short Fuse, now a rule) | It can kill you |
| Flick at a keg, or let fire reach one | It hisses for 3 s, then blows (No Smoking!, now a rule) | Nearby kegs go with it |
| Get hit while smoking, or die while smoking | The cigarette falls at your feet | On wood, a fire starts there |
| Light up while a lasso drags you | The rope burns through (Rope Burn, now a rule) | |
| Light up while wading | It fizzles: no cigarette, no price, no habit (Soggy, now a rule) | |

**The order matters:** smoke first, then whiskey, and you get a fire bottle. Whiskey first, then smoke, and you get fire breath. That's a rule players can pass on to each other.

The bought **Fire Bottle** ($500) stays the safe choice: it is never lit in your hand. A whiskey bottle costs $300 and would otherwise heal you. Both follow the same fire rules, so a Fire Bottle on a plank floor now spreads too.

### How fire spreads

- Fire is made of patches, like today's Fire Bottle patches, and a patch burns whoever stands in it for 10 damage every 0.5 s. A patch starts at 1.5 m across and grows to 3 m on wood.
- Every second, a patch on wood has about a 1 in 5 chance to start a new patch 2–3 m away. The chance is doubled downwind and zero upwind. A new patch starts only where something burns: a wooden floor, or a wooden thing right next to the spot.
- On sand or stone a patch can't grow or spread, and it goes out after 5 s.
- Wood that has burnt stays charred for the rest of the round and doesn't burn again. A fire sweeps through an area and dies out; it doesn't sit there forever. A patch on wood burns for 12 s.
- **Wind:** one direction per round, which can turn once during the round. Nobody is told. You see it in how smoke drifts, including the puffs from your own cigarette, so smoking also tells you the wind.
- No more than 24 patches burn on a map at once. At the limit, no new ones start.
- All fire goes out when the round ends. Nothing burns during buy time: you can smoke then, but flicks and fire bottles fizzle.

### Burning people

- You catch fire by standing in fire, from fire breath, from a bottle bursting on you, or by touching any flame while tipsy.
- Burning does 5 damage every 0.5 s for 4 s. Water or a Smoke Pot cloud puts it out at once.
- A burning person spreads fire: for every second they spend on wood, a new patch starts where they stand. A teammate who panics and runs into the saloon takes the fire with them.

### Who gets the kill

Fire remembers who started it, and every patch that spreads from it remembers that player too. An enemy who dies in the fire is that player's kill. A teammate or the starter themselves dying is nobody's kill, as with kegs today. The kill feed shows 🔥 for fire and 🚬 for a cigarette someone couldn't afford.

## What the enemy can do

- **Read the smoke and the glow:** someone is waiting with a Dead Calm shot. Go in somewhere else, or block their view with a Smoke Pot, which also puts out any fire underneath it.
- **Shoot the smoker:** a hit of 20 or more knocks the cigarette out, and if the smoker stands on wood, their own floor may catch fire.
- **Shoot a lit bottle** in someone's hand.
- **Listen for coughs:** a Hooked smoker gives their position away.
- **Use the wind:** stand upwind of a fire, or wait it out, since charred wood doesn't burn twice.

## What happens to today's cigarette

| Today | After |
|---|---|
| Steady hand for 6 s, at most every 20 s | Replaced by Part 1 and Part 2 |
| 5 s between cigarettes | Replaced: the next one can be lit once the last is out |
| "A cigarette, its flame and its horse never kill" | **Reversed:** smoking and fire can kill. A horse still never kills |
| Voice line, cigarette for a horse nearby | Stay. A horse gets no price and no habit of its own beyond Nicotine Horse |
| Enemies see your puffs | Stays |

| Hidden combo | Becomes |
|---|---|
| No Smoking!, Short Fuse, Rope Burn, Soggy | Fire rules (above) |
| Firewater | Fire breath, a rule: 1 in 3 you catch fire, instead of 25 % to lose 15 |
| Smoker's Cough | Part of the habit: coughing fits from Hooked up |
| Last Smoke, Got a Light?, Cool Guys, Peace Pipe, Three on a Match, Playing It Cool, Nicotine Horse, Stare-down | Stay hidden, once per player per match, unchanged |

## Telling players

The habit costs health, so it must be explained. Hidden health loss would be a failure (see above).

- Guide and one tip: "A cigarette steadies your hand, but it's habit-forming: after a few, each one costs health, and going without makes you shake."
- One tip for fire: "Fire spreads over wood with the wind. Water puts it out."
- The 🚬 button shows the price and the level (one to four small marks). While a cigarette is lit, the whiskey (🥃 on a phone, Q on a laptop) shows a burning bottle.
- The tricks themselves (flicking, the fire bottle, fire breath) are not explained. Players find them, as with the combos, and because they follow rules, one discovery leads to the next.

## How to build the fire (approaches)

The direction is the user's choice: options 1 (Slow Burn) and 3 (Live Ember) from the earlier discussion, made dangerous and addictive. How to build fire is my call:

1. **Patches that hop over wood (chosen).** This builds on the Fire Bottle patches (`game.clouds` of kind `fire`). The server decides whether a spot burns from the map's boxes: the colour and kind of a box already give its material, in `public/js/surfaces.js`. It is cheap to send, easy to cap, and runs on phones.
2. **A heat grid over the whole map.** Every 1 m square holds fuel and heat, and fire flows realistically. It would look great, but it's heavy for 16 players and phones, and every map would need its fuel painted on.
3. **Only fixed props burn.** Hay and crates catch fire and burn out. It's the easiest, but fire never travels, so it isn't uncontrollable.

## Constraints from today's code

- The server decides everything, including the dice (spread, careless ash, catching fire), with the game's own random source so tests can fix the outcome.
- The material table lives only in the browser (`public/js/surfaces.js`). The server needs a shared copy that says which materials burn.
- Porches and other decorations aren't boxes, so the server doesn't know about them. Fire needs roads to travel along: some maps need a few hay bales, wooden boardwalks or crates added as real boxes. Part of the work is a pass over the four maps (Dusty Gulch, Gulch V2, Devil's Mine, Nugget Creek).
- Snapshots carry more: your own habit and cigarette state, a burning flag for every player, the fire patches (sent as clouds today), and the wind.
- Withdrawal moves your view, so the browser must know about it to predict movement and aim.
- Duels: the existing rule that a duel is between two people also covers fire. Peace Pipe still blocks fire damage between the two who smoked it.
- Bots don't smoke. They already walk out of fire. They also need to treat burning patches as blocked when they plan a route.

## Numbers to start from

All of these are first guesses, to be tuned in play.

| What | Value |
|---|---|
| Lighting up | 0.8 s, gun lowered |
| Cigarette burns | 10 s |
| Dead Calm ready | after 3 s (Chain smoker: 1.5 s) |
| Hit that knocks the cigarette out | 20 damage or more |
| Habit drops | by 1 per 20 s without smoking; by 2 at the start of a round |
| Coughing fits | every 8–15 s, from Hooked up |
| Careless ash | 1 in 4 cigarettes, Chain smoker only |
| Flick | about 6 m |
| Lit bottle in hand | 3 s before it bursts |
| Fire breath | 3 m cone, 25 damage, sets alight; 1 in 3 you catch fire yourself |
| Fire patch | 10 damage every 0.5 s; 1.5 m growing to 3 m; 12 s on wood, 5 s elsewhere |
| Spreading | 1 in 5 per second on wood, doubled downwind, none upwind, 2–3 m away |
| Burning person | 5 damage every 0.5 s for 4 s |
| Patches on a map | 24 at most |

## Open points

1. **Should the price of a cigarette be able to kill you?** Proposed: yes. If the price stopped at 1 health, smoking would cost nothing at 1 health and chain smoking would become the free choice for anyone nearly dead.
2. **Does the habit carry over between rounds?** Proposed: yes, minus two. The alternative is a fresh start every round, which makes the habit smaller and easier to forget.
3. **Fire and teammates:** proposed full damage to everyone, including the starter, since uncontrollable fire is the point. The alternative is half damage to teammates, if the room finds team fires more annoying than funny.

## Testing

- Server tests for each rule:
  - Habit: price, levels, dropping off over time and at round start, withdrawal spread.
  - A deadly price, and who gets the kill.
  - Dead Calm timing, and the knock-out at 20 damage.
  - A flick catches on wood and fizzles on sand.
  - Spreading follows the wind with a fixed random source, charred wood doesn't burn twice, and the patch cap holds.
  - Round end and buy time clear or block fire.
  - Water and the Smoke Pot put out patches and people.
  - The lit bottle bursts after 3 s and when shot.
  - Fire breath sets the smoker alight with a fixed random source.
  - Kill credit passes through spread patches.
- The headless bot match runs with fire on and every round still ends.
- Browser stages: the ash meter, the price on the button, a burning patch, and the frame time of a phone stage with 24 patches.
- `npm run balance` for the Dead Calm damage bonus.

## Left to the builder

The look and sound of the ember, ash, flick, flames, char marks and coughs; the exact shape of the withdrawal sway; where the habit marks sit on the HUD; file and function names.

## Left out on purpose (could come later)

Horses bolting from fire, buildings collapsing, the train setting fire to the tracks, and whiskey thrown on a burning person.
