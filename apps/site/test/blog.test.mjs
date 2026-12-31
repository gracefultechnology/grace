import {test} from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {GOOGLE_TAG, ORIGIN, articlePage, feed, indexPage, loadArticles, render, robots, sitemap} from '../scripts/build-blog.mjs';
import {ALIAS_HOSTS, CANONICAL_HOST, canonicalRedirect} from '../src/lib.js';
import {startWorker, wrangler} from './worker.mjs';

const pub = new URL('../public/', import.meta.url);
const read = path => fs.readFile(new URL(path, pub), 'utf8');
const meta = (html, attr, name) => new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`).exec(html)?.[1];
const graphs = html => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));

test('the Markdown subset renders links, lists, tables and the FAQ', () => {
  const out = render('Text with [a source](https://example.test/a_(b)) and **bold** <b>.\n\n## Key facts\n\n- One\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n1. First\n   - [ ] nested\n\n## Frequently asked questions\n\n### Is it safe?\n\nYes. [Read more](/blog/x/).\n');
  assert.match(out.html, /<a href="https:\/\/example\.test\/a_\(b\)" rel="noopener">a source<\/a>/);
  assert.match(out.html, /&lt;b&gt;/);
  assert.match(out.html, /<ul class="facts"><li>One<\/li><\/ul>/);
  assert.match(out.html, /<th scope="col">A<\/th>/);
  assert.match(out.html, /<ol><li>First<ul class="check"><li>nested<\/li><\/ul><\/li><\/ol>/);
  assert.deepEqual(out.faq, [{question: 'Is it safe?', answer: 'Yes. Read more.'}]);
  assert.deepEqual(out.headings.map(h => h.id), ['key-facts', 'frequently-asked-questions']);
});

test('every article is published with its own search and share metadata', async () => {
  const all = await loadArticles();
  assert.ok(all.length >= 10);
  const titles = new Set();
  const descriptions = new Set();
  const map = await read('sitemap.xml');
  assert.equal(map, sitemap(all));
  assert.equal(await read('blog/feed.xml'), feed(all));
  assert.equal(await read('blog/index.html'), indexPage(all));
  assert.equal(await read('robots.txt'), robots());
  assert.match(robots(), /\nSitemap: https:\/\/graceforseniors\.com\/sitemap\.xml\n$/);
  for (const a of all) {
    const html = await read(`blog/${a.slug}/index.html`);
    assert.equal(html, articlePage(a, all), `${a.slug} is stale: run npm run site:blog`);
    assert.ok(a.title.length <= 65, `${a.slug} title is ${a.title.length} characters`);
    assert.ok(a.description.length >= 110 && a.description.length <= 160, `${a.slug} description is ${a.description.length} characters`);
    assert.ok(a.words >= 1200, `${a.slug} has ${a.words} words`);
    assert.ok(a.faq.length >= 3, `${a.slug} needs a FAQ`);
    assert.ok(a.headings.some(h => h.id === 'sources'), `${a.slug} needs sources`);
    assert.ok((a.html.match(/href="https:\/\//g) ?? []).length >= 8, `${a.slug} cites too few sources`);
    assert.ok(/href="\/blog\/[a-z0-9-]+\/"/.test(a.html), `${a.slug} links to no other article`);
    titles.add(a.title);
    descriptions.add(a.description);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
    assert.equal(/<link rel="canonical" href="([^"]+)">/.exec(html)[1], a.url);
    assert.equal(meta(html, 'property', 'og:url'), a.url);
    assert.equal(meta(html, 'property', 'og:type'), 'article');
    assert.equal(meta(html, 'property', 'og:image'), a.image);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
    assert.equal(meta(html, 'name', 'description').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), a.description);
    const png = await fs.readFile(new URL(`blog/og/${a.slug}.png`, pub));
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
    const [graph] = graphs(html);
    const types = graph['@graph'].map(node => node['@type']);
    assert.deepEqual(types.slice(0, 4), ['Organization', 'WebSite', 'BlogPosting', 'BreadcrumbList']);
    const post = graph['@graph'][2];
    assert.equal(post.headline, a.title);
    assert.equal(post.datePublished, `${a.published}T12:00:00Z`);
    assert.ok(map.includes(`<loc>${a.url}</loc>`));
  }
  assert.equal(titles.size, all.length);
  assert.equal(descriptions.size, all.length);
});

test('the homepage keeps one JSON-LD block and announces the feed', async () => {
  const home = await read('index.html');
  const head = home.slice(0, home.indexOf('</head>'));
  assert.equal(graphs(head).length, 1);
  assert.match(head, /type="application\/rss\+xml"/);
});

test('the homepage, both signup pages and every blog page carry the Google tag once', async () => {
  const pages = ['index.html', 'blog/index.html', ...(await loadArticles()).map(article => `blog/${article.slug}/index.html`)];
  for (const page of pages) assert.equal((await read(page)).split(GOOGLE_TAG).length, 2, page);
  const worker = startWorker({});
  for (const path of ['/pilot', '/waitlist']) assert.equal((await (await worker.dispatchFetch(`https://site.example${path}`)).text()).split(GOOGLE_TAG).length, 2, path);
});

