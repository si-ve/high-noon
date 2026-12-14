// Who listens on a port on Mac and Linux. Macs come with lsof; many Linux systems only have ss.
import { execFileSync } from 'node:child_process';

const capture = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

function listeners(port, run) {
  const tools = [
    ['lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], out => out.match(/^\d+$/gm)],
    ['ss', ['-H', '-ltnp', `sport = :${port}`], out => out.match(/(?<=pid=)\d+/g)],
  ];
  for (const [cmd, args, read] of tools) {
    try { return [...new Set((read(run(cmd, args)) ?? []).map(Number))]; }
    catch (err) { if (err.code !== 'ENOENT') return []; }     // lsof exits with 1 when nothing listens
  }
  return [];
}

// The same shape as the list stop-old-server.js gets from Windows.
export function unixHolders(port, run = capture) {
  return listeners(port, run).flatMap(pid => {
    let line;
    try { line = run('ps', ['-ww', '-p', String(pid), '-o', 'args=']).trim(); } catch { return []; }     // it has just ended
    // The process name is no help: on Linux, Node may call itself "MainThread".
    const name = /(^|\/)node(js)?(\s|$)/.test(line) ? 'node' : line.split(/\s/)[0].split('/').at(-1);
    return [{ ProcessId: pid, Name: name, CommandLine: line }];
  });
}
