#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseOrigin } from '../lib/public-origin.mjs';

const collection = 'postman/skygrid-runtime-proof-lane.postman_collection.json';
const environment = 'postman/skygrid-public.environment.json';
const useFallback = process.argv.includes('--fallback');
const target = useFallback
  ? process.env.SKYGRID_FALLBACK_PROOF_URL
  : process.env.SKYGRID_PROOF_BASE_URL || process.env.SKYGRID_ROUTE_CHECK_BASE_URLS?.split(',')[0];

let baseUrl;
try {
  baseUrl = parseOrigin(target?.trim());
} catch {
  const source = useFallback ? 'SKYGRID_FALLBACK_PROOF_URL' : 'SKYGRID_PROOF_BASE_URL or SKYGRID_ROUTE_CHECK_BASE_URLS';
  console.error(`Set ${source} to an approved public HTTPS origin.`);
  process.exit(1);
}
if (process.env.GITHUB_ACTIONS === 'true' && !baseUrl.startsWith('https://')) {
  console.error('A public proof requires HTTPS.');
  process.exit(1);
}

const timeoutMs = process.env.SKYGRID_PROOF_TIMEOUT_MS || '15000';
if (!/^[1-9][0-9]*$/.test(timeoutMs) || Number(timeoutMs) > 2_147_483_647) {
  console.error('Set SKYGRID_PROOF_TIMEOUT_MS to a positive 32-bit integer.');
  process.exit(1);
}

for (const file of [collection, environment]) {
  if (!existsSync(file)) {
    console.error(`Missing Postman file: ${file}`);
    process.exit(1);
  }
}

const args = [
  '--yes', 'newman@6.2.1', 'run', collection,
  '--environment', environment,
  '--env-var', `skygrid_base=${baseUrl}`,
  '--env-var', `${useFallback ? 'fallback_base' : 'canonical_base'}=${baseUrl}`,
  '--env-var', 'auth_mode=none-for-public-routes',
  '--ignore-redirects',
  '--timeout-request', timeoutMs,
  '--bail', 'failure'
];

console.log(`Checking the ${useFallback ? 'explicit fallback' : 'primary'} SKYGRID origin.`);
// On Windows invoke Node's bundled npx directly instead of using the cmd shell.
const windows = process.platform === 'win32';
if (windows) args.unshift(join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js'));
const child = spawn(windows ? process.execPath : 'npx', args, { stdio: 'inherit', shell: false });

child.on('error', () => {
  console.error('Could not start Newman with npx.');
  process.exitCode = 1;
});
child.on('exit', (code, signal) => {
  if (signal) console.error(`Newman terminated by signal ${signal}`);
  process.exitCode = code ?? 1;
});
