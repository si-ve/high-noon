// A short address for the room: http://highnoon.local instead of a row of numbers. Phones and computers ask the whole Wi-Fi who
// goes by a name that ends in .local (multicast DNS), and this answers for ours. Some guest networks do not pass such questions
// on, and old Androids do not ask, so the numbers and the QR code stay the first choice.
import dgram from 'node:dgram';
import os from 'node:os';

export const SHORT_NAME = 'highnoon.local';
const GROUP = '224.0.0.251', PORT = 5353, A = 1, ANY = 255, TTL = 60;

export const shortUrl = (port, secure = false) => `${secure ? 'https' : 'http'}://${SHORT_NAME}${port === (secure ? 443 : 80) ? '' : `:${port}`}`;

// The name that starts at `at`, and where the message goes on after it. A name may end in a pointer to an earlier one.
function readName(data, at) {
  const labels = []; let next = null;
  for (let hops = 0; hops < 20;) {
    const n = data[at]; if (n === undefined) return null;
    if (n === 0) return { name: labels.join('.').toLowerCase(), next: next ?? at + 1 };
    if ((n & 0xc0) === 0xc0) { if (at + 1 >= data.length) return null; next ??= at + 2; at = (n & 0x3f) << 8 | data[at + 1]; hops++; continue; }
    if (n > 63 || at + 1 + n > data.length || labels.length > 20) return null;
    labels.push(data.toString('latin1', at + 1, at + 1 + n)); at += n + 1;
  }
  return null;
}
// The reply to a packet from the network, or null when nobody asked for us.
export function answer(data, address) {
  if (data.length < 17 || data.readUInt16BE(2) & 0x8000) return null;          // too short, or itself an answer
  let at = 12, asked = false;
  for (let i = 0; i < Math.min(20, data.readUInt16BE(4)) && !asked; i++) {
    const q = readName(data, at); if (!q || q.next + 4 > data.length) return null;
    asked = q.name === SHORT_NAME && [A, ANY].includes(data.readUInt16BE(q.next)) && (data.readUInt16BE(q.next + 2) & 0x7fff) === 1; at = q.next + 4;
  }
  if (!asked) return null;
  const head = Buffer.alloc(12); head.writeUInt16BE(0x8400, 2); head.writeUInt16BE(1, 6);
  const name = Buffer.concat([...SHORT_NAME.split('.').map(l => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])), Buffer.from([0])]);
  const rest = Buffer.alloc(10); rest.writeUInt16BE(A, 0); rest.writeUInt16BE(0x8001, 2); rest.writeUInt32BE(TTL, 4); rest.writeUInt16BE(4, 8);
  return Buffer.concat([head, name, rest, Buffer.from(address.split('.').map(Number))]);
}
// One ear on every network this machine is in, each answering with the address it has there. Returns a function that stops it.
// A network where it cannot listen is left out; the game does not depend on it.
export function answerShortName(addresses = lanAddresses(), onError = _err => {}) {
  const ears = addresses.map(address => {
    const ear = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    ear.on('error', err => { onError(err); try { ear.close(); } catch {} });
    ear.on('message', (data, from) => { const reply = sameNet(from.address, address) && answer(data, address); if (reply) { ear.send(reply, PORT, GROUP, () => {}); if (from.port !== PORT) ear.send(withId(reply, data), from.port, from.address, () => {}); } });
    ear.bind(PORT, () => { try { ear.addMembership(GROUP, address); ear.setMulticastInterface(address); ear.setMulticastTTL(255); } catch (err) { onError(err); } });
    ear.unref(); return ear;
  });
  return () => { for (const ear of ears) try { ear.close(); } catch {} };
}
// Whoever asks from an ordinary port wants the number of their question back.
const withId = (reply, data) => { const r = Buffer.from(reply); data.copy(r, 0, 0, 2); return r; };
const lans = () => Object.values(os.networkInterfaces()).flat().filter(i => i?.family === 'IPv4' && !i.internal);
export const lanAddresses = () => lans().map(i => i.address);
const bits = ip => ip.split('.').reduce((n, b) => (n << 8 | Number(b)) >>> 0, 0);
const sameNet = (a, own) => { const i = lans().find(l => l.address === own); return !!i && (bits(a) & bits(i.netmask)) === (bits(own) & bits(i.netmask)); };
