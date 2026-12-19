#!/usr/bin/env node

import { parseOrigin } from '../lib/public-origin.mjs';

const REQUIRED_ROUTES = [
  { path: '/', type: 'html', expected: [200] },
  { path: '/health.json', type: 'json', expected: [200] },
  { path: '/api/highway/status', type: 'json', expected: [200] },
  { path: '/api/highway/postman', type: 'json-compatible', expected: [200] },
  { path: '/api/pay/quote?amount=25', type: 'json', expected: [200] }
];

const baseUrls = (process.env.SKYGRID_ROUTE_CHECK_BASE_URLS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

if (baseUrls.length === 0) {
  console.error('Set SKYGRID_ROUTE_CHECK_BASE_URLS to the public SKYGRID endpoint(s) to check.');
  process.exit(1);
}
let targets;
let canonical;
try {
  targets = [...new Set(baseUrls.map(parseOrigin))];
  if (process.env.GITHUB_ACTIONS === 'true' && targets.some(url => !url.startsWith('https://'))) {
    throw new Error('Public checks require HTTPS.');
  }
  if (process.env.SKYGRID_REQUIRE_CANONICAL_DOMAIN?.toLowerCase() === 'true') {
    canonical = parseOrigin(process.env.SKYGRID_BASE_URL);
    if (!targets.includes(canonical)) throw new Error('Missing canonical target.');
  }
} catch {
  console.error('Supply approved HTTPS origins with no credentials, path, query or fragment. If required, include SKYGRID_BASE_URL in the target list.');
  process.exit(1);
}
const timeoutMs = Number.parseInt(process.env.SKYGRID_ROUTE_CHECK_TIMEOUT_MS || '15000', 10);
const requireAllTargets = String(process.env.SKYGRID_ROUTE_CHECK_REQUIRE_ALL || '').toLowerCase() === 'true';
const targetResults = new Map();

function buildUrl(baseUrl, routePath) {
  return new URL(routePath, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString();
}

async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'user-agent': 'skygrid-route-check/1.1',
        accept: 'application/json,text/html;q=0.9,*/*;q=0.8'
      }
    });
    return { response, text: await response.text() };
  } finally {
    clearTimeout(timer);
  }
}

function looksLikeJson(text) {
  const trimmed = text.trim();
  return trimmed.startsWith('{') || trimmed.startsWith('[');
}

function validatePayload(route, text, contentType) {
  if (route.type === 'json') {
    if (!contentType.includes('application/json')) {
      return `expected JSON content-type, received ${contentType || 'missing content-type'}`;
    }

    try {
      const body = JSON.parse(text);
      if (body?.ok !== true) return 'expected a successful SKYGRID response';
      if (route.path === '/health.json' && !String(body.service || body.product).includes('SKYGRID')) {
        return 'unexpected service in health response';
      }
      if (route.path.startsWith('/api/pay/quote') && body.quote_only !== true) {
        return 'expected a quote-only response';
      }
    } catch (error) {
      return `invalid JSON body: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  if (route.type === 'json-compatible') {
    if (!contentType.includes('application/json') && !looksLikeJson(text)) {
      return `expected JSON-compatible body, received ${contentType || 'missing content-type'}`;
    }

    try {
      JSON.parse(text);
    } catch (error) {
      return `invalid JSON-compatible body: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  if (route.type === 'html') {
    if (!text.toLowerCase().includes('<!doctype html') && !text.toLowerCase().includes('<html')) {
      return 'expected HTML body marker';
    }
  }

  return null;
}

for (const baseUrl of targets) {
  console.log(`\n== SKYGRID public route check: ${baseUrl} ==`);
  const failures = [];

  for (const route of REQUIRED_ROUTES) {
    const url = buildUrl(baseUrl, route.path);
    const startedAt = Date.now();

    try {
      const { response, text } = await fetchWithTimeout(url);
      const elapsedMs = Date.now() - startedAt;
      const contentType = response.headers.get('content-type') || '';
      const statusOk = route.expected.includes(response.status);
      const payloadError = statusOk ? validatePayload(route, text, contentType) : null;
      const line = `${response.status} ${route.path} ${elapsedMs}ms ${contentType}`;

      console.log(statusOk && !payloadError ? `PASS ${line}` : `FAIL ${line}`);

      if (!statusOk) {
        failures.push({ baseUrl, route: route.path, error: `expected ${route.expected.join('/')} received ${response.status}` });
      } else if (payloadError) {
        failures.push({ baseUrl, route: route.path, error: payloadError });
      }
    } catch (error) {
      const elapsedMs = Date.now() - startedAt;
      const message = error instanceof Error ? error.message : String(error);
      console.log(`FAIL ERR ${route.path} ${elapsedMs}ms ${message}`);
      failures.push({ baseUrl, route: route.path, error: message });
    }
  }

  targetResults.set(baseUrl, {
    ok: failures.length === 0,
    failures
  });
}

const passingTargets = [...targetResults.entries()].filter(([, result]) => result.ok);
const canonicalResult = targetResults.get(canonical);
const hardFailures = [];

if (requireAllTargets) {
  for (const [baseUrl, result] of targetResults.entries()) {
    if (!result.ok) hardFailures.push(...result.failures);
  }
} else if (passingTargets.length === 0) {
  for (const result of targetResults.values()) hardFailures.push(...result.failures);
}

if (!requireAllTargets && passingTargets.length && canonicalResult && !canonicalResult.ok) {
  hardFailures.push(...canonicalResult.failures);
}

if (hardFailures.length > 0) {
  console.error('\nSKYGRID public route check failed:');
  for (const failure of hardFailures) {
    console.error(`- ${failure.baseUrl}${failure.route}: ${failure.error}`);
  }
  process.exit(1);
}

console.log('\nSKYGRID public route check passed.');
