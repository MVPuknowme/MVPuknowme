// Only publish or probe explicit origins. Never echo credentials or URL parameters.
export function parseOrigin(value) {
  const input = value?.trim();
  const invalid = new Error('Expected an HTTPS origin without credentials, path, query or fragment.');
  if (!input || !/^https?:\/\/[^\s\\/?#@,]+\/?$/i.test(input) || !URL.canParse(input)) throw invalid;
  const url = new URL(input);
  if (url.hostname !== '[::1]' && !url.hostname.split('.').every(
    label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
  )) throw invalid;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw invalid;
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw invalid;
  return url.origin;
}
