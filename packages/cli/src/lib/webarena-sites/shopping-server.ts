import { randomBytes } from "node:crypto";
import type http from "node:http";
import type { DatabaseSync } from "node:sqlite";
import { asString, isRecord } from "../guards.ts";
import {
  clearCookieHeader,
  escapeHtml,
  makeSessionCookieHeader,
  parseCookies,
  parseFormBody,
  parseJsonBody,
  readRequestBody,
  renderWebArenaPage,
  sendHtml,
  sendJson,
  sendRedirect,
  startSqliteWebArenaSite,
  type PageNavLink,
  type RunningWebArenaSite,
} from "./shared.ts";
import {
  SHOPPING_ADMIN_ACCOUNT,
  SHOPPING_CATEGORIES,
  SHOPPING_CUSTOMER_ACCOUNT,
  SHOPPING_PRODUCTS,
  SHOPPING_SEED_ORDERS,
} from "./shopping-data.ts";

type ProductRow = {
  readonly id: number;
  readonly sku: string;
  readonly slug: string;
  readonly name: string;
  readonly category_path: string;
  readonly price_cents: number;
  readonly rating: number;
  readonly description: string;
  readonly tags: string;
};

type OrderRow = {
  readonly id: number;
  readonly increment_id: string;
  readonly customer_id: number;
  readonly created_at: string;
  readonly status: string;
  readonly shipping_method: string;
  readonly shipping_cents: number;
  readonly grand_total_cents: number;
};

type OrderItemRow = {
  readonly sku: string;
  readonly name: string;
  readonly qty: number;
  readonly unit_price_cents: number;
};

type CustomerRow = {
  readonly id: number;
  readonly email: string;
  readonly password: string;
  readonly name: string;
  readonly address: string;
};

const SESSION_COOKIE = "oss_session";
const CONTACT_TEXTAREA_TITLE = "What\u2019s on your mind?";

function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function initShoppingSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE categories (
      path TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      parent_path TEXT
    );
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT UNIQUE NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category_path TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      rating REAL NOT NULL,
      description TEXT NOT NULL,
      tags TEXT NOT NULL
    );
    CREATE TABLE customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL
    );
    CREATE TABLE sessions (
      token TEXT PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id)
    );
    CREATE TABLE wishlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      created_at TEXT NOT NULL,
      UNIQUE(customer_id, product_id)
    );
    CREATE TABLE cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      qty INTEGER NOT NULL,
      UNIQUE(customer_id, product_id)
    );
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      increment_id TEXT UNIQUE NOT NULL,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      created_at TEXT NOT NULL,
      status TEXT NOT NULL,
      shipping_method TEXT NOT NULL,
      shipping_cents INTEGER NOT NULL,
      grand_total_cents INTEGER NOT NULL
    );
    CREATE TABLE order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      qty INTEGER NOT NULL,
      unit_price_cents INTEGER NOT NULL
    );
    CREATE TABLE contact_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL,
      nickname TEXT NOT NULL,
      title TEXT NOT NULL,
      detail TEXT NOT NULL,
      rating_percent INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const insertCat = db.prepare("INSERT INTO categories (path, title, parent_path) VALUES (?, ?, ?)");
  for (const cat of SHOPPING_CATEGORIES) {
    insertCat.run(cat.path, cat.title, cat.parentPath);
  }

  const insertProd = db.prepare(
    "INSERT INTO products (sku, slug, name, category_path, price_cents, rating, description, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  for (const prod of SHOPPING_PRODUCTS) {
    insertProd.run(
      prod.sku,
      prod.slug,
      prod.name,
      prod.categoryPath,
      prod.priceCents,
      prod.rating,
      prod.description,
      prod.tags,
    );
  }

  const customerInsert = db.prepare("INSERT INTO customers (email, password, name, address) VALUES (?, ?, ?, ?)").run(
    SHOPPING_CUSTOMER_ACCOUNT.email,
    SHOPPING_CUSTOMER_ACCOUNT.password,
    SHOPPING_CUSTOMER_ACCOUNT.name,
    SHOPPING_CUSTOMER_ACCOUNT.address,
  );
  const customerId = Number(customerInsert.lastInsertRowid);

  const selectProd = db.prepare("SELECT id, name FROM products WHERE sku = ?");
  const insertOrder = db.prepare(
    "INSERT INTO orders (id, increment_id, customer_id, created_at, status, shipping_method, shipping_cents, grand_total_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const insertOrderItem = db.prepare(
    "INSERT INTO order_items (order_id, product_id, sku, name, qty, unit_price_cents) VALUES (?, ?, ?, ?, ?, ?)",
  );
  for (const order of SHOPPING_SEED_ORDERS) {
    const subtotal = order.items.reduce((acc, item) => acc + item.qty * item.unitPriceCents, 0);
    insertOrder.run(
      order.id,
      order.incrementId,
      customerId,
      order.createdAt,
      order.status,
      order.shippingMethod,
      order.shippingCents,
      subtotal + order.shippingCents,
    );
    for (const item of order.items) {
      const prod = selectProd.get(item.sku) as { readonly id: number; readonly name: string } | undefined;
      if (!prod) continue;
      insertOrderItem.run(order.id, prod.id, item.sku, prod.name, item.qty, item.unitPriceCents);
    }
  }
}

function createCustomerSession(db: DatabaseSync, customerId: number): string {
  const token = randomBytes(18).toString("hex");
  db.prepare("INSERT INTO sessions (token, customer_id) VALUES (?, ?)").run(token, customerId);
  return token;
}

