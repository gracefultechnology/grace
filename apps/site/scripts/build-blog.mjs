import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { GOOGLE_TAG } from "../src/lib.js";

export { GOOGLE_TAG };

export const ORIGIN = "https://graceful.technology";
const SITE_NAME = "Grace";
const BLOG_TITLE = "The Grace Blog: guides for families helping an aging parent";
const BLOG_DESCRIPTION =
  "Sourced guides and statistics on caring for an aging parent: scams, money and bills, medications, rides, staying at home, loneliness and technology.";
const AUTHOR = "Grace editorial team";

const site = fileURLToPath(new URL("..", import.meta.url));
const src = join(site, "blog");
const pub = join(site, "public");

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const plain = (s) =>
  s
    .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
const longDate = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

export function inline(text) {
  const token = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(token)) {
    out += esc(text.slice(last, m.index));
    if (m[1] !== undefined) {
      const external = /^https?:\/\//.test(m[2]) && new URL(m[2]).origin !== ORIGIN;
      out += `<a href="${esc(m[2])}"${external ? ' rel="noopener"' : ""}>${inline(m[1])}</a>`;
    } else if (m[3] !== undefined) out += `<strong>${inline(m[3])}</strong>`;
    else out += `<code>${esc(m[4])}</code>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

const LIST_ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

function list(lines, start, indent) {
  const ordered = /\d/.test(LIST_ITEM.exec(lines[start])[2]);
  const items = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m) {
      if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
        items[items.length - 1].text += ` ${lines[i].trim()}`;
        i++;
        continue;
      }
      break;
    }
    if (m[1].length < indent) break;
    if (m[1].length > indent) {
      const nested = list(lines, i, m[1].length);
      items[items.length - 1].nested = nested.html;
      i = nested.next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    items.push({ text: m[3], nested: "" });
    i++;
  }
  const check = items.length > 0 && items.every((it) => /^\[[ x]\]\s/.test(it.text));
  const tag = ordered ? "ol" : "ul";
  const body = items
    .map((it) => `<li>${inline(check ? it.text.replace(/^\[[ x]\]\s/, "") : it.text)}${it.nested}</li>`)
    .join("");
  return { html: `<${tag}${check ? ' class="check"' : ""}>${body}</${tag}>`, next: i };
}

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));

export function render(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html = [];
  const headings = [];
  const faq = [];
  const ids = new Set();
  let section = "";
  let question = null;
  let i = 0;
  const push = (block, text) => {
    html.push(block);
    if (question && text) question.answer.push(text);
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const text = plain(h[2].trim());
      let id = slugify(text) || "section";
      while (ids.has(id)) id += "-2";
      ids.add(id);
      if (level === 2) {
        section = text.toLowerCase();
        question = null;
        headings.push({ id, text });
      } else if (section === "frequently asked questions") {
        question = { question: text, answer: [] };
        faq.push(question);
      }
      html.push(`<h${level} id="${id}">${inline(h[2].trim())}</h${level}>`);
      i++;
      continue;
    }
    if (line.trim().startsWith("|") && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      html.push(
        `<div class="table"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const built = list(lines, i, LIST_ITEM.exec(line)[1].length);
      const styled = section === "sources" ? built.html.replace(/^<ol>/, '<ol class="sources">') : section === "key facts" ? built.html.replace(/^<ul>/, '<ul class="facts">') : built.html;
      push(styled, plain(lines.slice(i, built.next).map((l) => l.replace(LIST_ITEM, "$3").replace(/^\[[ x]\]\s/, "").trim()).join(" ")));
      i = built.next;
      continue;
    }
    if (line.startsWith(">")) {
      const quote = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      push(`<blockquote><p>${inline(quote.join(" "))}</p></blockquote>`, plain(quote.join(" ")));
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3})\s/.test(lines[i]) && !LIST_ITEM.test(lines[i]) && !lines[i].trim().startsWith("|") && !lines[i].startsWith(">"))
      para.push(lines[i++].trim());
    push(`<p>${inline(para.join(" "))}</p>`, plain(para.join(" ")));
  }
  return {
    html: html.join("\n"),
    headings,
    faq: faq.map((f) => ({ question: f.question, answer: f.answer.join(" ") })).filter((f) => f.answer),
  };
}

