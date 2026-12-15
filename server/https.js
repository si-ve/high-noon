// HTTPS, for what browsers only allow on secure pages. It is on when there is a certificate; plain HTTP and HTTPS
// then share the port, so an address typed without https:// still arrives.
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
  front.closeAllConnections = () => { for (const s of sockets) s.destroy(); };
  return front;
}