function getAuthenticatedCustomer(
  db: DatabaseSync,
  req: http.IncomingMessage,
): { readonly customer: CustomerRow; readonly autoLoginCookie?: string } | null {
  const cookies = parseCookies(req);
  const token = cookies.get(SESSION_COOKIE);
  if (token) {
    const row = db
      .prepare(
        "SELECT c.id, c.email, c.password, c.name, c.address FROM sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token = ?",
      )
      .get(token) as CustomerRow | undefined;
    if (row) return { customer: row };
  }
  const autoLogin = req.headers["x-m2-customer-auto-login"];
  if (typeof autoLogin === "string" && autoLogin.includes(":")) {
    const idx = autoLogin.indexOf(":");
    const email = autoLogin.slice(0, idx).trim();
    const password = autoLogin.slice(idx + 1);
    const row = db
      .prepare("SELECT id, email, password, name, address FROM customers WHERE email = ? AND password = ?")
      .get(email, password) as CustomerRow | undefined;
    if (row) {
      const newToken = createCustomerSession(db, row.id);
      return { customer: row, autoLoginCookie: makeSessionCookieHeader(SESSION_COOKIE, newToken) };
    }
  }
  return null;
}

function renderShoppingPage(args: {
  readonly title: string;
  readonly customer: CustomerRow | null;
  readonly searchQuery?: string;
  readonly bodyHtml: string;
  readonly extraScript?: string;
}): string {
  const navLinks: PageNavLink[] = [
    { label: "Clothing, Shoes & Jewelry", href: "/clothing-shoes-jewelry.html" },
    { label: "Health & Household", href: "/health-household.html" },
    { label: "Home & Kitchen", href: "/home-kitchen.html" },
    { label: "My Wish List", href: "/wishlist/" },
    { label: "My Cart", href: "/checkout/cart" },
    args.customer
      ? { label: `My Account (${args.customer.name})`, href: "/customer/account/" }
      : { label: "Sign In", href: "/customer/account/login/" },
  ];
  const headerExtraHtml = `<form class="search-form" action="/catalogsearch/result/" method="get" style="display:flex;gap:6px;flex:1;max-width:420px;">
    <input id="search" name="q" type="search" value="${escapeHtml(args.searchQuery ?? "")}" placeholder="Search entire store here..." aria-label="Search" style="flex:1;color:#111827;" />
    <button type="submit" style="background:#f59e0b;border-color:#f59e0b;color:#111827;">Search</button>
  </form>`;
  const footerHtml = `<a href="/contact">Contact Us</a><a href="/sales/order/history/">My Orders</a><a href="/wishlist/">My Wish List</a><a href="/customer/address/">Address Book</a>`;
  return renderWebArenaPage({
    title: `${args.title} - One Stop Market`,
    siteBrand: "One Stop Market",
    accentColor: "#1d4ed8",
    navLinks,
    headerExtraHtml,
    bodyHtml: args.bodyHtml,
    footerHtml,
    ...(args.extraScript ? { extraScript: args.extraScript } : {}),
  });
}

function renderProductCard(prod: ProductRow): string {
  return `<article class="card product-item">
    <h3 style="margin:0 0 6px;font-size:1rem;"><a href="/product/${escapeHtml(prod.slug)}.html">${escapeHtml(prod.name)}</a></h3>
    <p class="muted" style="margin:0 0 6px;font-size:0.88rem;">SKU: ${escapeHtml(prod.sku)} · Rating: ${prod.rating.toFixed(1)}/5</p>
    <p style="font-size:1.15rem;font-weight:700;margin:0 0 10px;">${formatMoney(prod.price_cents)}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <form method="post" action="/checkout/cart/add" style="margin:0;">
        <input type="hidden" name="product_id" value="${String(prod.id)}" />
        <button type="submit">Add to Cart</button>
      </form>
      <form method="post" action="/wishlist/add" style="margin:0;">
        <input type="hidden" name="product_id" value="${String(prod.id)}" />
        <button type="submit" class="secondary">Add to Wish List</button>
      </form>
    </div>
  </article>`;
}

function queryOrderedProducts(
  rows: readonly ProductRow[],
  order: string,
  dir: string,
): ProductRow[] {
  const copy = [...rows];
  const mult = dir === "desc" ? -1 : 1;
  if (order === "price") {
    copy.sort((a, b) => (a.price_cents - b.price_cents) * mult);
  } else if (order === "name") {
    copy.sort((a, b) => a.name.localeCompare(b.name) * mult);
  }
  return copy;
}

function renderSortBar(actionPath: string, params: URLSearchParams): string {
  const order = params.get("product_list_order") ?? "position";
  const dir = params.get("product_list_dir") ?? "asc";
  const hiddenInputs: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k === "product_list_order" || k === "product_list_dir") continue;
    hiddenInputs.push(`<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(v)}" />`);
  }
  return `<form method="get" action="${escapeHtml(actionPath)}" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px;">
    ${hiddenInputs.join("")}
    <label for="sorter">Sort By</label>
    <select id="sorter" name="product_list_order" onchange="this.form.submit()">
      <option value="position"${order === "position" ? " selected" : ""}>Position</option>
      <option value="name"${order === "name" ? " selected" : ""}>Product Name</option>
      <option value="price"${order === "price" ? " selected" : ""}>Price</option>
    </select>
    <select id="sort_dir" name="product_list_dir" aria-label="Sort Direction" onchange="this.form.submit()">
      <option value="asc"${dir === "asc" ? " selected" : ""}>Ascending</option>
      <option value="desc"${dir === "desc" ? " selected" : ""}>Descending</option>
    </select>
    <button type="submit" class="secondary">Apply Sort</button>
  </form>`;
}

