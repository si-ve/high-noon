// Every map the host can choose from, by id.
import { MAP } from './map.js';
import { MINE } from './mine.js';
import { CREEK } from './creek.js';

export const MAPS = Object.freeze({ gulch: MAP, mine: MINE, creek: CREEK });
export const mapById = id => (Object.hasOwn(MAPS, id) ? MAPS[id] : MAP);
// Every place the dynamite can be planted: a map names `sites` (A, B, ...) or just one `site`.
export const sitesOf = map => map.sites ?? (map.site ? [{ id: 'A', name: 'Site', ...map.site }] : []);
