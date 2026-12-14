// Run by the start scripts (start-server.bat, .sh, .command). A High Noon server that is still running is restarted
// or, if asked for, just ended ("stop" after the script's name, or S at the question). Anything else using the port
// is named and left alone. Exit code 3 tells the start script not to start a server.
import { execFileSync } from 'node:child_process';
import net from 'node:net';
import readline from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { DEFAULT_PORT } from '../shared/constants.js';
import { unixHolders } from './port-holders.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;
const NO_START = 3, ANSWER_TIME = 5000;
const stopOnly = process.argv[2]?.toLowerCase() === 'stop';

function windowsHolders() {
  const query = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`
    + ` | ForEach-Object { Get-CimInstance Win32_Process -Filter ('ProcessId=' + $_) } | Select-Object ProcessId, Name, CommandLine | ConvertTo-Json -Compress; exit 0`;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', query], { encoding: 'utf8' }).trim();
  return out ? [JSON.parse(out)].flat() : [];
}

// Many projects run "node server/index.js", so the page has to be ours too.
async function servesTheGame() {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) });
    return (await res.text()).includes('<title>High Noon</title>');
  } catch { return false; }
}

const isFree = () => new Promise(resolve => {
  const s = net.createServer().once('error', () => resolve(false));
  s.listen(port, '0.0.0.0', () => s.close(() => resolve(true)));
});

// Restart without waiting for anyone, unless somebody types S. Ctrl+C leaves everything as it is.
function wantsStopOnly() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => {
    // The first call wins; closing the input calls it again, which changes nothing.
    const done = text => { resolve(text.trim().toLowerCase() === 's'); clearTimeout(timer); rl.close(); };
    const timer = setTimeout(() => { process.stdout.write('\n'); done(''); }, ANSWER_TIME);
    rl.once('line', done);
    rl.once('close', () => done(''));
    rl.once('SIGINT', () => process.exit(NO_START));
    rl.setPrompt(`A server is already running. Enter = restart it, S + Enter = stop it (restarts in ${ANSWER_TIME / 1000} s): `);
    rl.prompt();
  });
}

const found = process.platform === 'win32' ? windowsHolders() : unixHolders(port);
const page = found.length > 0 && await servesTheGame();
const isOurs = p => page && /^node(\.exe)?$/i.test(p.Name) && /server[\\/]index\.js/.test(p.CommandLine ?? '');
const ours = found.filter(isOurs);
for (const p of found) if (!isOurs(p)) console.log(`Port ${port} is used by another program (${p.Name}, PID ${p.ProcessId}). It is left running.`);

const end = stopOnly || (ours.length > 0 && await wantsStopOnly());
for (const p of ours) {
  process.kill(p.ProcessId);
  for (let i = 0; i < 50 && !await isFree(); i++) await sleep(100);
  console.log(`Stopped the server that was still running (PID ${p.ProcessId}).`);
}
// Another user's program, or a Linux with neither lsof nor ss.
if (!found.length && !await isFree()) console.log(`Port ${port} is in use, but it cannot be seen by which program. Nothing was stopped.`);
else if (stopOnly && !ours.length) console.log('No server is running.');
if (end) process.exitCode = NO_START;