function handleShoppingRestApi(
  db: DatabaseSync,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
  body: string,
): boolean {
  if (req.method === "POST" && url.pathname === "/rest/default/V1/integration/admin/token") {
    const parsed = parseJsonBody(body);
    if (
      isRecord(parsed) &&
      asString(parsed.username) === SHOPPING_ADMIN_ACCOUNT.username &&
      asString(parsed.password) === SHOPPING_ADMIN_ACCOUNT.password
    ) {
      sendJson(res, SHOPPING_ADMIN_ACCOUNT.token, 200);
      return true;
    }
    sendJson(res, { message: "Invalid admin credentials" }, 401);
    return true;
  }

  if (url.pathname.startsWith("/rest/V1/")) {
    const auth = req.headers.authorization ?? "";
    if (auth !== `Bearer ${SHOPPING_ADMIN_ACCOUNT.token}`) {
      sendJson(res, { message: "Unauthorized" }, 401);
      return true;
    }
    if (req.method === "GET" && url.pathname === "/rest/V1/orders") {
      const dirParam = (url.searchParams.get("searchCriteria[sortOrders][0][direction]") ?? "DESC").toUpperCase();
      const sortDir = dirParam === "ASC" ? "ASC" : "DESC";
      const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get("searchCriteria[pageSize]") ?? "20") || 20));
      const orders = db
        .prepare(`SELECT id, increment_id, customer_id, created_at, status, shipping_method, shipping_cents, grand_total_cents FROM orders ORDER BY created_at ${sortDir}, id ${sortDir} LIMIT ?`)
        .all(pageSize) as OrderRow[];
      const itemsStmt = db.prepare("SELECT sku, name, qty, unit_price_cents FROM order_items WHERE order_id = ?");
      const payload = orders.map((order) => {
        const orderItems = itemsStmt.all(order.id) as OrderItemRow[];
        return {
          entity_id: order.id,
          increment_id: order.increment_id,
          created_at: order.created_at,
          status: order.status.toLowerCase(),
          grand_total: Number((order.grand_total_cents / 100).toFixed(2)),
          items: orderItems.map((it) => ({
            sku: it.sku,
            name: it.name,
            qty_ordered: it.qty,
            price: Number((it.unit_price_cents / 100).toFixed(2)),
          })),
        };
      });
      sendJson(res, { items: payload, total_count: payload.length }, 200);
      return true;
    }
    const reviewMatch = /^\/rest\/V1\/products\/([^/]+)\/reviews$/u.exec(url.pathname);
    if (req.method === "GET" && reviewMatch) {
      const sku = decodeURIComponent(reviewMatch[1] ?? "");
      const reviews = db
        .prepare("SELECT id, nickname, title, detail, rating_percent, created_at FROM product_reviews WHERE sku = ? ORDER BY id ASC")
        .all(sku) as {
          readonly id: number;
          readonly nickname: string;
          readonly title: string;
          readonly detail: string;
          readonly rating_percent: number;
          readonly created_at: string;
        }[];
      sendJson(
        res,
        reviews.map((rev) => ({
          id: rev.id,
          nickname: rev.nickname,
          title: rev.title,
          detail: rev.detail,
          created_at: rev.created_at,
          ratings: [{ rating_name: "Rating", percent: rev.rating_percent }],
        })),
        200,
      );
      return true;
    }
  }
  return false;
}

function addProductToWishlist(db: DatabaseSync, customerId: number, productId: number): void {
  if (!Number.isInteger(productId) || productId <= 0) return;
  db.prepare("INSERT OR IGNORE INTO wishlist_items (customer_id, product_id, created_at) VALUES (?, ?, ?)").run(
    customerId,
    productId,
    new Date().toISOString(),
  );
}

function addProductToCart(db: DatabaseSync, customerId: number, productId: number, qty: number): void {
  if (!Number.isInteger(productId) || productId <= 0) return;
  db.prepare(
    "INSERT INTO cart_items (customer_id, product_id, qty) VALUES (?, ?, ?) ON CONFLICT(customer_id, product_id) DO UPDATE SET qty = qty + excluded.qty",
  ).run(customerId, productId, Math.max(1, qty));
}

function handleWishlistOrCartAdd(args: {
  readonly db: DatabaseSync;
  readonly res: http.ServerResponse;
  readonly pathname: string;
  readonly productId: number;
  readonly qty: number;
  readonly customer: CustomerRow | null;
  readonly extraHeaders?: Readonly<Record<string, string>>;
}): boolean {
  const { db, res, pathname, productId, qty, customer, extraHeaders } = args;
  if (pathname === "/wishlist/add") {
    if (!customer) {
      const nextTarget =
        Number.isInteger(productId) && productId > 0 ? `/wishlist/add?product_id=${String(productId)}` : "/wishlist/";
      sendRedirect(res, `/customer/account/login/?next=${encodeURIComponent(nextTarget)}`);
      return true;
    }
    addProductToWishlist(db, customer.id, productId);
    sendRedirect(res, "/wishlist/", extraHeaders);
    return true;
  }
  if (pathname === "/checkout/cart/add") {
    if (!customer) {
      const nextTarget =
        Number.isInteger(productId) && productId > 0
          ? `/checkout/cart/add?product_id=${String(productId)}&qty=${String(qty)}`
          : "/checkout/cart";
      sendRedirect(res, `/customer/account/login/?next=${encodeURIComponent(nextTarget)}`);
      return true;
    }
    addProductToCart(db, customer.id, productId, qty);
    sendRedirect(res, "/checkout/cart", extraHeaders);
    return true;
  }
  return false;
}

