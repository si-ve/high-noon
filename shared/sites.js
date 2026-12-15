// Where the dynamite can be planted. A map names `sites` (A, B, ...) or just one `site`; the helpers cover both.
export const sitesOf = map => map.sites ?? (map.site ? [{ id: 'A', name: 'Site', ...map.site }] : []);
export const siteAt = (map, x, z) => sitesOf(map).find(s => Math.hypot(x - s.x, z - s.z) <= s.radius) ?? null;
// How the sites read in a sentence: "the Bank and the Depot", or "the middle" on a map with one ring.
export const siteNames = map => (map.sites ? map.sites.map(s => `the ${s.name}`).join(' and ') : 'the middle');
// The ring a bundle may be planted in from here: not on the railway, where a train would run over the planter.
export const plantSpot = (map, x, z) => {
  const site = siteAt(map, x, z), rails = map.train;
  return site && !(rails && Math.abs(z - rails.z) < rails.halfWidth + 0.3) ? site : null;
};