export function parseArticle(file, text) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n/g, "\n"));
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([a-z]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].trim().replace(/^"(.*)"$/, "$1");
  }
  for (const key of ["title", "description", "slug", "keywords", "published", "summary"])
    if (!meta[key]) throw new Error(`${file}: front matter needs ${key}`);
  if (!/^[a-z0-9-]+$/.test(meta.slug)) throw new Error(`${file}: bad slug`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.published)) throw new Error(`${file}: published must be YYYY-MM-DD`);
  const body = render(m[2]);
  const words = plain(m[2]).split(/\s+/).filter(Boolean).length;
  return {
    ...meta,
    updated: meta.updated || meta.published,
    url: `${ORIGIN}/blog/${meta.slug}/`,
    image: `${ORIGIN}/blog/og/${meta.slug}.png`,
    words,
    minutes: Math.max(1, Math.round(words / 230)),
    ...body,
  };
}

const ORG = {
  "@type": "Organization",
  "@id": `${ORIGIN}/#org`,
  name: SITE_NAME,
  legalName: "Graceful Technology",
  url: `${ORIGIN}/`,
  logo: { "@type": "ImageObject", url: `${ORIGIN}/icon-512.png`, width: 512, height: 512 },
};
const WEBSITE = { "@type": "WebSite", "@id": `${ORIGIN}/#site`, name: SITE_NAME, url: `${ORIGIN}/`, publisher: { "@id": `${ORIGIN}/#org` }, inLanguage: "en" };

const css = (await readFile(join(site, "blog.css"), "utf8")).replace(/\n/g, "");

function head({ title, description, url, image, imageAlt, type, extra = "", graph }) {
  return `<!doctype html>
<html lang="en">
<head>
${GOOGLE_TAG}
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="The Grace Blog" href="${ORIGIN}/blog/feed.xml">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="en_US">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${esc(imageAlt)}">
${extra}<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
${jsonLd({ "@context": "https://schema.org", "@graph": graph })}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="bar">
<a href="/" aria-label="Grace home"><img src="/logo.svg" alt="Grace" width="77" height="40"></a>
<a class="btn" href="/pilot">Join the pilot</a>
</div></header>
`;
}

const CTA = `<aside class="cta" aria-label="About Grace">
<h2>A tablet that helps your parent get things done online</h2>
<p>Grace is a tablet with a built-in helper. It walks your parent through a web page one step at a time, whether that is paying a bill, refilling a prescription or booking an appointment, and a companion app shows you it got done. Grace is in a small pilot.</p>
<a class="btn primary" href="/pilot">Join the pilot</a>
</aside>`;

const WAITLIST = `<aside class="cta" aria-label="Join the Grace waitlist">
<h2>Join the Grace waitlist</h2>
<p>Grace is a tablet with a built-in helper. It guides your parent through bills, email and websites one step at a time, and they press every button. Be first to hear about our pilot program and the launch.</p>
<form id="signup" data-source="waitlist" novalidate>
<label for="signup-email">Your email</label>
<input id="signup-email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required>
<fieldset>
<legend>Are you a senior, a caregiver, or something else?</legend>
<label><input type="radio" name="role" value="senior">Senior</label>
<label><input type="radio" name="role" value="caregiver">Caregiver</label>
<label><input type="radio" name="role" value="other">Other</label>
</fieldset>
<div class="trap" aria-hidden="true"><label for="signup-website">Leave this field empty</label><input id="signup-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<p id="signup-error" class="error" role="alert" hidden></p>
<noscript><p class="error">This form needs JavaScript turned on. You can also <a href="/waitlist">join on the waitlist page</a>.</p></noscript>
<button class="btn primary" type="submit">Join the waitlist</button>
</form>
<div id="signup-done" role="status" tabindex="-1" hidden>
<p><strong>You're on the list.</strong> We'll write to <strong id="signup-done-email"></strong> with next steps.</p>
</div>
<script src="/signup.js" defer></script>
</aside>`;

const FOOT = `<footer class="foot"><div class="bar">
<span class="co">Graceful Technology</span>
<nav aria-label="Footer"><a href="/">Home</a><a href="/blog/">Blog</a><a href="/blog/feed.xml">RSS</a><a href="https://legal.graceforseniors.com/terms">Terms of Service</a><a href="https://legal.graceforseniors.com/privacy">Privacy Policy</a></nav>
</div></footer>
</body>
</html>
`;

const crumbs = (items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});

const card = (a) =>
  `<li><a href="/blog/${a.slug}/"><h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p><span class="meta">${longDate(a.updated)} · ${a.minutes} min read</span></a></li>`;

