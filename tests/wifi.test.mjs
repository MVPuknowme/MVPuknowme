import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accessFor, wifiHandler } from '../scripts/skygrid-wifi.mjs';
import { parseOrigin } from '../lib/public-origin.mjs';

const address = '192.168.12.35';
const wifi = [{ address, netmask: '255.255.255.0', internal: false, family: 'IPv4' }];

test('select only an assigned private IPv4 address for the Wi-Fi listener', () => {
  const allowed = accessFor(address, { wifi });
  assert.equal(allowed('192.168.12.91'), true);
  for (const peer of ['192.168.13.1', '203.0.113.11', '127.0.0.1', undefined]) assert.equal(allowed(peer), false);
  for (const ip of ['0.0.0.0', '203.0.113.1', '169.254.169.254', '192.168.12.78']) {
    assert.throws(() => accessFor(ip, { wifi }));
  }
  assert.throws(() => accessFor(address, { wifi, other: wifi }));
  assert.throws(() => accessFor(address, { wifi: [{ ...wifi[0], netmask: '0.0.0.0' }] }));
});

test('port 3000 restricts peers, host, method and route including rewrite parameters', async () => {
  const handler = wifiHandler(address, accessFor(address, { wifi }));
  async function status(url, method = 'GET', remoteAddress = '192.168.12.91', host = address + ':3000') {
    const res = { writeHead(code) { this.statusCode = code; }, setHeader() {}, end() {} };
    await handler({ url, method, socket: { remoteAddress }, headers: { host } }, res);
    return res.statusCode;
  }
  assert.equal(await status('/health.json'), 200);
  assert.equal(await status('/health.json', 'POST'), 405);
  assert.equal(await status('/health.json', 'GET', '192.168.99.3'), 403);
  assert.equal(await status('/health.json', 'GET', '192.168.12.91', 'other.example:3000'), 403);
  for (const path of ['/api/intake', '/?__path=/api/intake', '/api/pay/quote?amount=50']) assert.equal(await status(path), 404);
});

test('public IP origin requires HTTPS and remains separate from the local listener', () => {
  assert.equal(parseOrigin('https://192.0.2.12:3000/'), 'https://192.0.2.12:3000');
  assert.throws(() => parseOrigin('http://192.0.2.12:3000'));
});
