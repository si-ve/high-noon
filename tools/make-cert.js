// Makes a self-signed certificate for this machine's LAN addresses (data/tls/cert.pem and key.pem), which switches
// HTTPS on. Run: npm run cert. Every device warns once, because nobody vouches for such a certificate.
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lanUrls } from '../server/index.js';
import { SHORT_NAME } from '../server/shortname.js';

const NAME = 'High Noon self-signed';
const DAYS = 397;                     // Apple refuses server certificates that last longer

// Mac and Linux have it; on Windows it comes with Git.
export function findOpenssl() {
  const places = ['openssl'];
  if (process.platform === 'win32' && process.env.ProgramFiles) places.push(path.join(process.env.ProgramFiles, 'Git', 'usr', 'bin', 'openssl.exe'));
  return places.find(p => { try { execFileSync(p, ['version'], { stdio: 'ignore' }); return true; } catch { return false; } }) ?? null;
}

const isOurs = file => { try { return new X509Certificate(fs.readFileSync(file)).subject.includes(NAME); } catch { return false; } };

export function makeCert(dir, addresses) {
  const openssl = findOpenssl();
  if (!openssl) throw new Error('OpenSSL was not found. On Windows it comes with Git (https://git-scm.com).');
  const cert = path.join(dir, 'cert.pem'), key = path.join(dir, 'key.pem'), config = path.join(dir, 'openssl.cnf');
  if (fs.existsSync(cert) && !isOurs(cert)) throw new Error(`${cert} was not made by this tool; move it away first.`);
  fs.mkdirSync(dir, { recursive: true });
  const names = ['DNS:localhost', `DNS:${SHORT_NAME}`, ...[...new Set(['127.0.0.1', ...addresses])].map(a => `IP:${a}`)];
  fs.writeFileSync(config, ['[req]', 'distinguished_name = dn', 'prompt = no', 'x509_extensions = ext', '[dn]', `CN = ${NAME}`,
    '[ext]', 'basicConstraints = critical,CA:FALSE', 'extendedKeyUsage = serverAuth', `subjectAltName = ${names.join(',')}`, ''].join('\n'));
  try {
    execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', String(DAYS), '-config', config, '-keyout', key, '-out', cert], { stdio: 'pipe' });
  } finally { fs.rmSync(config, { force: true }); }
  return names;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'tls');
  try {
    const names = makeCert(dir, lanUrls(0).map(u => new URL(u).hostname));
    console.log(`Certificate made for ${names.join(', ')}\n  ${path.resolve(dir)}\nRestart the server to use it. To go back to plain HTTP, delete that folder.`);
  } catch (err) { console.error(err.message); process.exit(1); }
}
