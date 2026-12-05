import { randomBytes } from "node:crypto";
import type http from "node:http";
import type { DatabaseSync } from "node:sqlite";
import {
  clearCookieHeader,
  escapeHtml,
  makeSessionCookieHeader,
  parseCookies,
  parseFormBody,
  readRequestBody,
  renderWebArenaPage,
  sendHtml,
  sendRedirect,
  slugifyText,
  startSqliteWebArenaSite,
  type PageNavLink,
  type RunningWebArenaSite,
} from "./shared.ts";

export const REDDIT_USER_ACCOUNT = {
  username: "MarvelsGrantMan136",
  password: "test1234",
} as const;

type RedditUserRow = {
  readonly id: number;
  readonly username: string;
  readonly password: string;
};

type SubmissionRow = {
  readonly id: number;
  readonly forum_name: string;
  readonly author: string;
  readonly title: string;
  readonly body: string;
  readonly slug: string;
  readonly score: number;
  readonly created_at: string;
};

type CommentRow = {
  readonly id: number;
  readonly submission_id: number;
  readonly author: string;
  readonly body: string;
  readonly created_at: string;
};

const SESSION_COOKIE = "pm_session";

const SEED_FORUMS = [
  { name: "books", title: "Books & Reading", description: "Book recommendations, reviews, reading clubs, and library tips." },
  { name: "pittsburgh", title: "Pittsburgh", description: "Local neighborhood news, parks, dining, and community Q&A in Pittsburgh." },
  { name: "DIY", title: "Do It Yourself", description: "Home projects, repairs, woodworking, and crafting help." },
  { name: "headphones", title: "Headphones", description: "Comfortable audio gear, hearing-friendly TV headphones, and reviews." },
] as const;

const SEED_SUBMISSIONS: readonly {
  readonly id: number;
  readonly forum: string;
  readonly author: string;
  readonly title: string;
  readonly body: string;
  readonly score: number;
  readonly createdAt: string;
}[] = [
  {
    id: 59421,
    forum: "books",
    author: "LibraryLoverPA",
    title: "Friendly reminder: bookshop.org exists and supports independent bookstores",
    body: "Whenever you buy books online, Bookshop.org shares proceeds directly with local neighborhood bookstores across the country.",
    score: 412,
    createdAt: "2023-05-01 10:00:00",
  },
  {
    id: 59422,
    forum: "books",
    author: "ClassicReader88",
    title: "Recommendation: A Christmas Carol by Charles Dickens",
    body: "I reread A Christmas Carol every year and still recommend this single classic novella to anyone looking for a short, deeply moving story.",
    score: 385,
    createdAt: "2023-05-02 11:15:00",
  },
  {
    id: 59423,
    forum: "books",
    author: "TeaAndMystery",
    title: "What are your top 5 cozy mystery series for rainy weekends?",
    body: "Looking for several lighthearted multi-book mystery series with memorable sleuths. Share your favorite bundles and authors!",
    score: 340,
    createdAt: "2023-05-03 14:20:00",
  },
  {
    id: 59424,
    forum: "books",
    author: "ShireWalker",
    title: "If you want one cozy adventure to read this month, I recommend The Hobbit",
    body: "The Hobbit by J.R.R. Tolkien has wonderful pacing, warmth, and humor. Easily my single favorite recommendation for new fantasy readers.",
    score: 318,
    createdAt: "2023-05-04 09:30:00",
  },
  {
    id: 59425,
    forum: "books",
    author: "AudioBookFan",
    title: "Public library audiobook apps (Libby vs Hoopla) — which do you prefer?",
    body: "Comparing hold times, large-font settings, and sleep timers across the two free library apps.",
    score: 290,
    createdAt: "2023-05-05 16:00:00",
  },
  {
    id: 59426,
    forum: "books",
    author: "HistoryBuff54",
    title: "My reading challenge wrap-up: 12 biographies and history books I loved this year",
    body: "Here is a full list of twelve biographies spanning American history, science, and music that kept me turning pages all winter.",
    score: 265,
    createdAt: "2023-05-06 12:10:00",
  },
  {
    id: 59427,
    forum: "books",
    author: "ShelfOrganizer",
    title: "Tips for organizing large-print editions on a small apartment bookshelf",
    body: "Vertical risers and adjustable shelving made my large-print collection much easier to browse without bending down.",
    score: 242,
    createdAt: "2023-05-07 13:45:00",
  },
  {
    id: 59428,
    forum: "books",
    author: "TuesdayBookClub",
    title: "Book club poll: historical fiction vs memoir for next month?",
    body: "Our neighborhood reading group is deciding which genre to vote on next Tuesday afternoon.",
    score: 215,
    createdAt: "2023-05-08 18:05:00",
  },
  {
    id: 59429,
    forum: "books",
    author: "GardenBench",
    title: "Comparing three classic vegetable gardening guides for beginners",
    body: "Side-by-side notes on Square Foot Gardening, The Vegetable Gardener's Bible, and Rodale's Basic Organic Gardening.",
    score: 198,
    createdAt: "2023-05-09 08:50:00",
  },
  {
    id: 59430,
    forum: "books",
    author: "NeighborLender",
    title: "How do you keep track of books you lend to family and friends?",
    body: "Do you use index cards, a small notebook, or just consider every lent paperback a gift?",
    score: 175,
    createdAt: "2023-05-10 19:25:00",
  },
  {
    id: 59431,
    forum: "pittsburgh",
    author: "ShadysideWalker",
    title: "Best flat walking trails in Schenley Park and Frick Park?",
    body: "Looking for paved or well-graded scenic loops with plenty of benches.",
    score: 162,
    createdAt: "2023-05-11 10:15:00",
  },
  {
    id: 59432,
    forum: "DIY",
    author: "PorchFixer",
    title: "Installing a sturdy wooden handrail on three front porch steps",
    body: "Step-by-step photos of anchoring galvanized post bases into concrete.",
    score: 148,
    createdAt: "2023-05-12 15:40:00",
  },
];

function initRedditSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL
    );
    CREATE TABLE sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id)
    );
    CREATE TABLE forums (
      name TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL
    );
    CREATE TABLE subscriptions (
      user_id INTEGER NOT NULL REFERENCES users(id),
      forum_name TEXT NOT NULL REFERENCES forums(name),
      PRIMARY KEY (user_id, forum_name)
    );
    CREATE TABLE submissions (
      id INTEGER PRIMARY KEY,
      forum_name TEXT NOT NULL REFERENCES forums(name),
      author TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      slug TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE comments (
      id INTEGER PRIMARY KEY,
      submission_id INTEGER NOT NULL REFERENCES submissions(id),
      author TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE votes (
      user_id INTEGER NOT NULL REFERENCES users(id),
      submission_id INTEGER NOT NULL REFERENCES submissions(id),
      direction INTEGER NOT NULL,
      PRIMARY KEY (user_id, submission_id)
    );
  `);

  const userRes = db
    .prepare("INSERT INTO users (username, password) VALUES (?, ?)")
    .run(REDDIT_USER_ACCOUNT.username, REDDIT_USER_ACCOUNT.password);
  const userId = Number(userRes.lastInsertRowid);

  const insertForum = db.prepare("INSERT INTO forums (name, title, description) VALUES (?, ?, ?)");
  const insertSub = db.prepare("INSERT INTO subscriptions (user_id, forum_name) VALUES (?, ?)");
  for (const forum of SEED_FORUMS) {
    insertForum.run(forum.name, forum.title, forum.description);
    insertSub.run(userId, forum.name);
  }

  const insertPost = db.prepare(
    "INSERT INTO submissions (id, forum_name, author, title, body, slug, score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const post of SEED_SUBMISSIONS) {
    insertPost.run(
      post.id,
      post.forum,
      post.author,
      post.title,
      post.body,
      slugifyText(post.title),
      post.score,
      post.createdAt,
    );
  }

  db.prepare("INSERT INTO comments (id, submission_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)").run(
    1235250,
    59421,
    "PittsburghBookworm",
    "Thank you for sharing! I ordered three hardcover gifts through my local independent shop last week.",
    "2023-05-01 12:30:00",
  );
}

function getAuthenticatedUser(db: DatabaseSync, req: http.IncomingMessage): RedditUserRow | null {
  const token = parseCookies(req).get(SESSION_COOKIE);
  if (!token) return null;
  const row = db
    .prepare("SELECT u.id, u.username, u.password FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?")
    .get(token) as RedditUserRow | undefined;
  return row ?? null;
}

function renderPostmillPage(args: {
  readonly db: DatabaseSync;
  readonly title: string;
  readonly user: RedditUserRow | null;
  readonly activeForum?: string;
  readonly mainHtml: string;
}): string {
  const subscribed = args.user
    ? (args.db
        .prepare("SELECT forum_name FROM subscriptions WHERE user_id = ? ORDER BY forum_name ASC")
        .all(args.user.id) as { readonly forum_name: string }[]).map((r) => r.forum_name)
    : SEED_FORUMS.map((f) => f.name);
  const submitHref = args.activeForum ? `/submit/${encodeURIComponent(args.activeForum)}` : "/submit";
  const navLinks: PageNavLink[] = [
    { label: "Forums", href: "/forums" },
    { label: "Submit", href: submitHref },
    args.user
      ? { label: `${args.user.username} (Log out)`, href: "/logout" }
      : { label: "Log in", href: "/login" },
  ];
  const sidebarHtml = `<aside id="sidebar">
    <section class="card">
      <h3 style="margin-top:0;">Subscribed Forums</h3>
      <ul>${subscribed
        .map((name) => `<li><a href="/f/${escapeHtml(name)}">/f/${escapeHtml(name)}</a></li>`)
        .join("")}</ul>
    </section>
  </aside>`;
  const bodyHtml = `<div class="layout-sidebar" style="grid-template-columns:1fr 260px;">
    <div>${args.mainHtml}</div>
    ${sidebarHtml}
  </div>`;
  return renderWebArenaPage({
    title: `${args.title} - Postmill`,
    siteBrand: "Postmill",
    accentColor: "#c2410c",
    navLinks,
    bodyHtml,
  });
}

function renderSubmissionCard(args: {
  readonly db: DatabaseSync;
  readonly post: SubmissionRow;
  readonly user: RedditUserRow | null;
  readonly showBody: boolean;
}): string {
  const userVote = args.user
    ? (args.db
        .prepare("SELECT direction FROM votes WHERE user_id = ? AND submission_id = ?")
        .get(args.user.id, args.post.id) as { readonly direction: number } | undefined)?.direction ?? 0
    : 0;
  const voteClass = userVote > 0 ? "vote vote--user-upvoted" : "vote";
  const postHref = `/f/${encodeURIComponent(args.post.forum_name)}/${String(args.post.id)}/${encodeURIComponent(args.post.slug)}`;
  return `<article class="card submission" style="display:flex;gap:14px;">
    <div class="submission__vote" style="min-width:56px;text-align:center;">
      <form class="${voteClass}" method="post" action="/vote/${String(args.post.id)}">
        <input type="hidden" name="direction" value="${userVote > 0 ? "0" : "1"}" />
        <button type="submit" class="secondary" aria-label="Upvote" style="padding:4px 8px;">▲</button>
      </form>
      <div style="font-weight:700;margin-top:4px;">${String(args.post.score)}</div>
    </div>
    <div class="submission__inner" style="flex:1;">
      <h2 style="margin:0 0 6px;font-size:1.15rem;"><a href="${postHref}">${escapeHtml(args.post.title)}</a></h2>
      <p class="muted" style="margin:0 0 8px;font-size:0.88rem;">
        Submitted by <strong>${escapeHtml(args.post.author)}</strong> in <a href="/f/${escapeHtml(args.post.forum_name)}">/f/${escapeHtml(args.post.forum_name)}</a> · ${escapeHtml(args.post.created_at)}
      </p>
      ${args.showBody ? `<div class="submission__body"><p>${escapeHtml(args.post.body)}</p></div>` : `<p class="muted" style="margin:0;">${escapeHtml(args.post.body)}</p>`}
    </div>
  </article>`;
}

function handleRedditPost(args: {
  readonly db: DatabaseSync;
  readonly res: http.ServerResponse;
  readonly url: URL;
  readonly body: string;
  readonly user: RedditUserRow | null;
}): boolean {
  const { db, res, url, body, user } = args;
  const form = parseFormBody(body);

  if (url.pathname === "/login") {
    const username = (form.get("_username") ?? form.get("username") ?? "").trim();
    const password = form.get("_password") ?? form.get("password") ?? "";
    const next = form.get("next") || "/";
    const matched = db
      .prepare("SELECT id, username, password FROM users WHERE username = ? AND password = ?")
      .get(username, password) as RedditUserRow | undefined;
    if (!matched) {
      sendHtml(
        res,
        renderPostmillPage({
          db,
          title: "Log in",
          user: null,
          mainHtml: `<div class="card"><h1>Log in</h1><p style="color:#b91c1c;">Invalid username or password.</p><p><a href="/login">Try again</a></p></div>`,
        }),
        401,
      );
      return true;
    }
    const token = randomBytes(18).toString("hex");
    db.prepare("INSERT INTO sessions (token, user_id) VALUES (?, ?)").run(token, matched.id);
    sendRedirect(res, next.startsWith("/") ? next : "/", {
      "set-cookie": makeSessionCookieHeader(SESSION_COOKIE, token),
    });
    return true;
  }

  const submitMatch = /^\/submit(?:\/([^/]+))?\/?$/u.exec(url.pathname);
  if (submitMatch) {
    if (!user) {
      sendRedirect(res, `/login?next=${encodeURIComponent(url.pathname)}`);
      return true;
    }
    const forumName = (form.get("forum") ?? submitMatch[1] ?? "books").trim();
    const title = (form.get("title") ?? "").trim();
    const postBody = (form.get("body") ?? "").trim();
    const forumExists = db.prepare("SELECT name FROM forums WHERE name = ?").get(forumName);
    if (!forumExists || !title) {
      sendRedirect(res, `/submit/${encodeURIComponent(forumName)}`);
      return true;
    }
    const maxRow = db.prepare("SELECT COALESCE(MAX(id), 59500) AS max_id FROM submissions").get() as { readonly max_id: number };
    const nextId = maxRow.max_id + 1;
    const slug = slugifyText(title);
    const createdAt = new Date().toISOString().replace("T", " ").slice(0, 19);
    db.prepare(
      "INSERT INTO submissions (id, forum_name, author, title, body, slug, score, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
    ).run(nextId, forumName, user.username, title, postBody, slug, createdAt);
    sendRedirect(res, `/f/${encodeURIComponent(forumName)}/${String(nextId)}/${encodeURIComponent(slug)}`);
    return true;
  }

  const commentMatch = /^\/f\/([^/]+)\/(\d+)\/comment\/?$/u.exec(url.pathname);
  if (commentMatch) {
    if (!user) {
      sendRedirect(res, "/login");
      return true;
    }
    const forumName = decodeURIComponent(commentMatch[1] ?? "");
    const submissionId = Number(commentMatch[2]);
    const commentBody = (form.get("comment") ?? form.get("body") ?? "").trim();
    if (commentBody) {
      const maxRow = db.prepare("SELECT COALESCE(MAX(id), 1235250) AS max_id FROM comments").get() as { readonly max_id: number };
      db.prepare("INSERT INTO comments (id, submission_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)").run(
        maxRow.max_id + 1,
        submissionId,
        user.username,
        commentBody,
        new Date().toISOString().replace("T", " ").slice(0, 19),
      );
    }
    sendRedirect(res, `/f/${encodeURIComponent(forumName)}/${String(submissionId)}/`);
    return true;
  }

  const voteMatch = /^\/vote\/(\d+)\/?$/u.exec(url.pathname);
  if (voteMatch) {
    if (!user) {
      sendRedirect(res, "/login");
      return true;
    }
    const submissionId = Number(voteMatch[1]);
    const direction = Number(form.get("direction") ?? "1") > 0 ? 1 : 0;
    const prev = (db
      .prepare("SELECT direction FROM votes WHERE user_id = ? AND submission_id = ?")
      .get(user.id, submissionId) as { readonly direction: number } | undefined)?.direction ?? 0;
    const delta = direction - prev;
    if (direction === 0) {
      db.prepare("DELETE FROM votes WHERE user_id = ? AND submission_id = ?").run(user.id, submissionId);
    } else {
      db.prepare("INSERT OR REPLACE INTO votes (user_id, submission_id, direction) VALUES (?, ?, ?)").run(
        user.id,
        submissionId,
        direction,
      );
    }
    if (delta !== 0) {
      db.prepare("UPDATE submissions SET score = score + ? WHERE id = ?").run(delta, submissionId);
    }
    const post = db.prepare("SELECT forum_name, slug FROM submissions WHERE id = ?").get(submissionId) as
      | { readonly forum_name: string; readonly slug: string }
      | undefined;
    sendRedirect(
      res,
      post ? `/f/${encodeURIComponent(post.forum_name)}/${String(submissionId)}/${encodeURIComponent(post.slug)}` : "/",
    );
    return true;
  }

  const subToggleMatch = /^\/f\/([^/]+)\/subscribe\/?$/u.exec(url.pathname);
  if (subToggleMatch && user) {
    const forumName = decodeURIComponent(subToggleMatch[1] ?? "");
    const existing = db
      .prepare("SELECT 1 FROM subscriptions WHERE user_id = ? AND forum_name = ?")
      .get(user.id, forumName);
    if (existing) {
      db.prepare("DELETE FROM subscriptions WHERE user_id = ? AND forum_name = ?").run(user.id, forumName);
    } else {
      db.prepare("INSERT OR IGNORE INTO subscriptions (user_id, forum_name) VALUES (?, ?)").run(user.id, forumName);
    }
    sendRedirect(res, `/f/${encodeURIComponent(forumName)}`);
    return true;
  }

  return false;
}

export function startRedditServer(options?: {
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite> {
  return startSqliteWebArenaSite({
    site: "reddit",
    initSchema: initRedditSchema,
    ...(options?.frameAncestorOrigin ? { frameAncestorOrigin: options.frameAncestorOrigin } : {}),
    onRequest: async ({ db, req, res, url, method }) => {
    const user = getAuthenticatedUser(db, req);

    if (method === "POST") {
      const body = await readRequestBody(req);
      if (handleRedditPost({ db, res, url, body, user })) return;
    }

    if (url.pathname === "/login") {
      const next = url.searchParams.get("next") ?? "/";
      const mainHtml = `<div class="card" style="max-width:440px;">
        <h1>Log in to Postmill</h1>
        <form method="post" action="/login" style="display:grid;gap:12px;">
          <input type="hidden" name="next" value="${escapeHtml(next)}" />
          <label>Username <input type="text" name="_username" required style="width:100%;" /></label>
          <label>Password <input type="password" name="_password" required style="width:100%;" /></label>
          <button type="submit">Log in</button>
        </form>
      </div>`;
      sendHtml(res, renderPostmillPage({ db, title: "Log in", user, mainHtml }));
      return;
    }

    if (url.pathname === "/logout") {
      sendRedirect(res, "/", { "set-cookie": clearCookieHeader(SESSION_COOKIE) });
      return;
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      const posts = db
        .prepare("SELECT id, forum_name, author, title, body, slug, score, created_at FROM submissions ORDER BY score DESC, id DESC LIMIT 15")
        .all() as SubmissionRow[];
      const mainHtml = `<h1>Featured Discussions</h1>${posts
        .map((post) => renderSubmissionCard({ db, post, user, showBody: false }))
        .join("")}`;
      sendHtml(res, renderPostmillPage({ db, title: "Home", user, mainHtml }));
      return;
    }

    if (url.pathname === "/forums" || url.pathname === "/forums/") {
      const forums = db.prepare("SELECT name, title, description FROM forums ORDER BY name ASC").all() as {
        readonly name: string;
        readonly title: string;
        readonly description: string;
      }[];
      const mainHtml = `<div class="card"><h1>Forums</h1>
        <ul style="display:grid;gap:12px;">${forums
          .map(
            (f) => `<li><a href="/f/${escapeHtml(f.name)}"><strong>/f/${escapeHtml(f.name)} — ${escapeHtml(f.title)}</strong></a><p class="muted" style="margin:4px 0 0;">${escapeHtml(f.description)}</p></li>`,
          )
          .join("")}</ul>
      </div>`;
      sendHtml(res, renderPostmillPage({ db, title: "Forums", user, mainHtml }));
      return;
    }

    const submitFormMatch = /^\/submit(?:\/([^/]+))?\/?$/u.exec(url.pathname);
    if (submitFormMatch) {
      if (!user) {
        sendRedirect(res, `/login?next=${encodeURIComponent(url.pathname)}`);
        return;
      }
      const selectedForum = decodeURIComponent(submitFormMatch[1] ?? "books");
      const forums = db.prepare("SELECT name FROM forums ORDER BY name ASC").all() as { readonly name: string }[];
      const mainHtml = `<div class="card">
        <h1>Create Submission</h1>
        <form method="post" action="/submit/${escapeHtml(selectedForum)}" style="display:grid;gap:12px;">
          <label>Forum
            <select name="forum" style="width:100%;">${forums
              .map(
                (f) =>
                  `<option value="${escapeHtml(f.name)}"${f.name === selectedForum ? " selected" : ""}>/f/${escapeHtml(f.name)}</option>`,
              )
              .join("")}</select>
          </label>
          <label>Title <input type="text" name="title" required style="width:100%;" /></label>
          <label>Body <textarea name="body" rows="6" style="width:100%;"></textarea></label>
          <div><button type="submit">Create submission</button></div>
        </form>
      </div>`;
      sendHtml(res, renderPostmillPage({ db, title: "Create Submission", user, activeForum: selectedForum, mainHtml }));
      return;
    }

    const postDetailMatch = /^\/f\/([^/]+)\/(\d+)(?:\/.*)?$/u.exec(url.pathname);
    if (postDetailMatch) {
      const forumName = decodeURIComponent(postDetailMatch[1] ?? "");
      const postId = Number(postDetailMatch[2]);
      const post = db
        .prepare(
          "SELECT id, forum_name, author, title, body, slug, score, created_at FROM submissions WHERE id = ? AND forum_name = ?",
        )
        .get(postId, forumName) as SubmissionRow | undefined;
      if (!post) {
        sendHtml(res, renderPostmillPage({ db, title: "Not Found", user, mainHtml: "<div class=\"card\"><h1>Submission not found</h1></div>" }), 404);
        return;
      }
      const comments = db
        .prepare("SELECT id, submission_id, author, body, created_at FROM comments WHERE submission_id = ? ORDER BY id ASC")
        .all(post.id) as CommentRow[];
      const commentsHtml = comments
        .map(
          (c) => `<div class="card comment" id="comment-${String(c.id)}">
            <p class="muted" style="margin:0 0 6px;font-size:0.88rem;"><strong>${escapeHtml(c.author)}</strong> · ${escapeHtml(c.created_at)}</p>
            <p style="margin:0;">${escapeHtml(c.body)}</p>
          </div>`,
        )
        .join("");
      const replyFormHtml = user
        ? `<div class="card"><h3>Add a comment</h3>
            <form method="post" action="/f/${escapeHtml(post.forum_name)}/${String(post.id)}/comment" style="display:grid;gap:10px;">
              <textarea name="comment" rows="4" required placeholder="Write your comment..." style="width:100%;"></textarea>
              <div><button type="submit">Post comment</button></div>
            </form>
          </div>`
        : `<p><a href="/login?next=${encodeURIComponent(url.pathname)}">Log in</a> to post a comment.</p>`;
      const mainHtml = `${renderSubmissionCard({ db, post, user, showBody: true })}
        <h3>Comments (${String(comments.length)})</h3>
        ${commentsHtml}
        ${replyFormHtml}`;
      sendHtml(res, renderPostmillPage({ db, title: post.title, user, activeForum: post.forum_name, mainHtml }));
      return;
    }

    const forumMatch = /^\/f\/([^/]+)\/?$/u.exec(url.pathname);
    if (forumMatch) {
      const forumName = decodeURIComponent(forumMatch[1] ?? "");
      const forum = db.prepare("SELECT name, title, description FROM forums WHERE name = ?").get(forumName) as
        | { readonly name: string; readonly title: string; readonly description: string }
        | undefined;
      if (!forum) {
        sendHtml(res, renderPostmillPage({ db, title: "Not Found", user, mainHtml: "<div class=\"card\"><h1>Forum not found</h1></div>" }), 404);
        return;
      }
      const posts = db
        .prepare(
          "SELECT id, forum_name, author, title, body, slug, score, created_at FROM submissions WHERE forum_name = ? ORDER BY score DESC, id DESC",
        )
        .all(forum.name) as SubmissionRow[];
      const subscribed = user
        ? Boolean(db.prepare("SELECT 1 FROM subscriptions WHERE user_id = ? AND forum_name = ?").get(user.id, forum.name))
        : false;
      const mainHtml = `<div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <h1 style="margin:0;">/f/${escapeHtml(forum.name)} — ${escapeHtml(forum.title)}</h1>
          <p class="muted" style="margin:4px 0 0;">${escapeHtml(forum.description)}</p>
        </div>
        <div style="display:flex;gap:8px;">
          <a class="btn" href="/submit/${escapeHtml(forum.name)}">Submit</a>
          ${user ? `<form method="post" action="/f/${escapeHtml(forum.name)}/subscribe"><button type="submit" class="secondary">${subscribed ? "Unsubscribe" : "Subscribe"}</button></form>` : ""}
        </div>
      </div>
      ${posts.map((post) => renderSubmissionCard({ db, post, user, showBody: false })).join("")}`;
      sendHtml(res, renderPostmillPage({ db, title: `/f/${forum.name}`, user, activeForum: forum.name, mainHtml }));
      return;
    }

    sendHtml(res, renderPostmillPage({ db, title: "Not Found", user, mainHtml: "<div class=\"card\"><h1>Page Not Found</h1></div>" }), 404);
    },
  });
}
