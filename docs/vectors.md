# The nine areas

The game keeps improving in these areas. Each has a letter, and each proposal a number: **E2** is the second proposal ever made for
Phones. A number is never used twice, so it means the same thing next month. (Items of the older list,
`improvements-2026-12-19.md`, are plain numbers with a #.)

| | Area | What it covers | Getting better when |
|---|---|---|---|
| **A** | Gunfight | aiming, recoil, hits, movement, kill cam | accuracy rises and no gun dominates |
| **B** | Rules and modes | rounds, money, modes, duels, smoking, horses | matches stay close and every mode gets played |
| **C** | Maps | routes, sites, sight lines, new maps | deaths spread over the whole map |
| **D** | Bots | attacking, teamwork, personalities | bot attackers win 35 to 65 % of the rounds |
| **E** | Phones | touch controls, layout, aim assist | phone players keep up with mouse players |
| **F** | Connection and speed | drops, ping, frame rate, loading | fewer drops, and no stalls with 16 players |
| **G** | Look and sound | graphics, animations, shots, voice licence | things are recognised by eye and ear |
| **H** | Game night | joining, admin page, big screen, awards | the first match starts sooner, with fewer questions |
| **I** | Clean code | structure, tests, tools | a new feature changes fewer files |

`/vectors` reviews the project and makes three proposals per area. `npm run vectors` prints the numbers behind them.

## Reviews

The numbers of each review, newest first, to compare with.

### 2026-12-24 (E, F and H only; version 11)

One game night is in the log (2026-12-23, before version 11): 39 minutes, 5 people on phones and 4 on computers.

- **E** kills for each death: 0.59 on phones (5 people, 13 matches played), 1.75 on computers (3 people, 8 matches). Four of the five phone
  players are at 0.56 or lower. Few people, matched by name over all their matches. In buy time a phone of 863 × 360 shows 14 buttons, 8 of them 40 px or smaller.
- **F** connections lost: 3, all on phones; 1 came back. Two phones had said nothing for 228 s and 69 s before they were gone. Pings 0 to 20 ms.
  Errors in browsers: 1 ("Script error." on an iPhone, without details). A phone loads 664 kB before joining and 1178 kB in all. 16 players
  on a busy host: 99 % of the updates within 142 ms; on a quiet one within about 41 ms, and one minute of 70 ms.
- **H** one computer had a ping of 0: the host played on the server's laptop. The evening's automatic settings existed and were all off.
  Hall of fame: 13 people, 11 of them for more than one match. When matches began and ended is not written down.
- For later: **D** Outlaws won 33 % (gulch), 30 % (gulch2), 52 % (mine), 33 % (creek), 40 % (mission) of 60 bot rounds each. **I** server 47 files
  and 3778 lines, page 77 and 7063, tests 115 and 8740. **A**, **B**, **C**: no deaths, modes or maps of real matches written down yet.

## Proposals

Status: open, chosen, done or dropped (with the reason).

| | Proposal | Status | Since |
|---|---|---|---|
| **B1** | The Almighty Piñata, after the idea of the Godot fork: break it with the knife, be MEGA for 30 s, blow up | done | 2026-12-25 |
| **E1** | Fires by itself: a setting for phones that shoots while the crosshair is on an enemy in sight | done | 2026-12-24 |
| **E2** | Fewer, bigger buttons: scores, guide and settings behind one button; smoke keeps its own; mark and shout are gone, nobody used them | done | 2026-12-24 |
| **E3** | Phones and computers counted apart in the hall of fame file, so that a change can be seen to help | open | 2026-12-24 |
| **E4** | Aim assist that goes along with an enemy instead of slowing the view, and `npm run fairness`, which checks it against a mouse | done | 2026-12-25 |
| **F1** | A phone that has gone quiet counts as away, like a dropped connection, and comes back by itself | done | 2026-12-24 |
| **F2** | Every device tells its frame rate, for the admin page and the log (event readiness 14) | done | 2026-12-24 |
| **F3** | The server goes first on the host's laptop: a higher priority than the other programs | open | 2026-12-24 |
| **H1** | The log tells when a match began and ended, on which map, in which mode, with how many people | done | 2026-12-24 |
| **H2** | Host from inside the game: start, pause, next map and balance for whoever plays on the server's laptop | done | 2026-12-24 |
| **H3** | One button for a game night: starts by itself, fills up with bots, evens out the sides, lets people vote on the map | done | 2026-12-24 |
| **H4** | People vote on the game as well as the map, with cards for both, after a match and in the warm-up | done | 2026-12-24 |
