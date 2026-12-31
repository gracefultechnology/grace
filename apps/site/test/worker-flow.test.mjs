import {test, vi} from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {Log, LogLevel} from 'miniflare';
import {LIMITS} from '../src/lib.js';
import {applyMigrations, startWorker, wrangler} from './worker.mjs';

test('signup persists once, rejects invalid requests, and protects admin HTML/CSV', async () => {
  const worker = startWorker({ADMIN_PASSWORD:'local-integration-only'});
  const db = await worker.getD1Database('DB');
  await applyMigrations(db);
  const request = (path, init) => worker.dispatchFetch(`https://site.example${path}`, init);
  const signup = data => request('/api/signup',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.7'},body:JSON.stringify(data)});
  assert.equal((await request('/api/signup')).status,405);
  assert.equal((await signup({email:'bad\r\nBcc: injected',role:'senior'})).status,400);
  assert.equal((await request('/api/signup',{method:'POST',headers:{'Content-Type':'text/plain'},body:'email=a@b.test'})).status,415);
  assert.equal((await request('/api/other')).status,404);
  assert.equal((await signup({email:'bot@example.test',role:'senior',website:'spam'})).status,200);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM signups').first()).n,0);
  const input={email:'reader@example.test',role:'caregiver',phone:'+12025550123',situation:'=1+1 <script>alert(1)</script>'};
  assert.equal((await signup(input)).status,200);
  assert.equal((await signup({...input,email:'READER@example.test',phone:'',situation:''})).status,200);
  const rows=await db.prepare('SELECT * FROM signups').all();
  assert.equal(rows.results.length,1);
  assert.equal(rows.results[0].phone,input.phone);
  assert.equal(rows.results[0].situation,input.situation);
  assert.notEqual(rows.results[0].ip_hash,'203.0.113.7');
  const anonymous=await request('/admin');
  assert.equal(anonymous.status,401);
  assert.equal(anonymous.headers.get('x-robots-tag'),'noindex, nofollow');
  const wrong={Authorization:`Basic ${Buffer.from('admin:not-the-secret').toString('base64')}`};
  assert.equal((await request('/admin',{headers:wrong})).status,401);
  assert.equal((await request('/admin/signups.csv')).status,401);
  const headers={Authorization:`Basic ${Buffer.from('admin:local-integration-only').toString('base64')}`};
  const admin=await request('/admin',{headers});
  assert.equal(admin.status,200);
  assert.equal(admin.headers.get('cache-control'),'no-store');
  assert.equal(admin.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(admin.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  const html=await admin.text();
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  const csv=await request('/admin/signups.csv',{headers});
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/'=1\+1/);
  assert.equal((await request('/admin',{method:'POST',headers})).status,405);
  let response;
  for(let i=0;i<10;i++){response=await signup({...input,email:`extra${i}@example.test`});if(response.status===429)break;}
  assert.equal(response.status,429);
  assert.equal(response.headers.get('retry-after'),'3600');
});

test('a re-signup keeps a new note unless it repeats the latest one exactly', async () => {
  const worker = startWorker({});
  const db = await worker.getD1Database('DB');
  await applyMigrations(db);
  let connection = 0;
  const note = async situation => {
    const response = await worker.dispatchFetch('https://site.example/api/signup', {method:'POST',
      headers:{'Content-Type':'application/json','CF-Connecting-IP':`203.0.113.${++connection}`},
      body:JSON.stringify({email:'notes@example.test', role:'caregiver', situation})});
    assert.equal(response.status, 200);
    return (await db.prepare('SELECT situation FROM signups').first()).situation;
  };
  const first = 'My father needs help paying his bills online; please call after 5pm, not mornings';
  assert.equal(await note(first), first);
  assert.equal(await note(first), first, 'the first note repeated is no new note');
  const day = new Date().toISOString().slice(0, 10), update = text => `\n\n[Update ${day}] ${text}`;
  assert.equal(await note('please call after 5pm'), first + update('please call after 5pm'));
  let history = first + update('please call after 5pm');
  assert.equal(await note('please call after 5pm'), history, 'the latest note repeated is skipped');
  assert.equal(await note(''), history, 'a blank note keeps the history');
  for (const text of ['call', 'after 5pm', first]) {
    history += update(text);
    assert.equal(await note(text), history, `${text} is appended`);
  }
  assert.equal(await note(first), history, 'a return to the first note, repeated, is skipped');
  history += update('mornings');
  assert.equal(await note('not mornings'.slice(4)), history);
  history += update('not mornings');
  assert.equal(await note('not mornings'), history, 'a longer note ending in the same words');
  assert.equal(await note('[Update 2026-01-01] x'), history + update('[Update 2026-01-01] x'));
});

test('past the cap the history never starts with part of a date header', async () => {
  const worker = startWorker({});
  const db = await worker.getD1Database('DB');
  await applyMigrations(db);
  const day = new Date().toISOString().slice(0, 10), header = `\n\n[Update ${day}] `, latest = 'the newest note';
  const added = header.length + latest.length;
  const old = `\n\n[Update 2026-01-02] `;
  for (let into = -2; into <= old.length + 2; into++) {
    const email = `cut${into + 2}@example.test`;
    const before = 'b'.repeat(50), after = 'a'.repeat(LIMITS.situationHistoryMax - added - old.length + into);
    const stored = before + old + after;
    await db.prepare("INSERT INTO signups (email, role, situation, ip_hash, created_at, updated_at) VALUES (?1, 'senior', ?2, 'x', 'then', 'then')").bind(email, stored).run();
    const response = await worker.dispatchFetch('https://site.example/api/signup', {method:'POST',
      headers:{'Content-Type':'application/json','CF-Connecting-IP':`203.0.113.${into + 3}`},
      body:JSON.stringify({email, role:'senior', situation:latest})});
    assert.equal(response.status, 200);
    const {situation} = await db.prepare('SELECT situation FROM signups WHERE email = ?1').bind(email).first();
    const merged = stored + header + latest;
    const cut = merged.length - LIMITS.situationHistoryMax, headerAt = before.length;
    const expected = cut > headerAt && cut < headerAt + old.length ? merged.slice(headerAt + old.length) : merged.slice(cut);
    assert.equal(situation, expected, `cut ${into} characters into the header`);
    assert.ok(situation.length <= LIMITS.situationHistoryMax);
    assert.ok(situation.endsWith(header + latest), 'the newest update is whole');
    if (cut > headerAt && cut < headerAt + old.length) assert.ok(situation.startsWith('a'), `no part of the header survives a cut through it (${into})`);
  }
});

test('admin refuses, never falls open, when ADMIN_PASSWORD is not set', async () => {
  const worker = startWorker({});
  const headers={Authorization:`Basic ${Buffer.from('admin:').toString('base64')}`};
  for (const path of ['/admin','/admin/signups.csv']) {
    assert.equal((await worker.dispatchFetch(`https://site.example${path}`)).status,503);
    assert.equal((await worker.dispatchFetch(`https://site.example${path}`,{headers})).status,503);
  }
});

test('a long history keeps the newest update, in the database and the notification email', async () => {
  const sent = [];
  class EmailLog extends Log { log(message) { const file = /^Email: (.+\.eml)$/m.exec(message)?.[1]; if (file) sent.push(file); } }
  const worker = startWorker({NOTIFY_FROM:'pilot@site.example', NOTIFY_TO:'owner@site.example'},
    {log:new EmailLog(LogLevel.INFO), email:{send_email:[{name:'NOTIFY'}]}});
  const db = await worker.getD1Database('DB');
  await applyMigrations(db);
  const notes = Array.from({length:Math.ceil(LIMITS.situationHistoryMax / LIMITS.situationMax) + 1}, (_, i) => `update ${i} `.padEnd(LIMITS.situationMax, `${i}`));
  for (const [i, situation] of notes.entries()) {
    const response = await worker.dispatchFetch('https://site.example/api/signup', {method:'POST',
      headers:{'Content-Type':'application/json','CF-Connecting-IP':`203.0.113.${i + 1}`},
      body:JSON.stringify({email:'history@example.test', role:'senior', situation})});
    assert.equal(response.status, 200);
  }
  const {situation, updated_at} = await db.prepare('SELECT situation, updated_at FROM signups').first();
  assert.equal(situation.length, LIMITS.situationHistoryMax);
  assert.ok(situation.endsWith(notes.at(-1)), 'The oldest text is dropped, never the newest update');
  await vi.waitFor(() => assert.equal(sent.length, notes.length));
  const emails = await Promise.all(sent.map(async file => {
    const raw = await fs.readFile(file, 'utf8');
    return {raw, body:Buffer.from(raw.slice(raw.indexOf('\r\n\r\n')).replace(/\s+/g, ''), 'base64').toString('utf8')};
  }));
  const newest = emails.filter(({body}) => body.includes(`Received:  ${updated_at}\r\n`));
  assert.equal(newest.length, 1, 'Exactly one notification is for the stored update');
  assert.match(newest[0].raw, /^Subject: Updated pilot signup: history@example\.test \(Senior\)$/m);
  assert.ok(newest[0].body.includes(notes.at(-1)), 'The notification carries the newest update');
});

test('/pilot and /waitlist serve the same form, and each signup records the page it came from', async () => {
  const worker = startWorker({ADMIN_PASSWORD:'local-integration-only'});
  const db = await worker.getD1Database('DB');
  await applyMigrations(db);
  const request = (path, init) => worker.dispatchFetch(`https://site.example${path}`, {redirect:'manual', ...init});
  for (const [source, heading, submit] of [['pilot', 'Be one of the first households.', 'Join the pilot'], ['waitlist', 'Join the Grace waitlist.', 'Join the waitlist']]) {
    const page = await request(`/${source}`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /^text\/html/);
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    const html = await page.text();
    assert.ok(html.includes(`<h1>${heading}</h1>`));
    assert.ok(html.includes(`<form id="signup" data-source="${source}" novalidate>`));
    assert.ok(html.includes(`<button type="submit">${submit}</button>`));
    for (const name of ['email', 'phone', 'role', 'situation', 'website']) assert.ok(html.includes(`name="${name}"`), name);
    assert.ok(html.includes(`<link rel="canonical" href="https://graceful.technology/${source}">`));
    const slash = await request(`/${source}/`);
    assert.equal(slash.status, 301);
    assert.equal(slash.headers.get('location'), `https://site.example/${source}`);
    for (const path of [`/${source}`, `/${source}/`]) assert.ok(wrangler.assets.run_worker_first.includes(path), path);
  }
  let connection = 0;
  const signup = data => request('/api/signup', {method:'POST',
    headers:{'Content-Type':'application/json','CF-Connecting-IP':`203.0.113.${++connection}`}, body:JSON.stringify({role:'caregiver', ...data})});
  const stored = async email => (await db.prepare('SELECT source FROM signups WHERE email = ?1').bind(email).first()).source;
  assert.equal((await signup({email:'wait@example.test', source:'waitlist'})).status, 200);
  assert.equal(await stored('wait@example.test'), 'waitlist');
  assert.equal((await signup({email:'old@example.test'})).status, 200);
  assert.equal(await stored('old@example.test'), 'pilot', 'a signup that names no page is a pilot signup');
  assert.equal((await signup({email:'odd@example.test', source:'elsewhere'})).status, 200);
  assert.equal(await stored('odd@example.test'), 'pilot');
  assert.equal((await signup({email:'both@example.test', source:'pilot'})).status, 200);
  assert.equal((await signup({email:'both@example.test', source:'waitlist'})).status, 200);
  assert.equal((await signup({email:'both@example.test', source:'pilot'})).status, 200);
  assert.equal(await stored('both@example.test'), 'pilot,waitlist', 'the second page is added once and the first is kept');
  const headers = {Authorization:`Basic ${Buffer.from('admin:local-integration-only').toString('base64')}`};
  const html = await (await request('/admin', {headers})).text();
  assert.ok(html.includes('<td class="nowrap">Pilot + Waitlist</td>'));
  assert.ok(html.includes('<td class="nowrap">Waitlist</td>'));
  const csv = await (await request('/admin/signups.csv', {headers})).text();
  assert.match(csv.split('\r\n')[0], /,role,source,situation,/);
  assert.match(csv, /both@example\.test,,caregiver,"pilot,waitlist",/);
});
