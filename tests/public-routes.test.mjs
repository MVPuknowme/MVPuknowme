import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { parseOrigin } from '../lib/public-origin.mjs';
import handler from '../api/runtime.mjs';

const run = promisify(execFile);
const checker = 'scripts/check-skygrid-public-routes.mjs';
async function monitor(origins, env = {}) {
  try {
    const result = await run(process.execPath, [checker], { timeout: 12000, env: {
      SKYGRID_ROUTE_CHECK_BASE_URLS: origins.join(','),
      SKYGRID_ROUTE_CHECK_REQUIRE_ALL: 'true', ...env
    } });
    return { ...result, code: 0 };
  } catch (error) {
    return error;
  }
}

async function fixture(t, respond) {
  const server = createServer(respond);
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

test('workflow requires every origin and the CLI rejects an empty list', async () => {
  const workflow = readFileSync('.github/workflows/skygrid-public-route-check.yml', 'utf8');
  assert.match(workflow, /SKYGRID_ROUTE_CHECK_REQUIRE_ALL: 'true'/);
  assert.doesNotMatch(workflow, /if:.*vars\.SKYGRID_ROUTE_CHECK_BASE_URLS/);
  const result = await monitor([]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Set SKYGRID_ROUTE_CHECK_BASE_URLS/);
});

test('reject credentials, invalid hosts, HTTP public origins and hidden paths', async () => {
  for (const input of ['https://user:secret@example.org', 'http://example.org', 'https://a&b.example',
    'https://example.org/prod', 'https://example.org?token=secret', 'https://example.org#foo']) {
    assert.throws(() => parseOrigin(input));
  }
  assert.equal(parseOrigin('https://TEST.example/'), 'https://test.example');
  const result = await monitor(['https://user:secret@example.org']);
  assert.equal(result.code, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /secret/);
  assert.equal((await monitor(['http://127.0.0.1'], { GITHUB_ACTIONS: 'true' })).code, 1);
});

test('local Node handler serves five valid routes and quotes without executing', async t => {
  const urls = [];
  const origin = await fixture(t, (req, res) => {
    urls.push(req.url);
    return handler(req, res);
  });
  const result = await monitor([origin]);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(urls, ['/', '/health.json', '/api/highway/status',
    '/api/highway/postman', '/api/pay/quote?amount=25']);
  const quote = await (await fetch(origin + urls[4])).json();
  assert.equal(quote.quote_only, true);
  assert.equal(quote.payment_activation, 'not performed');
  assert.equal(quote.amount_usd, 25);
});

test('a healthy origin cannot mask a second one returning HTTP 402', async t => {
  const good = await fixture(t, handler);
  const bad = await fixture(t, (_, res) => {
    res.writeHead(402, { 'content-type': 'application/json' });
    res.end('{"error":"paused"}');
  });
  const mixed = await monitor([good, bad]);
  assert.equal(mixed.code, 1);
  assert.equal(mixed.stdout.match(/PASS 200/g)?.length, 5);
  assert.equal(mixed.stdout.match(/FAIL 402/g)?.length, 5);
});

test('redirects and malformed health responses fail the check', async t => {
  const good = await fixture(t, handler);
  const bad = await fixture(t, (req, res) => {
    if (req.url === '/health.json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{');
    } else {
      res.writeHead(302, { location: good + req.url });
      res.end();
    }
  });
  const result = await monitor([bad]);
  assert.equal(result.code, 1);
  assert.equal(result.stdout.match(/FAIL /g)?.length, 5);
  assert.match(result.stderr, /invalid JSON body/);
});

test('HTTP 200 with a failed JSON health check is not healthy', async t => {
  const bad = await fixture(t, (req, res) => {
    if (req.url !== '/health.json') return handler(req, res);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"ok":false}');
  });
  const result = await monitor([bad]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /expected a successful SKYGRID response/);
});
