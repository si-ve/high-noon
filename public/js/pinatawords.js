// What is said about the piñata (server/pinata.js), to everybody in their own words.
import { MEGA_DAMAGE, MEGA_TIME } from '../../shared/pinata.js';
import { WEAPONS } from '../../shared/weapons.js';

const NEAR = 3.5;                       // metres
// { center, feed }: the line in the middle and the one in the corner, as far as there is something to say.
export function pinataWords(e, { myId, myTeam, teamOf, nameOf }) {
  if (e.what === 'up') return { center: '🪅 The Almighty Piñata! Only a knife breaks it' };
  if (e.what === 'boom') return { feed: `🪅 ${nameOf(e.id)} went off like a piñata` };
  if (e.what !== 'pop') return {};
  const name = nameOf(e.id), feed = `🪅 ${name} broke the piñata`;
  if (e.id === myId) return { feed, center: `🪅 MEGA! In ${MEGA_TIME} s you blow up` };
  return { feed, center: teamOf(e.id) === myTeam ? `🪅 ${name} is MEGA: ride with them!` : `🪅 ${name} IS MEGA: keep away!` };
}
export const megaLine = (pinata, myId) => (pinata?.holder !== undefined && pinata.holder === myId ? `🪅 MEGA: ${MEGA_DAMAGE}× damage · you blow up in ${pinata.left} s` : '');
// Close to it: what to do.
export function pinataPrompt(pinata, body, current) {
  if (pinata?.x === undefined || Math.hypot(body.x - pinata.x, body.z - pinata.z) > NEAR) return '';
  return current === 'knife' ? 'Strike the piñata!' : `Take the knife (${WEAPONS.knife.slot}) for the piñata`;
}
