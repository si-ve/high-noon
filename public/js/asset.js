// Where a sound or picture lies: next to these scripts, whose address (/v/<version>/public/js/) lets the browser keep what it has loaded.
const base = /^https?:/.test(import.meta.url) ? new URL('../', import.meta.url).pathname : '';
export const asset = file => base + file;