export function articlePage(a, all) {
  const at = all.findIndex((o) => o.slug === a.slug);
  const picks = [1, 2, 3].map((n) => all[(at + n) % all.length]).filter((o) => o.slug !== a.slug);
  const toc = a.headings.filter((h) => h.text.toLowerCase() !== "key facts");
  const tocAt = toc.length ? a.html.indexOf(`<h2 id="${toc[0].id}">`) : 0;
  const graph = [
    ORG,
    WEBSITE,
    {
      "@type": "BlogPosting",
      "@id": `${a.url}#article`,
      headline: a.title,
      description: a.description,
      image: { "@type": "ImageObject", url: a.image, width: 1200, height: 630 },
      datePublished: `${a.published}T12:00:00Z`,
      dateModified: `${a.updated}T12:00:00Z`,
      author: { "@type": "Organization", "@id": `${ORIGIN}/#org`, name: AUTHOR, url: `${ORIGIN}/blog/` },
      publisher: { "@id": `${ORIGIN}/#org` },
      mainEntityOfPage: { "@type": "WebPage", "@id": a.url },
      isPartOf: { "@type": "Blog", "@id": `${ORIGIN}/blog/#blog` },
      keywords: a.keywords,
      wordCount: a.words,
      inLanguage: "en-US",
    },
    crumbs([
      ["Home", `${ORIGIN}/`],
      ["Blog", `${ORIGIN}/blog/`],
      [a.title, a.url],
    ]),
  ];
  if (a.faq.length)
    graph.push({
      "@type": "FAQPage",
      "@id": `${a.url}#faq`,
      mainEntity: a.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    });
  const extra = `<meta property="article:published_time" content="${a.published}T12:00:00Z">
<meta property="article:modified_time" content="${a.updated}T12:00:00Z">
<meta property="article:section" content="Senior care">
<meta name="author" content="${AUTHOR}">
`;
  return `${head({ title: a.title.length > 57 ? a.title : `${a.title} | Grace`, description: a.description, url: a.url, image: a.image, imageAlt: a.title, type: "article", extra, graph })}<main id="main" class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">/</span> <a href="/blog/">Blog</a></nav>
<article>
<h1>${esc(a.title)}</h1>
${a.html.slice(0, tocAt)}<nav class="toc" aria-label="On this page"><h2>On this page</h2><ol>${toc.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join("")}</ol></nav>
${a.html.slice(tocAt)}
</article>
${a.form === "waitlist" ? WAITLIST : CTA}
<section class="more" aria-label="More guides"><h2>More guides</h2><ul class="cards">${picks.map(card).join("")}</ul></section>
</main>
${FOOT}`;
}

export function indexPage(all) {
  const url = `${ORIGIN}/blog/`;
  const graph = [
    ORG,
    WEBSITE,
    {
      "@type": "Blog",
      "@id": `${url}#blog`,
      name: "The Grace Blog",
      description: BLOG_DESCRIPTION,
      url,
      publisher: { "@id": `${ORIGIN}/#org` },
      inLanguage: "en-US",
      blogPost: all.map((a) => ({ "@type": "BlogPosting", headline: a.title, url: a.url, datePublished: `${a.published}T12:00:00Z`, dateModified: `${a.updated}T12:00:00Z` })),
    },
    crumbs([
      ["Home", `${ORIGIN}/`],
      ["Blog", url],
    ]),
  ];
  return `${head({ title: BLOG_TITLE, description: BLOG_DESCRIPTION, url, image: `${ORIGIN}/blog/og/blog.png`, imageAlt: "The Grace Blog: guides for families helping an aging parent", type: "website", graph })}<main id="main" class="wrap wide">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a></nav>
<h1>Guides for families helping an aging parent</h1>
<p class="lede">Practical, sourced answers to the questions that come up when a parent needs more help: money and bills, scams, medications, getting around, staying at home, staying in touch and technology.</p>
<ul class="cards">${all.map(card).join("")}</ul>
${CTA}
</main>
${FOOT}`;
}

