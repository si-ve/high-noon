// HTTPS, for what browsers only allow on secure pages. It is on when there is a certificate; plain HTTP and HTTPS
// then share the port, so an address typed without https:// still arrives.
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { isLoopback } from './http.js';

const FIRST_BYTE_MS = 10000, TLS_HANDSHAKE = 22;
const HOST = /^([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d+)?$/i;

export function loadTls(dir) {
  const files = ['cert.pem', 'key.pem'].map(f => path.join(dir, f));
  const missing = files.filter(f => !fs.existsSync(f));
  if (missing.length === files.length) return null;
  if (missing.length) throw new Error(`HTTPS needs both files, ${missing[0]} is missing`);
  const [cert, key] = files.map(f => fs.readFileSync(f));
  return { cert, key };
}

// What is wrong with the certificate: expired (or about to), or not valid for an address this machine has now. Phones
// then show a scary page, so the host is told at startup, with the way out.
export function certProblems(pem, addresses, now = new Date(), warnDays = 14) {
  let cert;
  try { cert = new X509Certificate(pem); } catch { return ['the certificate file cannot be read']; }
  const problems = [], left = (Date.parse(cert.validTo) - now.getTime()) / 864e5;
  if (left < 0) problems.push(`the certificate expired on ${new Date(cert.validTo).toISOString().slice(0, 10)}`);
  else if (left < warnDays) problems.push(`the certificate expires in ${Math.ceil(left)} days`);
  const missing = addresses.filter(a => !cert.checkIP(a));
  if (missing.length) problems.push(`the certificate does not cover ${missing.join(', ')}`);
  return problems;
}

// Other devices are sent on to HTTPS. The host machine is served as it is: localhost counts as secure already, and
// a tunnel arrives here after doing HTTPS itself. The redirect is temporary so that HTTPS can be switched off again.
export const redirectPlain = handler => (req, res) => {
  if (isLoopback(req.socket.remoteAddress)) return handler(req, res);
  const host = req.headers.host;
  if (!HOST.test(host ?? '')) { res.writeHead(400); return res.end(); }
  res.writeHead(307, { location: `https://${host}${req.url}` });
  res.end();
};

// One listening port for two servers: a TLS connection opens with a handshake byte, plain HTTP with a letter.
export function sharePort(plain, secure) {
  const sockets = new Set();
  const front = net.createServer(socket => {
    sockets.add(socket); socket.once('close', () => sockets.delete(socket));
    const drop = () => socket.destroy();
    socket.on('error', drop); socket.setTimeout(FIRST_BYTE_MS, drop);
    socket.once('data', first => {
      socket.setTimeout(0); socket.off('timeout', drop);
      socket.pause(); socket.unshift(first);
      (first[0] === TLS_HANDSHAKE ? secure : plain).emit('connection', socket);
      process.nextTick(() => socket.resume());        // right away, the bytes would be gone before TLS listens
    });
  });
  return Object.assign(front, { closeAllConnections: () => { for (const s of sockets) s.destroy(); } });
}
