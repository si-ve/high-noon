import { test } from 'node:test'; import assert from 'node:assert/strict';
import { qrModules } from '../public/js/qr.js';
import { lanUrls } from '../server/index.js';

test('an address becomes a square QR code with the three finder patterns', () => {
  const { size, dark } = qrModules('http://192.168.178.20:3000');
  assert.equal((size - 21) % 4, 0);
  for (const [ox, oy] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    for (let i = 0; i < 7; i++) assert.ok(dark(ox + i, oy) && dark(ox + i, oy + 6) && dark(ox, oy + i) && dark(ox + 6, oy + i), 'ring');
    assert.equal(dark(ox + 1, oy + 1), false); assert.equal(dark(ox + 3, oy + 3), true);
  }
});
test('the address of a real network card comes before those of virtual ones', () => {
  const v4 = address => [{ family: 'IPv4', internal: false, address }];
  const urls = lanUrls(3000, {
    'vEthernet (WSL)': v4('172.29.16.1'), 'VirtualBox Host-Only Network': v4('192.168.56.1'), 'Loopback': [{ family: 'IPv4', internal: true, address: '127.0.0.1' }],
    'Ethernet 2': v4('169.254.3.4'), 'WLAN': v4('192.168.178.20'),
  });
  assert.equal(urls[0], 'http://192.168.178.20:3000');
  assert.equal(urls.length, 4); assert.equal(urls.at(-1), 'http://169.254.3.4:3000');
});
test('on Mac and Linux, VPN and virtual machine adapters come after the Wi-Fi', () => {
  const v4 = address => [{ family: 'IPv4', internal: false, address }];
  const urls = lanUrls(3000, {
    utun3: v4('10.8.0.2'), virbr0: v4('192.168.122.1'), 'br-1f2e': v4('192.168.49.1'), wg0: v4('10.0.0.2'), wlp2s0: v4('192.168.178.20'),
  });
  assert.equal(urls[0], 'http://192.168.178.20:3000');
});
