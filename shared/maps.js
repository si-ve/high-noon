// Every map the host can choose from, by id.
import { MAP } from './map.js';
import { MINE } from './mine.js';

export const MAPS = Object.freeze({ gulch: MAP, mine: MINE });
export const mapById = id => (Object.hasOwn(MAPS, id) ? MAPS[id] : MAP);