test('graceforseniors.com is the main address and every other domain redirects to it once', async () => {
  assert.equal(ORIGIN, 'https://graceforseniors.com');
  assert.equal(new URL(ORIGIN).hostname, CANONICAL_HOST);
  assert.deepEqual(wrangler.routes.map(route => route.pattern).filter(host => host !== CANONICAL_HOST).sort(), [...ALIAS_HOSTS].sort());
  const [all, ...skipped] = wrangler.assets.run_worker_first;
  assert.equal(all, '/*', 'The Worker must see every page to redirect it by host');
  for (const rule of skipped) assert.match(rule, /^!\/(fonts|images|audio|vendor|blog\/og)\/\*$|^!\/[a-z0-9-]+\.(ico|svg|png|css|js|webmanifest)$/, `${rule}: only fonts, images, sound, styles and scripts may skip the Worker`);
  const worker = startWorker({});
  const request = url => worker.dispatchFetch(url, {redirect:'manual'});
  for (const host of ALIAS_HOSTS) {
    for (const path of ['/', '/blog', '/blog/rides-for-seniors/?ref=x', '/pilot', '/waitlist?utm_source=ad', '/sitemap.xml', '/robots.txt', '/blog/feed.xml']) {
      const moved = await request(`https://${host}${path}`);
      assert.equal(moved.status, 301, host + path);
      assert.equal(moved.headers.get('location'), `${ORIGIN}${path}`, host + path);
      assert.equal(canonicalRedirect(new URL(moved.headers.get('location')), ALIAS_HOSTS), null, 'The target does not redirect again');
    }
  }
  const guide = await request('https://graceful.technology/blog/rides-for-seniors/');
  assert.equal(guide.status, 301);
  assert.equal(guide.headers.get('location'), 'https://graceforseniors.com/blog/rides-for-seniors/');
  for (const path of ['/pilot', '/waitlist']) {
    const page = await request(`https://graceforseniors.com${path}`);
    assert.equal(page.status, 200, path);
    assert.ok((await page.text()).includes(`<link rel="canonical" href="https://graceforseniors.com${path}">`), path);
  }
});

test('form posts, the Google return flow and site verification answer on every domain without a redirect', async () => {
  const worker = startWorker({});
  for (const host of [CANONICAL_HOST, ...ALIAS_HOSTS]) {
    const request = (path, init) => worker.dispatchFetch(`https://${host}${path}`, {redirect:'manual', ...init});
    for (const path of ['/.well-known/assetlinks.json', '/auth/google/return?error=x&state=s', '/auth/google/return.js', '/google39f109479446be9f.html']) assert.equal((await request(path)).status, 200, host + path);
    assert.equal((await request('/api/signup', {method:'POST', headers:{'Content-Type':'text/plain'}, body:'x'})).status, 415, host);
    assert.equal((await request('/admin')).status, 503, host);
  }
});