function handleShoppingPost(args: {
  readonly db: DatabaseSync;
  readonly res: http.ServerResponse;
  readonly url: URL;
  readonly body: string;
  readonly customer: CustomerRow | null;
  readonly onContactSubmitted?: () => void;
}): boolean {
  const { db, res, url, body, customer, onContactSubmitted } = args;
  const form = parseFormBody(body);

  if (url.pathname === "/customer/account/login/" || url.pathname === "/customer/account/loginPost/") {
    const email = (form.get("login[username]") ?? form.get("email") ?? "").trim();
    const password = form.get("login[password]") ?? form.get("password") ?? "";
    const nextUrl = form.get("next") || "/customer/account/";
    const matched = db
      .prepare("SELECT id, email, password, name, address FROM customers WHERE email = ? AND password = ?")
      .get(email, password) as CustomerRow | undefined;
    if (!matched) {
      const html = renderShoppingPage({
        title: "Customer Login",
        customer: null,
        bodyHtml: `<div class="card"><h1>Customer Login</h1><p style="color:#b91c1c;font-weight:600;">Invalid email or password.</p><p><a href="/customer/account/login/">Try again</a></p></div>`,
      });
      sendHtml(res, html, 401);
      return true;
    }
    const token = createCustomerSession(db, matched.id);
    sendRedirect(res, nextUrl.startsWith("/") ? nextUrl : "/customer/account/", {
      "set-cookie": makeSessionCookieHeader(SESSION_COOKIE, token),
    });
    return true;
  }

  if (
    handleWishlistOrCartAdd({
      db,
      res,
      pathname: url.pathname,
      productId: Number(form.get("product_id")),
      qty: Math.max(1, Number(form.get("qty") ?? "1") || 1),
      customer,
    })
  ) {
    return true;
  }

  if (url.pathname === "/wishlist/remove") {
    if (customer) {
      const productId = Number(form.get("product_id"));
      if (Number.isInteger(productId)) {
        db.prepare("DELETE FROM wishlist_items WHERE customer_id = ? AND product_id = ?").run(customer.id, productId);
      }
    }
    sendRedirect(res, "/wishlist/");
    return true;
  }

  const reorderMatch = /^\/sales\/order\/reorder\/order_id\/(\d+)\/?$/u.exec(url.pathname);
  if (reorderMatch) {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/sales/order/history/");
      return true;
    }
    const orderId = Number(reorderMatch[1]);
    const items = db
      .prepare("SELECT product_id, qty FROM order_items WHERE order_id = ?")
      .all(orderId) as { readonly product_id: number; readonly qty: number }[];
    for (const item of items) {
      db.prepare(
        "INSERT INTO cart_items (customer_id, product_id, qty) VALUES (?, ?, ?) ON CONFLICT(customer_id, product_id) DO UPDATE SET qty = qty + excluded.qty",
      ).run(customer.id, item.product_id, item.qty);
    }
    sendRedirect(res, "/checkout/cart");
    return true;
  }

  if (url.pathname === "/checkout/place-order") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/checkout");
      return true;
    }
    const cartRows = db
      .prepare(
        "SELECT c.product_id, c.qty, p.sku, p.name, p.price_cents FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.customer_id = ?",
      )
      .all(customer.id) as {
        readonly product_id: number;
        readonly qty: number;
        readonly sku: string;
        readonly name: string;
        readonly price_cents: number;
      }[];
    if (cartRows.length === 0) {
      sendRedirect(res, "/checkout/cart");
      return true;
    }
    const maxRow = db.prepare("SELECT COALESCE(MAX(id), 187) AS max_id FROM orders").get() as { readonly max_id: number };
    const nextId = maxRow.max_id + 1;
    const incrementId = String(nextId).padStart(9, "0");
    const subtotalCents = cartRows.reduce((acc, row) => acc + row.qty * row.price_cents, 0);
    const shippingCents = 500;
    const createdAt = new Date().toISOString().replace("T", " ").slice(0, 19);
    db.prepare(
      "INSERT INTO orders (id, increment_id, customer_id, created_at, status, shipping_method, shipping_cents, grand_total_cents) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(nextId, incrementId, customer.id, createdAt, "Pending", "Flat Rate - Fixed", shippingCents, subtotalCents + shippingCents);
    const insertItem = db.prepare(
      "INSERT INTO order_items (order_id, product_id, sku, name, qty, unit_price_cents) VALUES (?, ?, ?, ?, ?, ?)",
    );
    for (const row of cartRows) {
      insertItem.run(nextId, row.product_id, row.sku, row.name, row.qty, row.price_cents);
    }
    db.prepare("DELETE FROM cart_items WHERE customer_id = ?").run(customer.id);
    sendRedirect(res, `/checkout/onepage/success/?order_id=${String(nextId)}`);
    return true;
  }

  if (url.pathname === "/contact/post/" || url.pathname === "/contact") {
    const name = form.get("name") ?? "";
    const email = form.get("email") ?? "";
    const phone = form.get("telephone") ?? "";
    const comment = form.get("comment") ?? "";
    db.prepare(
      "INSERT INTO contact_submissions (name, email, phone, comment, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(name, email, phone, comment, new Date().toISOString());
    onContactSubmitted?.();
    sendRedirect(res, "/contact/?submitted=1");
    return true;
  }

  if (url.pathname === "/customer/address/" && customer) {
    const address = (form.get("address") ?? "").trim();
    if (address) {
      db.prepare("UPDATE customers SET address = ? WHERE id = ?").run(address, customer.id);
    }
    sendRedirect(res, "/customer/address/?saved=1");
    return true;
  }

  return false;
}

