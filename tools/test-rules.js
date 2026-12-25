// What a changed file can affect, as data for tools/changed.js. When in doubt, add a file to RUN_ALL or leave it out of
// every rule: a path nothing knows runs the whole suite. Rows only ever narrow the browser stages; stages that need others
// bring them along (see tools/browser-options.js).

// Unit tests that start real processes and take most of the time. They run last, one file at a time.
export const SLOW_TESTS = ['test/stop-old-server.test.js', 'test/startup.test.js'];

// Unit tests that talk over real sockets and wait for real time to pass (heartbeats, drops). Beside fifty other test files on a busy
// processor they miss their moments, so they have a pass of their own, a few at a time.
export const NETWORK_TESTS = ['asleep', 'away', 'bots', 'bundle', 'check', 'connection', 'deathlog', 'devices', 'evening', 'event', 'game-night', 'host', 'hosting', 'https', 'loading', 'review', 'server', 'teamwork'].map(n => `test/${n}.test.js`);

// Files that change how every test runs.
export const RUN_ALL = ['package.json', 'package-lock.json', 'eslint.config.js', 'shared/constants.js', 'tools/test.js', 'tools/changed.js', 'tools/test-rules.js'];

// Links an import graph cannot see: a test that runs or serves the file instead of importing it.
export const EXTRA_LINKS = [
  // They start the server and look for the page titled "High Noon" (server/http.js serves public/index.html).
  [/^(server\/index\.js|server\/http\.js|public\/index\.html|tools\/stop-old-server\.js|tools\/port-holders\.js|start-server\.(bat|sh|command))$/, SLOW_TESTS],
  [/^(public|shared)\//, ['test/server.test.js']],
];

// These feed the smoke match: the server, what it shares with the browser, and the bot that plays it.
export const SMOKE_PATHS = [/^(server|shared)\//, /^tools\/(bot-client|smoke)\.js$/];

// A changed file with no row below runs every browser stage if it matches one of these.
export const ALL_STAGES_PATHS = [/^(public|server|shared)\//, /^tools\/(browser-check|browser-options|browser-stages|phone-stages)\.js$/];

export const IGNORED = [/\.md$/, /^docs\//];

// Files only some browser stages exercise (the names are in tools/browser-stages.js and tools/phone-stages.js).
const PHONE = ['phone-join', 'phone-play', 'phone-autofire', 'phone-follow', 'phone-pinata', 'phone-ride', 'phone-iphone', 'phone-combo', 'phone-vote', 'phone-screens'];
export const STAGE_ROWS = [
  [/^public\/js\/studio\.js$/, []],                          // the photo studio (npm run closeups): nothing in the game loads it
  [/^public\/(admin\.html|js\/admin\.js)$/, ['admin-page', 'modes']],
  [/^public\/js\/hostmenu\.js$/, ['admin-page']],
  [/^public\/js\/ballot\.js$|^server\/vote\.js$/, ['map-vote', 'phone-vote']],
  [/^public\/(screen\.html|js\/screen\.js|css\/screen\.css)$|^server\/leaderboard\.js$/, ['big-screen', 'map-vote']],
  [/^public\/(mapview\.html|js\/mapview\.js|js\/topdown\.js)$|^server\/deathlog\.js$/, ['map-viewer']],
  [/^public\/(check\.html|css\/check\.css|js\/check\.js|js\/check-logic\.js)$/, ['check-page']],
  [/^public\/(js\/(touch-controls|autofire|aimassist)\.js|css\/touch\.css)$/, PHONE],
  [/^public\/js\/touch\.js$/, [...PHONE, 'check-page']],       // the device check page imports it
  [/^public\/js\/calls\.js$/, ['calls']],
  [/^public\/js\/buymenu\.js$/, ['buy', 'hosting', 'phone-join']],
  [/^server\/combos\.js$/, ['combos']],
  [/^server\/pinata\.js$|^public\/js\/pinata(words)?\.js$/, ['pinata', 'phone-pinata']],
  [/^(server\/horses\.js|public\/js\/horse\.js)$/, ['phone-ride']],
  [/^server\/bomb\.js$/, ['objective', 'match-end', 'explosion']],
  [/^server\/(whiskey|wanted|kegs)\.js$/, ['western']],
  [/^(server\/(lasso|duel|gatling|train|drops)\.js|public\/js\/(frontier|decor-mine|decor-creek|decor-mission)\.js)$/, ['frontier']],
];
