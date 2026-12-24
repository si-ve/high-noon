// Every map the host can choose from, by id.
import { MAP } from './map.js';
import { GULCH2 } from './gulch2.js';
import { MINE } from './mine.js';
import { CREEK } from './creek.js';
import { MISSION } from './mission.js';

export const MAPS = Object.freeze({ gulch: MAP, gulch2: GULCH2, mine: MINE, creek: CREEK, mission: MISSION });
export const mapById = id => (Object.hasOwn(MAPS, id) ? MAPS[id] : MAP);
export { sitesOf } from './sites.js';
