// Every map the host can choose from, by id.
import { MAP } from './map.js';
import { MINE } from './mine.js';
import { CREEK } from './creek.js';

export const MAPS = Object.freeze({ gulch: MAP, mine: MINE, creek: CREEK });
export const mapById = id => (Object.hasOwn(MAPS, id) ? MAPS[id] : MAP);
export { sitesOf } from './sites.js';