const xml = (s) => esc(s).replace(/'/g, "&apos;");

export function sitemap(all) {
  const newest = all.map((a) => a.updated).sort().at(-1);
  const entry = (loc, lastmod) => `  <url>\n    <loc>${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}\n  </url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    entry(`${ORIGIN}/`),
    entry(`${ORIGIN}/pilot`),
    entry(`${ORIGIN}/waitlist`),
    entry(`${ORIGIN}/blog/`, newest),
    ...all.map((a) => entry(a.url, a.updated)),
  ].join("\n")}\n</urlset>\n`;
}

export function feed(all) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>The Grace Blog</title>
<link>${ORIGIN}/blog/</link>
<atom:link href="${ORIGIN}/blog/feed.xml" rel="self" type="application/rss+xml"/>
<description>${xml(BLOG_DESCRIPTION)}</description>
<language>en-us</language>
${all
  .map(
    (a) => `<item>
<title>${xml(a.title)}</title>
<link>${a.url}</link>
<guid isPermaLink="true">${a.url}</guid>
<pubDate>${new Date(`${a.published}T12:00:00Z`).toUTCString()}</pubDate>
<description>${xml(a.description)}</description>
</item>`,
  )
  .join("\n")}
</channel>
</rss>
`;
}

const ogCard = (label, title) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;700;800&display=block" rel="stylesheet">
<style>*{box-sizing:border-box}html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{font-family:Figtree,sans-serif;color:#141414;background:#FAF8F3;position:relative;-webkit-font-smoothing:antialiased}
.glow{position:absolute;inset:0;background:radial-gradient(620px 460px at 92% 22%,rgba(157,139,240,.34),transparent 70%),radial-gradient(560px 400px at 78% 112%,rgba(175,198,221,.5),transparent 70%),radial-gradient(460px 320px at 0 0,rgba(233,244,124,.3),transparent 70%)}
.in{position:absolute;inset:0;padding:64px 72px;display:flex;flex-direction:column}
img{height:66px;width:auto;display:block;align-self:flex-start}
.label{margin-top:44px;font-size:24px;font-weight:700;color:#5B48B8;letter-spacing:.02em}
h1{margin:16px 0 0;font-size:${title.length > 58 ? 58 : 66}px;line-height:1.08;font-weight:800;letter-spacing:-.025em;max-width:1010px;text-wrap:balance}
.foot{margin-top:auto;display:flex;align-items:center;gap:18px;font-size:24px;font-weight:600;color:#4A3428}
.dot{width:8px;height:8px;border-radius:50%;background:#9D8BF0}</style></head><body><div class="glow"></div><div class="in">
<img src="${pathToFileURL(join(pub, "logo.svg")).href}" alt="">
<div class="label">${esc(label)}</div><h1>${esc(title)}</h1>
<div class="foot"><span>graceful.technology/blog</span><span class="dot"></span><span>Sourced guides for families</span></div>
</div></body></html>`;

async function renderCards(all) {
  const chrome = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(
    (p) => p && existsSync(p),
  );
  if (!chrome) throw new Error("Set CHROME_PATH to a Chrome or Chromium binary to render share cards.");
  const work = await mkdtemp(join(tmpdir(), "grace-blog-og-"));
  await mkdir(join(pub, "blog/og"), { recursive: true });
  const jobs = [["blog", "The Grace Blog", "Guides for families helping an aging parent"], ...all.map((a) => [a.slug, "The Grace Blog", a.title])];
  for (const [name, label, title] of jobs) {
    const page = join(work, `${name}.html`);
    await writeFile(page, ogCard(label, title));
    execFileSync(
      chrome,
      ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630", "--virtual-time-budget=8000", `--screenshot=${join(pub, "blog/og", `${name}.png`)}`, pathToFileURL(page).href],
      { stdio: "ignore" },
    );
  }
  await rm(work, { recursive: true, force: true });
}

export async function loadArticles() {
  const files = (await readdir(src)).filter((f) => f.endsWith(".md")).sort();
  const all = [];
  for (const f of files) all.push(parseArticle(f, await readFile(join(src, f), "utf8")));
  const slugs = new Set(all.map((a) => a.slug));
  for (const a of all)
    for (const m of a.html.matchAll(/href="\/blog\/([a-z0-9-]+)\/"/g))
      if (!slugs.has(m[1])) throw new Error(`${a.slug}: links to missing article /blog/${m[1]}/`);
  return all.sort((a, b) => b.updated.localeCompare(a.updated) || a.title.localeCompare(b.title));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = await loadArticles();
  for (const a of all) {
    await mkdir(join(pub, "blog", a.slug), { recursive: true });
    await writeFile(join(pub, "blog", a.slug, "index.html"), articlePage(a, all));
  }
  await writeFile(join(pub, "blog/index.html"), indexPage(all));
  await writeFile(join(pub, "blog/feed.xml"), feed(all));
  await writeFile(join(pub, "sitemap.xml"), sitemap(all));
  if (process.argv.includes("--og")) await renderCards(all);
  process.stdout.write(`Built ${all.length} articles, the blog index, feed.xml and sitemap.xml${process.argv.includes("--og") ? ", and share cards" : ""}\n`);
}
