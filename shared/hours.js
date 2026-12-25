// The time of day goes with the round, and every fourth round is fought in the dark: the server needs to know for the bots, the
// browser for the light. Muzzle flashes and lanterns are what gives people away then.
const HOURS = ['morning', 'noon', 'sunset', 'dusk'];
export const timeOfDay = round => (round > 0 ? HOURS[(round - 1) % HOURS.length] : 'noon');
export const isDark = ({ round, phase, mode, nightRounds }) => nightRounds && mode === 'dynamite' && phase !== 'lobby' && timeOfDay(round) === 'dusk';
export const NIGHT_SIGHT = 24;             // metres at which bots make somebody out in the dark, and up to which a phone helps to aim then
