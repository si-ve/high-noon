// What a server event does on this device: the sounds, the lines of text and the effects. `ctx` is what main.js holds
// (the pieces of the page, `S` the game state, and `level` / `walls` of the map in play, which change with the map).
import { modeStart, stepText } from './modes.js';
import { LADDER, isArena } from '../../shared/modes.js';
import { deathRecap, hitAngle, roundText, streakText, subtitleOf, surfaceNormal, voicePitch, wakeText } from './logic.js';
import { LINE_ENGLISH, TEXTS } from './sayings.js';
import { announce, materialAt, nearMiss } from './soundscape.js';
import { siteNames } from '../../shared/sites.js';
import { COMBO_LINES, COUGH_LINE } from '../../shared/combos.js';
import { yawToward } from '../../shared/physics.js';
import { HORSE_SMOKE_LINE, SMOKE_LINE } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';
import { pinataWords } from './pinatawords.js';

export function createEventHandler(ctx) {
  const { renderer, input, predictor, hud, audio, endScreen, recoil, calls, killcam, S, nameOf, weaponName, dist, heard, soundAt, hearFrom, announcerView, updateMusic, aiming } = ctx;
  // The smoker's words for the subtitles, when they are close enough to be heard.
  const HEARD = 25;
  const captions = (who, distance) => (name, at, seconds) => {
    if (distance > HEARD) return;
    const [german, english] = name === 'smoke-line' ? [SMOKE_LINE, LINE_ENGLISH.line] : name === 'smoke-horse' ? [HORSE_SMOKE_LINE, LINE_ENGLISH.horse] : TEXTS[name] ?? [];
    if (german) setTimeout(() => ctx.subtitle(subtitleOf(who, german, english), Math.max(2, seconds + 0.6)), at * 1000);
  };
  return function handleEvent(e) {
    const line = announce(e, announcerView()); if (line) audio.say(line);
    switch (e.type) {
      case 'matchStart': endScreen.hide(); break;
      case 'awake': hud.center(wakeText({ playing: e.playing, comesBack: isArena(S.snap?.mode) }), 3); break;
      case 'smoke':
        if (e.horse !== undefined) { calls.line('Gaul', `🚬 ${HORSE_SMOKE_LINE}`); renderer.horseSmoke(e.horse, HORSE_SMOKE_LINE); soundAt(e.id, (distance, place) => { audio.match(distance, place); audio.smoke(HORSE_SMOKE_LINE, { horse: true, distance, place, onSay: captions('Gaul', distance) }); }); break; }
        calls.line(e.id === S.id ? 'You' : nameOf(e.id), `🚬 ${SMOKE_LINE}`); renderer.say(e.id, SMOKE_LINE); renderer.smoke(e.id, e.id === S.id); soundAt(e.id, (distance, place) => audio.smoke(SMOKE_LINE, { low: e.low, distance, place, pitch: voicePitch(e.id), onSay: captions(e.id === S.id ? 'You' : nameOf(e.id), distance) }));
        break;
      case 'combo': hud.combo(COMBO_LINES[e.combo]); break;
      case 'cough': renderer.cough(e.id, COUGH_LINE); soundAt(e.id, audio.cough); break;
      case 'lighting': if (e.id !== S.id) renderer.say(e.id, '🚬'); soundAt(e.id, audio.match); break;
      case 'molotov': if (e.id === S.id) hud.center('A burning bottle! Throw it before it bursts', 2); soundAt(e.id, audio.flame); break;
      case 'fizzle': renderer.hiss(e.pos, 0.6); audio.hiss(dist(e.pos), heard(e.pos)); break;
      case 'steam': renderer.hiss(e.pos, 1); audio.hiss(dist(e.pos), heard(e.pos)); break;
      case 'flame': renderer.flame(e.id, e.id === S.id); soundAt(e.id, audio.flame); break;
      case 'hiss': renderer.hiss(e.pos, 3); audio.hiss(dist(e.pos), heard(e.pos)); break;
      case 'reveal': renderer.reveal(e.id, e.seconds); break;
      case 'flash': S.flashUntil = performance.now() + e.seconds * 1000; break;
      case 'phase':
        if (e.phase === 'freeze') { hud.center(modeStart(S.snap?.mode, S.team === 'outlaws' ? 'Buy time! Then plant the dynamite' : `Buy time! Then guard ${siteNames(ctx.level)}`), 4); hud.setDeathInfo(''); endScreen.hide(); }
        else if (e.phase === 'live') { hud.center('Draw!', 1.5); audio.roundStart(); }
        break;
      case 'roundWon':
        hud.center(roundText(e.reason, e.team), 4); if (e.mvp) hud.addKill(`★ ${e.mvp.name}: ${e.mvp.why}`);
        audio.roundEnd(e.team === S.team); break;
      case 'matchWon':
        S.matchWinner = e.team; hud.center('', 0);
        endScreen.show(e.team, S.snap.score, S.roster, S.id, e.awards, { mode: S.snap.mode, hero: e.hero, tales: e.tales }); input.unlock(); updateMusic(); break;
      case 'planted': hud.center(`The dynamite is planted${e.name ? ` at the ${e.name}` : ''}!`, 3); audio.planted(); S.fuseTimer = 1; break;
      case 'defused': hud.center('Dynamite defused!', 3); audio.defused(); break;
      case 'bombExplode': renderer.bigExplosion(e.pos); audio.bigExplosion(); break;
      case 'shot': {
        const mine = e.id === S.id;
        if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) killcam?.shot(performance.now(), e);
        const first = e.ends[0] ?? e.from, len = Math.hypot(first[0] - e.from[0], first[1] - e.from[1], first[2] - e.from[2]) || 1;
        let from = e.from;
        const gatling = e.weapon === 'gatling';
        if (gatling) {                             // out of the barrels of the gun, not out of the gunner's eye
          from = [0, 1, 2].map(i => e.from[i] + (first[i] - e.from[i]) / len * 1.6 - (i === 1 ? 0.42 : 0));
          renderer.gatlingShot(e.id); renderer.flashAt(from);
        } else if (mine) {
          const yaw = input.look().yaw;     // start own tracers at the gun, lower right of the view
          from = [e.from[0] + Math.cos(yaw) * 0.22, e.from[1] - 0.18, e.from[2] - Math.sin(yaw) * 0.22];
          renderer.muzzleFlash(!!WEAPONS[e.weapon]?.silent);
          recoil.shot(e.weapon, { aim: aiming(), fan: input.aiming() && !!WEAPONS[e.weapon]?.fan });
        } else if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) {
          renderer.flashAt([0, 1, 2].map(i => e.from[i] + (first[i] - e.from[i]) / len * 0.7 - (i === 1 ? 0.35 : 0)), WEAPONS[e.weapon]?.smoke);
        }
        const unseen = !mine && !!WEAPONS[e.weapon]?.silent;     // an arrow from somebody else gives nothing away
        if (e.weapon !== 'knife' && !unseen) e.ends.forEach((end, i) => {
          renderer.tracer(from, end);
          const normal = surfaceNormal(end, ctx.walls); const material = materialAt(end, ctx.walls); if (normal) renderer.bulletHole(end, normal, material);
          if (i < 3 && material) audio.impact(material, dist(end), heard(end));   // a few pellets are enough to hear
        });
        audio.shot(e.weapon, mine ? 0 : dist(e.from), mine ? undefined : heard(e.from));
        if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) hearFrom('shot', e.from, e.id);
        if (!mine && e.weapon !== 'knife' && !unseen && S.snap?.me.alive) {
          const close = e.ends.map(end => nearMiss(e.from, end, S.cam)).find(Boolean);
          if (close) audio.whiz(heard(close.point));
        }
        break;
      }
      case 'throw': audio.shot('dynamite', 0); break;
      case 'cloud': audio.cloud(e.kind, dist(e.pos), heard(e.pos)); break;
      case 'trapSet': audio.trap(false, dist(e.pos), heard(e.pos)); break;
      case 'trapSprung':
        audio.trap(true, dist(e.pos), heard(e.pos));
        if (e.target === S.id) hud.center('Caught in a bear trap!', 2.5);
        break;
      case 'hit':
        if (e.attacker === S.id) { hud.hitMarker(e.damage, e.headshot); audio.hit(e.headshot); }
        if (e.target !== S.id) renderer.flinch(e.target, e.from, e.damage);
        else {
          const angle = e.from ? hitAngle(input.look().yaw, predictor.body, e.from) : null;
          hud.damaged(e.damage, angle); renderer.shake(0.35); audio.pain();
        }
        break;
      case 'explode': renderer.explosion(e.pos); audio.explosion(dist(e.pos), heard(e.pos)); renderer.shake(Math.max(0, 0.8 - dist(e.pos) / 20)); break;
      case 'reload': if (e.id === S.id) audio.reload(); else renderer.noteReload(e.id); break;
      case 'kill': {
        if (e.headshot) { renderer.noteHeadshot(e.victim); if (e.killer === S.id) audio.ding(); }
        if (e.killer === S.id && e.victim !== S.id) {
          const now = performance.now();
          S.streak = now - S.lastKillAt < 6000 ? S.streak + 1 : 1; S.lastKillAt = now;
          hud.killMark(streakText(S.streak)); if (S.streak > 1) audio.fanfare();
        }
        const killer = e.killer === null ? '' : nameOf(e.killer);
        hud.addKill(`${killer} [${weaponName(e.weapon)}] ${nameOf(e.victim)}${e.headshot ? ' ✶' : ''}`.trim());
        if (e.victim === S.id) {
          if (ctx.wantsKillcam?.()) killcam?.died(performance.now(), e.killer, S.id);
          const recap = deathRecap(e, e.killer === null ? null : killer, weaponName(e.weapon));
          if (S.phase === 'lobby') hud.center(`${recap} – back in the fight!`, 3);
          else { hud.center(isArena(S.snap.mode) ? 'You are dead – back in a moment' : 'You are dead – next round soon', isArena(S.snap.mode) ? 2 : 3); hud.setDeathInfo(recap); }
        }
        break;
      }
      case 'showdown':
        hud.center(e.ids.includes(S.id) ? 'SHOWDOWN! Hold your fire…' : `SHOWDOWN: ${nameOf(e.ids[0])} vs ${nameOf(e.ids[1])}`, 3); audio.bell(); break;
      case 'gunstep': { const text = stepText(e, S.id); if (text) hud.center(text, 1.8); if (e.id !== S.id && e.step === LADDER.length - 1) hud.addKill(`🔪 ${nameOf(e.id)} is down to the knife`); break; }
      case 'draw': hud.center('DRAW!', 1.5); audio.whistle(); break;
      case 'autostart': hud.center(`The match starts in ${e.seconds} s`, 1.3); break;
      case 'sidesSwapped': hud.center('Half-time: the sides are swapped and the money is reset', 5); break;
      case 'moved': if (e.id === S.id) hud.center(e.why === 'even' ? 'You changed sides, to even them out' : 'You changed sides, so that the phones are split evenly', 4); break;
      case 'wanted': hud.poster(e.id === S.id ? 'YOU' : nameOf(e.id), e.amount); audio.whistle(); break;
      case 'bounty': hud.addKill(`★ ${nameOf(e.id)} collects the $${e.amount} bounty on ${nameOf(e.target)}`); if (e.id === S.id) audio.coins(); break;
      case 'drink': if (e.id === S.id) audio.gulp(); break;
      case 'gift':
        if (e.id === S.id) hud.center(`You gave ${nameOf(e.to)} your ${weaponName(e.weapon)}`, 2.5);
        else if (e.to === S.id) hud.center(`${nameOf(e.id)} gives you a ${weaponName(e.weapon)}`, 2.5);
        break;
      case 'pickup': if (e.id === S.id) audio.reload(); break;
      case 'trainWhistle': {
        if (!ctx.level.train) break;                                                             // the host changed the map while it whistled
        const mouth = [-e.dir * (ctx.level.train.span?.[1] ?? 40), 2, ctx.level.train.z];       // where it comes out of the rock
        audio.steam(dist(mouth), heard(mouth));
        const from = e.dir > 0 ? 'west' : 'east';                                                  // it runs east when it comes out of the west rock
        if (S.snap?.me.alive) {
          if (Math.abs(predictor.body.z - ctx.level.train.z) < 5) hud.center(`🚂 Train from the ${from}! Get off the rails!`, 2.5);
          else hud.center(`🚂 Train from the ${from}`, 1.8);                                      // everybody is told which way it comes: it shuts the lanes in that order
        }
        break;
      }
      case 'lasso':
        renderer.lasso(e.id, e.target, e.end, S.id); audio.shot('knife', dist(e.end), e.id === S.id ? undefined : heard(e.end));
        if (e.target === S.id) hud.center(`${nameOf(e.id)} has lassoed you!`, 1.5);
        break;
      case 'challenge':
        if (e.to === S.id) { hud.center(`${nameOf(e.from)} challenges you to a duel – press G`, 6); audio.bell(); }
        else if (e.from === S.id) hud.center(`You challenged ${nameOf(e.to)} to a duel…`, 3);
        break;
      case 'duel': {
        if (e.a !== S.id && e.b !== S.id) { hud.addKill(`⚔ ${nameOf(e.a)} and ${nameOf(e.b)} step into the street`); break; }
        const me = S.snap.players.find(p => p.id === S.id), other = S.snap.players.find(p => p.id === (e.a === S.id ? e.b : e.a));
        if (me && other) input.setLook(yawToward(me.x, me.z, other.x, other.z), 0);
        hud.center('Stand ready… do not shoot before DRAW!', 4); audio.bell();
        break;
      }
      case 'duelDraw': if (e.a === S.id || e.b === S.id) { hud.center('DRAW!', 1.5); audio.whistle(); } break;
      case 'duelOver':
        if (e.reason === 'early') { hud.addKill(`⚔ ${nameOf(e.loser)} fired too early`); if (e.loser === S.id) hud.center('Too early! You lose the duel', 3); }
        else if (e.winner !== null && e.loser !== null) { hud.addKill(`⚔ ${nameOf(e.winner)} wins the duel against ${nameOf(e.loser)}`); if (e.winner === S.id) { hud.center('You win the duel!', 3); audio.fanfare(); } }
        break;
      case 'pinata': {
        const say = pinataWords(e, { myId: S.id, myTeam: S.team, nameOf, teamOf: id => S.snap?.players.find(p => p.id === id)?.team });
        if (say.center) hud.center(say.center, 4); if (say.feed) hud.addKill(say.feed);
        if (e.what === 'up') audio.pinata('up');
        if (e.what === 'hit') { renderer.pinataHit(); if (e.id === S.id) hud.hitMarker(); }
        if (e.what === 'hit' || e.what === 'pop') { audio.pinata(e.what, dist(e.pos), heard(e.pos)); renderer.confetti(e.pos, e.what === 'hit' ? 24 : 140, e.what === 'hit' ? 3 : 7); }
        if (e.what === 'boom') { renderer.explosion(e.pos); renderer.confetti(e.pos, 160, 11); audio.explosion(dist(e.pos), heard(e.pos)); audio.pinata('boom', dist(e.pos), heard(e.pos)); renderer.shake(Math.max(0, 1 - dist(e.pos) / 25)); }
        break;
      }
      case 'keg': renderer.explosion(e.pos); audio.explosion(dist(e.pos), heard(e.pos)); renderer.shake(Math.max(0, 0.7 - dist(e.pos) / 20)); break;
      default: break;
    }
  }
}
