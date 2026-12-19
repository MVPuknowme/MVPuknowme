#!/usr/bin/env node
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { handleSkygridRequest } from '../lib/skygrid-runtime.mjs';

const port = 3000;
const routes = new Set(['/', '/health.json', '/api/highway/status', '/api/highway/postman', '/api/pay/quote?amount=25']);
const privateIp = ip => isIPv4(ip) && /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(ip);
const number = ip => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);

export function accessFor(address, interfaces) {
  if (address === '127.0.0.1') return peer => peer === address;
  if (!privateIp(address)) throw new Error('Choose the private IPv4 address assigned to your trusted Wi-Fi adapter.');
  const matches = Object.values(interfaces ?? networkInterfaces()).flat()
    .filter(adapter => !adapter.internal && adapter.address === address && adapter.family === 'IPv4');
  if (matches.length !== 1 || !isIPv4(matches[0].netmask)) throw new Error('The selected address must be assigned to exactly one local adapter.');
  const mask = number(matches[0].netmask);
  const bits = mask.toString(2);
  if (!/^1{8,32}0*$/.test(bits) || bits.length !== 32) throw new Error('Invalid local subnet mask.');
  return peer => privateIp(peer) && (number(peer) & mask) === (number(address) & mask);
}

export function wifiHandler(address, allowed) {
  return async (req, res) => {
    const deny = status => {
      res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'text/plain' });
      res.end('Request outside the read-only SKYGRID demo.');
    };
    if (!allowed(req.socket.remoteAddress) || req.headers.host !== address + ':' + port) return deny(403);
    if (req.method !== 'GET') return deny(405);
    if (!routes.has(req.url)) return deny(404);
    try {
      await handleSkygridRequest(req, res);
    } catch {
      if (!res.headersSent) deny(500);
      else res.destroy();
    }
  };
}

function start() {
  const address = process.argv[2];
  if (!address || process.argv.length !== 3) throw new Error('Supply one trusted Wi-Fi IPv4 address, or 127.0.0.1 for a local check.');
  const allowed = accessFor(address);
  const server = createServer(wifiHandler(address, allowed));
  server.on('error', err => {
    console.error('SKYGRID could not bind the selected address on port 3000.', err.code);
    process.exitCode = 1;
  });
  server.listen(port, address, () => {
    console.log('Read-only SKYGRID demo. Use only on a trusted network. Stop with Ctrl+C.');
    console.log('http://' + address + ':' + port + '/health.json');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { start(); }
  catch (err) {
    console.error(err.code === 'ERR_SYSTEM_ERROR' ? 'Cannot inspect local network interfaces. Wi-Fi listener was not started.' : err.message);
    process.exitCode = 1;
  }
}