function renderCategoryPage(
  db: DatabaseSync,
  catPath: string,
  params: URLSearchParams,
  customer: CustomerRow | null,
): string | null {
  const cat = db.prepare("SELECT path, title, parent_path FROM categories WHERE path = ?").get(catPath) as
    | { readonly path: string; readonly title: string; readonly parent_path: string | null }
    | undefined;
  if (!cat) return null;
  const subcats = db
    .prepare("SELECT path, title FROM categories WHERE parent_path = ? ORDER BY title ASC")
    .all(catPath) as { readonly path: string; readonly title: string }[];
  let products = db
    .prepare(
      "SELECT id, sku, slug, name, category_path, price_cents, rating, description, tags FROM products WHERE category_path = ? OR category_path LIKE ?",
    )
    .all(catPath, `${catPath}/%`) as ProductRow[];

  const priceFilter = params.get("price") ?? "";
  const priceMatch = /^(\d+)-(\d*)$/u.exec(priceFilter);
  if (priceMatch) {
    const minCents = Number(priceMatch[1]) * 100;
    const maxCents = priceMatch[2] ? Number(priceMatch[2]) * 100 : Number.POSITIVE_INFINITY;
    products = products.filter((p) => p.price_cents >= minCents && p.price_cents < maxCents);
  }
  const order = params.get("product_list_order") ?? "position";
  const dir = params.get("product_list_dir") ?? "asc";
  products = queryOrderedProducts(products, order, dir);

  const actionPath = `/${cat.path}.html`;
  const priceRanges = [
    { label: "$0.00 - $24.99", param: "0-25" },
    { label: "$25.00 - $49.99", param: "25-50" },
    { label: "$50.00 - $99.99", param: "50-100" },
    { label: "$100.00 and above", param: "100-" },
  ];
  const priceLinks = priceRanges
    .map((range) => {
      const next = new URLSearchParams(params);
      next.set("price", range.param);
      const active = priceFilter === range.param ? " style=\"font-weight:700;\"" : "";
      return `<li><a${active} href="${escapeHtml(actionPath)}?${escapeHtml(next.toString())}">${escapeHtml(range.label)}</a></li>`;
    })
    .join("");
  const subcatHtml =
    subcats.length > 0
      ? `<div class="card"><h3>Subcategories</h3><ul>${subcats
          .map((sub) => `<li><a href="/${escapeHtml(sub.path)}.html">${escapeHtml(sub.title)}</a></li>`)
          .join("")}</ul></div>`
      : "";
  const bodyHtml =
    subcats.length > 0
      ? `<h1>${escapeHtml(cat.title)}</h1>
  <div class="layout-sidebar">
    <aside>${subcatHtml}</aside>
    <section>
      <div class="card">
        <p class="muted">Choose a subcategory to view, filter, and sort products.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">${subcats
          .map((sub) => `<a class="btn secondary" href="/${escapeHtml(sub.path)}.html">${escapeHtml(sub.title)}</a>`)
          .join("")}</div>
      </div>
    </section>
  </div>`
      : `<h1>${escapeHtml(cat.title)}</h1>
  <div class="layout-sidebar">
    <aside>
      <div class="card">
        <h3>Price</h3>
        <ul>${priceLinks}</ul>
        ${priceFilter ? `<p><a href="${escapeHtml(actionPath)}">Clear Price Filter</a></p>` : ""}
      </div>
    </aside>
    <section>
      ${renderSortBar(actionPath, params)}
      <p class="muted">${String(products.length)} item(s) found</p>
      <div class="grid">${products.map(renderProductCard).join("")}</div>
    </section>
  </div>`;
  return renderShoppingPage({ title: cat.title, customer, bodyHtml });
}

function renderSearchPage(
  db: DatabaseSync,
  params: URLSearchParams,
  customer: CustomerRow | null,
): string {
  const query = (params.get("q") ?? "").trim();
  const tokens = query
    .toLowerCase()
    .split(/\s+/u)
    .filter((token) => token.length > 1);
  const allProducts = db
    .prepare("SELECT id, sku, slug, name, category_path, price_cents, rating, description, tags FROM products")
    .all() as ProductRow[];
  const matched =
    tokens.length === 0
      ? allProducts
      : allProducts.filter((prod) => {
          const hay = `${prod.name} ${prod.description} ${prod.tags} ${prod.sku} ${prod.category_path}`.toLowerCase();
          return tokens.every((tok) => hay.includes(tok));
        });
  const ordered = queryOrderedProducts(
    matched,
    params.get("product_list_order") ?? "position",
    params.get("product_list_dir") ?? "asc",
  );
  const prices = ordered.map((p) => p.price_cents);
  const rangeSummary =
    prices.length > 0
      ? `Price range: ${formatMoney(Math.min(...prices))} - ${formatMoney(Math.max(...prices))}`
      : "No matching products found.";
  const bodyHtml = `<h1>Search results for: '${escapeHtml(query)}'</h1>
  <p><strong>${String(ordered.length)} items found.</strong> ${escapeHtml(rangeSummary)}</p>
  ${renderSortBar("/catalogsearch/result/", params)}
  <div class="grid">${ordered.map(renderProductCard).join("")}</div>`;
  return renderShoppingPage({ title: `Search results for '${query}'`, customer, searchQuery: query, bodyHtml });
}

function renderOrderViewPage(
  db: DatabaseSync,
  orderId: number,
  customer: CustomerRow,
): string | null {
  const order = db
    .prepare(
      "SELECT id, increment_id, customer_id, created_at, status, shipping_method, shipping_cents, grand_total_cents FROM orders WHERE id = ? AND customer_id = ?",
    )
    .get(orderId, customer.id) as OrderRow | undefined;
  if (!order) return null;
  const items = db
    .prepare("SELECT sku, name, qty, unit_price_cents FROM order_items WHERE order_id = ?")
    .all(order.id) as OrderItemRow[];
  const rowsHtml = items
    .map(
      (item) => `<tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.sku)}</td>
        <td>${formatMoney(item.unit_price_cents)}</td>
        <td>${String(item.qty)}</td>
        <td>${formatMoney(item.qty * item.unit_price_cents)}</td>
      </tr>`,
    )
    .join("");
  const bodyHtml = `<div class="card">
    <h1>Order # ${escapeHtml(order.increment_id)}</h1>
    <p><span class="badge">${escapeHtml(order.status)}</span> · Order Date: ${escapeHtml(order.created_at)} · Shipping: ${escapeHtml(order.shipping_method)}</p>
    <div class="order-details-items ordered">
      <table>
        <thead><tr><th>Product Name</th><th>SKU</th><th>Price</th><th>Qty</th><th>Subtotal</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr><td colspan="4">Shipping &amp; Handling</td><td>${formatMoney(order.shipping_cents)}</td></tr>
          <tr><td colspan="4"><strong>Grand Total</strong></td><td><strong>${formatMoney(order.grand_total_cents)}</strong></td></tr>
        </tfoot>
      </table>
    </div>
    <div style="margin-top:16px;display:flex;gap:12px;">
      <form method="post" action="/sales/order/reorder/order_id/${String(order.id)}/">
        <button type="submit">Reorder</button>
      </form>
      <a class="btn secondary" href="/sales/order/history/">Back to My Orders</a>
    </div>
  </div>`;
  return renderShoppingPage({ title: `Order # ${order.increment_id}`, customer, bodyHtml });
}

