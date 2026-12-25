// What the room hears from the big screen: the loud things, wherever they are, and the announcer. Its camera hangs high over the
// town, so everything sounds as if it were three times as near. Nothing that would give a secret away: no traps, no bow.
import { WEAPONS } from '../../shared/weapons.js';
import { announce, locate } from './soundscape.js';

const NEARER = 1 / 3;
export function createScreenSound(audio, { ear, view, mouth }) {
  const place = pos => { const { at, yaw } = ear(), { pan, behind, distance } = locate(yaw, at, pos); return [distance * NEARER, { pan, behind }]; };
  return {
    event(e) {
      const line = announce(e, view()); if (line) audio.say(line);
      switch (e.type) {
        case 'shot': if (e.weapon !== 'knife' && !WEAPONS[e.weapon]?.silent) audio.shot(e.weapon, ...place(e.from)); break;
        case 'explode': case 'keg': audio.explosion(...place(e.pos)); break;
        case 'pinata': if (e.what === 'up') audio.pinata('up'); else if (e.pos) audio.pinata(e.what, ...place(e.pos)); if (e.what === 'boom') audio.explosion(...place(e.pos)); break;
        case 'bombExplode': audio.bigExplosion(); break;
        case 'cloud': audio.cloud(e.kind, ...place(e.pos)); break;
        case 'trainWhistle': audio.steam(...place(mouth(e.dir))); break;            // where it comes out of the rock
        case 'planted': audio.planted(); break;
        case 'defused': audio.defused(); break;
        case 'showdown': audio.bell(); break;
        case 'draw': case 'duelDraw': case 'wanted': audio.whistle(); break;
        case 'phase': if (e.phase === 'live') audio.roundStart(); break;
        case 'roundWon': audio.roundEnd(true); break;
        case 'matchWon': audio.fanfare(); break;
        default: break;
      }
    },
    train(train, z) { if (train) audio.chug(...place([train.x, 1, z])); },
  };
}
