// Run by start-server.bat: ends a High Noon server that is still running, so its port is free again.
// Anything else using the port is named and left alone.
import { execFileSync } from 'node:child_process';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { DEFAULT_PORT } from '../shared/constants.js';

const port = Number(process.env.PORT) || DEFAULT_PORT;

function holders() {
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

const found = process.platform === 'win32' ? holders() : [];
const ours = found.length > 0 && await servesTheGame();
for (const p of found) {
  if (ours && /^node(\.exe)?$/i.test(p.Name) && /server[\\/]index\.js/.test(p.CommandLine ?? '')) {
    process.kill(p.ProcessId);
    for (let i = 0; i < 50 && !await isFree(); i++) await sleep(100);
    console.log(`Stopped the server that was still running (PID ${p.ProcessId}).`);
  } else console.log(`Port ${port} is used by another program (${p.Name}, PID ${p.ProcessId}). It is left running.`);
}
