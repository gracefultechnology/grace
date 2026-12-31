import {test} from 'vitest';
import assert from 'node:assert/strict';
import {startWorker} from './worker.mjs';

const appId = 'technology.graceful.grace';

test('assetlinks names only the Grace app; the return page keeps the code on the device', async () => {
  const worker = startWorker({});
  const request = (path, init) => worker.dispatchFetch(`https://graceful.technology${path}`, init);
  const links = await request('/.well-known/assetlinks.json');
  assert.equal(links.status, 200);
  assert.match(links.headers.get('content-type'), /^application\/json/);
  const [statement, ...rest] = await links.json();
  assert.equal(rest.length, 0);
  assert.ok(statement.relation.includes('delegate_permission/common.handle_all_urls'));
  assert.equal(statement.target.package_name, appId);
  for (const fingerprint of statement.target.sha256_cert_fingerprints) assert.match(fingerprint, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  const page = await request('/auth/google/return?error=oauth_authentication_failed&state=s');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  const csp = page.headers.get('content-security-policy');
  assert.match(csp, /default-src 'none'/); assert.match(csp, /script-src 'self'/); assert.doesNotMatch(csp, /connect-src/);
  const html = await page.text();
  assert.match(html, /<script src="\/auth\/google\/return\.js"><\/script>/);
  assert.doesNotMatch(html, /oauth_authentication_failed/, 'Nothing from the address is written into the page');
  const script = await (await request('/auth/google/return.js')).text();
  assert.ok(script.indexOf('location.hash') < script.indexOf('history.replaceState'), 'The fragment is read before it is dropped');
  assert.ok(script.includes(`package=${appId};end`));
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon/, 'The code is never sent anywhere');
  assert.equal((await request('/auth/google/return', {method: 'POST'})).status, 405);
});