function loadCustomerCartSummary(
  db: DatabaseSync,
  customerId: number,
): {
  readonly rows: readonly { readonly name: string; readonly sku: string; readonly price_cents: number; readonly qty: number }[];
  readonly subtotal: number;
} {
  const rows = db
    .prepare(
      "SELECT p.name, p.sku, p.price_cents, c.qty FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.customer_id = ?",
    )
    .all(customerId) as { readonly name: string; readonly sku: string; readonly price_cents: number; readonly qty: number }[];
  const subtotal = rows.reduce((acc, r) => acc + r.price_cents * r.qty, 0);
  return { rows, subtotal };
}

function renderContactAndAddressPages(args: {
  readonly res: http.ServerResponse;
  readonly url: URL;
  readonly customer: CustomerRow | null;
  readonly extraHeaders?: Readonly<Record<string, string>>;
}): boolean {
  const { res, url, customer, extraHeaders } = args;

  if (url.pathname === "/contact" || url.pathname === "/contact/") {
    const submitted = url.searchParams.get("submitted") === "1";
    const notice = submitted
      ? `<p style="color:#15803d;font-weight:600;">Thanks for contacting us with your comments and questions. We will respond soon.</p>`
      : "";
    const extraScript = `(function(){
      var key = "oss_contact_draft";
      var ta = document.getElementById("comment");
      var form = document.getElementById("contact-form");
      if (!ta) return;
      if (${submitted ? "true" : "false"}) {
        try { window.localStorage.removeItem(key); } catch (e) {}
      } else {
        try {
          var saved = window.localStorage.getItem(key);
          if (saved && !ta.value) ta.value = saved;
        } catch (e) {}
      }
      var sync = function() {
        try { window.localStorage.setItem(key, ta.value); } catch (e) {}
      };
      ta.addEventListener("input", sync);
      ta.addEventListener("change", sync);
      if (form) {
        form.addEventListener("submit", function() {
          try { window.localStorage.removeItem(key); } catch (e) {}
        });
      }
    })();`;
    const bodyHtml = `<div class="card" style="max-width:620px;">
      <h1>Contact Us</h1>
      ${notice}
      <form id="contact-form" method="post" action="/contact/post/" style="display:grid;gap:12px;">
        <label>Name <input type="text" name="name" value="${escapeHtml(customer?.name ?? "")}" style="width:100%;" /></label>
        <label>Email <input type="email" name="email" value="${escapeHtml(customer?.email ?? "")}" style="width:100%;" /></label>
        <label>Phone Number <input type="text" name="telephone" style="width:100%;" /></label>
        <label for="comment">${escapeHtml(CONTACT_TEXTAREA_TITLE)}
          <textarea id="comment" name="comment" title="${escapeHtml(CONTACT_TEXTAREA_TITLE)}" rows="6" style="width:100%;"></textarea>
        </label>
        <div><button type="submit">Submit</button></div>
      </form>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "Contact Us", customer, bodyHtml, extraScript }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/customer/address/" || url.pathname === "/customer/address") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/customer/address/");
      return true;
    }
    const saved = url.searchParams.get("saved") === "1";
    const bodyHtml = `<div class="card" style="max-width:560px;">
      <h1>Address Book</h1>
      ${saved ? `<p style="color:#15803d;font-weight:600;">You saved the address.</p>` : ""}
      <form method="post" action="/customer/address/" style="display:grid;gap:12px;">
        <label>Default Shipping Address <input type="text" name="address" value="${escapeHtml(customer.address)}" style="width:100%;" /></label>
        <div><button type="submit">Save Address</button></div>
      </form>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "Address Book", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  return false;
}

function renderAccountAndCheckoutPages(args: {
  readonly db: DatabaseSync;
  readonly res: http.ServerResponse;
  readonly url: URL;
  readonly customer: CustomerRow | null;
  readonly extraHeaders?: Readonly<Record<string, string>>;
}): boolean {
  const { db, res, url, customer, extraHeaders } = args;

  if (renderContactAndAddressPages({ res, url, customer, ...(extraHeaders ? { extraHeaders } : {}) })) {
    return true;
  }

  if (url.pathname === "/customer/account/login/" || url.pathname === "/customer/account/login") {
    const next = url.searchParams.get("next") ?? "/customer/account/";
    const bodyHtml = `<div class="card" style="max-width:480px;">
      <h1>Customer Login</h1>
      <form method="post" action="/customer/account/loginPost/" style="display:grid;gap:12px;">
        <input type="hidden" name="next" value="${escapeHtml(next)}" />
        <label>Email <input type="email" name="login[username]" required style="width:100%;" /></label>
        <label>Password <input type="password" name="login[password]" required style="width:100%;" /></label>
        <button type="submit">Sign In</button>
      </form>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "Customer Login", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/customer/account/logout/") {
    sendRedirect(res, "/", { "set-cookie": clearCookieHeader(SESSION_COOKIE) });
    return true;
  }

  if (url.pathname === "/customer/account/" || url.pathname === "/customer/account") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/customer/account/");
      return true;
    }
    const bodyHtml = `<div class="card">
      <h1>My Account</h1>
      <p><strong>${escapeHtml(customer.name)}</strong> (${escapeHtml(customer.email)})</p>
      <p>Default Shipping Address: ${escapeHtml(customer.address)}</p>
      <ul>
        <li><a href="/sales/order/history/">My Orders</a></li>
        <li><a href="/wishlist/">My Wish List</a></li>
        <li><a href="/customer/address/">Address Book</a></li>
        <li><a href="/customer/account/logout/">Sign Out</a></li>
      </ul>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "My Account", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/wishlist/" || url.pathname === "/wishlist") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/wishlist/");
      return true;
    }
    const items = db
      .prepare(
        "SELECT p.id, p.sku, p.slug, p.name, p.price_cents FROM wishlist_items w JOIN products p ON p.id = w.product_id WHERE w.customer_id = ? ORDER BY w.id DESC",
      )
      .all(customer.id) as { readonly id: number; readonly sku: string; readonly slug: string; readonly name: string; readonly price_cents: number }[];
    const listHtml =
      items.length === 0
        ? `<p>You have no items in your wish list.</p>`
        : `<ol class="product-items">${items
            .map(
              (item) => `<li class="card" style="list-style:none;">
                <a href="/product/${escapeHtml(item.slug)}.html"><strong>${escapeHtml(item.name)}</strong></a>
                <p class="muted">SKU: ${escapeHtml(item.sku)} · ${formatMoney(item.price_cents)}</p>
                <div style="display:flex;gap:8px;">
                  <form method="post" action="/checkout/cart/add"><input type="hidden" name="product_id" value="${String(item.id)}" /><button type="submit">Add to Cart</button></form>
                  <form method="post" action="/wishlist/remove"><input type="hidden" name="product_id" value="${String(item.id)}" /><button type="submit" class="secondary">Remove</button></form>
                </div>
              </li>`,
            )
            .join("")}</ol>`;
    const bodyHtml = `<h1>My Wish List</h1><div class="products-grid wishlist">${listHtml}</div>`;
    sendHtml(res, renderShoppingPage({ title: "My Wish List", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/sales/order/history/" || url.pathname === "/sales/order/history") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/sales/order/history/");
      return true;
    }
    const orders = db
      .prepare(
        "SELECT id, increment_id, customer_id, created_at, status, shipping_method, shipping_cents, grand_total_cents FROM orders WHERE customer_id = ? ORDER BY created_at DESC, id DESC",
      )
      .all(customer.id) as OrderRow[];
    const itemSummaryStmt = db.prepare("SELECT name, sku FROM order_items WHERE order_id = ?");
    const rowsHtml = orders
      .map((order) => {
        const items = itemSummaryStmt.all(order.id) as { readonly name: string; readonly sku: string }[];
        const summary = items.map((i) => `${i.name} (SKU: ${i.sku})`).join(", ");
        return `<tr>
          <td>${escapeHtml(order.increment_id)}</td>
          <td>${escapeHtml(order.created_at)}</td>
          <td>${escapeHtml(summary)}</td>
          <td>${formatMoney(order.grand_total_cents)}</td>
          <td><span class="badge">${escapeHtml(order.status)}</span></td>
          <td style="display:flex;gap:8px;align-items:center;">
            <a href="/sales/order/view/order_id/${String(order.id)}/">View Order</a>
            <form method="post" action="/sales/order/reorder/order_id/${String(order.id)}/" style="margin:0;">
              <button type="submit" class="secondary">Reorder</button>
            </form>
          </td>
        </tr>`;
      })
      .join("");
    const bodyHtml = `<div class="card"><h1>My Orders</h1>
      <table>
        <thead><tr><th>Order #</th><th>Date</th><th>Items</th><th>Order Total</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "My Orders", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  const orderViewMatch = /^\/sales\/order\/view\/order_id\/(\d+)\/?$/u.exec(url.pathname);
  if (orderViewMatch) {
    if (!customer) {
      sendRedirect(res, `/customer/account/login/?next=${encodeURIComponent(url.pathname)}`);
      return true;
    }
    const html = renderOrderViewPage(db, Number(orderViewMatch[1]), customer);
    if (!html) {
      sendHtml(res, renderShoppingPage({ title: "Order Not Found", customer, bodyHtml: "<p>Order not found.</p>" }), 404, extraHeaders);
      return true;
    }
    sendHtml(res, html, 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/checkout/cart" || url.pathname === "/checkout/cart/") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/checkout/cart");
      return true;
    }
    const { rows, subtotal } = loadCustomerCartSummary(db, customer.id);
    const bodyHtml =
      rows.length === 0
        ? `<div class="card"><h1>Shopping Cart</h1><p>You have no items in your shopping cart.</p></div>`
        : `<div class="card"><h1>Shopping Cart</h1>
            <table>
              <thead><tr><th>Item</th><th>SKU</th><th>Price</th><th>Qty</th><th>Subtotal</th></tr></thead>
              <tbody>${rows
                .map(
                  (r) =>
                    `<tr><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.sku)}</td><td>${formatMoney(r.price_cents)}</td><td>${String(r.qty)}</td><td>${formatMoney(r.price_cents * r.qty)}</td></tr>`,
                )
                .join("")}</tbody>
            </table>
            <p style="margin-top:14px;"><strong>Subtotal:</strong> ${formatMoney(subtotal)} · <strong>Flat Rate Shipping:</strong> $5.00 · <strong>Total:</strong> ${formatMoney(subtotal + 500)}</p>
            <a class="btn" href="/checkout">Proceed to Checkout</a>
          </div>`;
    sendHtml(res, renderShoppingPage({ title: "Shopping Cart", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/checkout" || url.pathname === "/checkout/") {
    if (!customer) {
      sendRedirect(res, "/customer/account/login/?next=/checkout");
      return true;
    }
    const { rows, subtotal } = loadCustomerCartSummary(db, customer.id);
    const bodyHtml = `<div class="card">
      <h1>Checkout &amp; Review Order</h1>
      <p><strong>Ship To:</strong> ${escapeHtml(customer.name)}, ${escapeHtml(customer.address)}</p>
      <p><strong>Shipping Method:</strong> Flat Rate - Fixed ($5.00)</p>
      <p><strong>Payment Method:</strong> Visa ending in 4242</p>
      <ul>${rows.map((r) => `<li>${escapeHtml(r.name)} (SKU: ${escapeHtml(r.sku)}) × ${String(r.qty)} — ${formatMoney(r.price_cents * r.qty)}</li>`).join("")}</ul>
      <p><strong>Order Total: ${formatMoney(subtotal + 500)}</strong></p>
      <form method="post" action="/checkout/place-order">
        <button type="submit">Place Order</button>
      </form>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "Checkout", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  if (url.pathname === "/checkout/onepage/success/" || url.pathname === "/checkout/onepage/success") {
    const orderId = url.searchParams.get("order_id") ?? "";
    const bodyHtml = `<div class="card">
      <h1>Thank you for your purchase!</h1>
      <p>Your order number is <strong>#${escapeHtml(orderId.padStart(9, "0"))}</strong>.</p>
      <p><a class="btn" href="/sales/order/view/order_id/${escapeHtml(orderId)}/">View Order Details</a></p>
    </div>`;
    sendHtml(res, renderShoppingPage({ title: "Order Confirmation", customer, bodyHtml }), 200, extraHeaders);
    return true;
  }

  return false;
}

export async function startShoppingServer(options?: {
  readonly frameAncestorOrigin?: string;
}): Promise<RunningWebArenaSite> {
  let contactSubmissions = 0;
  const site = await startSqliteWebArenaSite({
    site: "shopping",
    initSchema: initShoppingSchema,
    ...(options?.frameAncestorOrigin ? { frameAncestorOrigin: options.frameAncestorOrigin } : {}),
    onRequest: async ({ db, req, res, url, method }) => {
    const body = method === "POST" || method === "PUT" ? await readRequestBody(req) : "";

    if (handleShoppingRestApi(db, req, res, url, body)) return;

    const auth = getAuthenticatedCustomer(db, req);
    const customer = auth?.customer ?? null;
    const extraHeaders = auth?.autoLoginCookie ? { "set-cookie": auth.autoLoginCookie } : undefined;

    if (
      method === "POST" &&
      handleShoppingPost({
        db,
        res,
        url,
        body,
        customer,
        onContactSubmitted: () => {
          contactSubmissions += 1;
        },
      })
    ) {
      return;
    }

    if (
      handleWishlistOrCartAdd({
        db,
        res,
        pathname: url.pathname,
        productId: Number(url.searchParams.get("product_id")),
        qty: Math.max(1, Number(url.searchParams.get("qty") ?? "1") || 1),
        customer,
        ...(extraHeaders ? { extraHeaders } : {}),
      })
    ) {
      return;
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      const featured = db
        .prepare("SELECT id, sku, slug, name, category_path, price_cents, rating, description, tags FROM products LIMIT 8")
        .all() as ProductRow[];
      const topCats = db
        .prepare("SELECT path, title FROM categories WHERE parent_path IS NULL ORDER BY title ASC")
        .all() as { readonly path: string; readonly title: string }[];
      const bodyHtml = `<div class="card">
        <h1>Welcome to One Stop Market</h1>
        <p class="muted">Browse everyday wellness, household essentials, clothing, and past orders.</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">${topCats
          .map((c) => `<a class="btn secondary" href="/${escapeHtml(c.path)}.html">${escapeHtml(c.title)}</a>`)
          .join("")}</div>
      </div>
      <h2>Featured Products</h2>
      <div class="grid">${featured.map(renderProductCard).join("")}</div>`;
      sendHtml(res, renderShoppingPage({ title: "Home", customer, bodyHtml }), 200, extraHeaders);
      return;
    }

    if (url.pathname === "/catalogsearch/result/" || url.pathname === "/catalogsearch/result") {
      sendHtml(res, renderSearchPage(db, url.searchParams, customer), 200, extraHeaders);
      return;
    }

    const productMatch = /^\/product\/([^/]+)\.html$/u.exec(url.pathname);
    if (productMatch) {
      const slug = decodeURIComponent(productMatch[1] ?? "");
      const prod = db
        .prepare("SELECT id, sku, slug, name, category_path, price_cents, rating, description, tags FROM products WHERE slug = ?")
        .get(slug) as ProductRow | undefined;
      if (!prod) {
        sendHtml(res, renderShoppingPage({ title: "Not Found", customer, bodyHtml: "<p>Product not found.</p>" }), 404, extraHeaders);
        return;
      }
      const bodyHtml = `<div class="card">
        <h1>${escapeHtml(prod.name)}</h1>
        <p class="muted">SKU: <strong>${escapeHtml(prod.sku)}</strong> · Rating: ${prod.rating.toFixed(1)}/5</p>
        <p style="font-size:1.35rem;font-weight:700;">${formatMoney(prod.price_cents)}</p>
        <p>${escapeHtml(prod.description)}</p>
        <div style="display:flex;gap:12px;margin-top:16px;">
          <form method="post" action="/checkout/cart/add"><input type="hidden" name="product_id" value="${String(prod.id)}" /><button type="submit">Add to Cart</button></form>
          <form method="post" action="/wishlist/add"><input type="hidden" name="product_id" value="${String(prod.id)}" /><button type="submit" class="secondary">Add to Wish List</button></form>
        </div>
      </div>`;
      sendHtml(res, renderShoppingPage({ title: prod.name, customer, bodyHtml }), 200, extraHeaders);
      return;
    }

    if (renderAccountAndCheckoutPages({ db, res, url, customer, ...(extraHeaders ? { extraHeaders } : {}) })) {
      return;
    }

    if (url.pathname.endsWith(".html")) {
      const catPath = url.pathname.slice(1, -5);
      const html = renderCategoryPage(db, catPath, url.searchParams, customer);
      if (html) {
        sendHtml(res, html, 200, extraHeaders);
        return;
      }
    }

    sendHtml(res, renderShoppingPage({ title: "Not Found", customer, bodyHtml: `<div class="card"><h1>Page Not Found</h1></div>` }), 404, extraHeaders);
    },
  });
  return {
    ...site,
    resetEpisode: () => {
      contactSubmissions = 0;
      site.resetEpisode();
    },
    getContactSubmissions: () => contactSubmissions,
  };
}
