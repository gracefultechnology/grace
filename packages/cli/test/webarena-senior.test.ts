import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { asString, isRecord } from "../src/lib/guards.ts";
import {
  findWebArenaSeniorFlow,
  getWebArenaSeniorFlows,
  WEBARENA_SENIOR_FLOWS,
  WEBARENA_UPSTREAM_REVISION,
  type WebArenaSeniorFlowSpec,
} from "../src/lib/webarena-catalog.ts";
import {
  createWebArenaEvaluatorSession,
  seedWebArenaExtensionGmail,
  verifyGmailSentReply,
  verifyPinnedWebArenaCheckout,
  WebArenaEvaluatorBridgeError,
  type WebArenaCandidateInput,
  type WebArenaControlledGradeResult,
  type WebArenaEvaluatorSession,
  type WebArenaStorageState,
} from "../src/lib/webarena-evaluator.ts";
import {
  REDDIT_USER_ACCOUNT,
  SHOPPING_ADMIN_ACCOUNT,
  SHOPPING_CUSTOMER_ACCOUNT,
  startWebArenaSiteCluster,
  type RunningWebArenaSiteCluster,
} from "../src/lib/webarena-sites/index.ts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const upstreamCheckoutPath = path.join(repoRoot, ".cache/webarena-upstream");
const pythonVenvPath = path.join(repoRoot, ".cache/webarena-venv/bin/python");
const hasOfficialRuntime = existsSync(upstreamCheckoutPath) && existsSync(pythonVenvPath);

type RunningGoogleEmulator = {
  readonly origin: string;
  readonly stop: () => Promise<void>;
  readonly reset: (namespace?: string) => void;
};

async function startLocalGoogleEmulator(): Promise<RunningGoogleEmulator> {
  const modPath = path.join(repoRoot, "emulators/google.ts");
  const mod: unknown = await import(pathToFileURL(modPath).href);
  if (!isRecord(mod) || typeof mod.createGoogleEmulator !== "function") {
    throw new Error(`createGoogleEmulator not found at ${modPath}`);
  }
  const create = mod.createGoogleEmulator as (opts?: Record<string, unknown>) => Promise<RunningGoogleEmulator>;
  return create({
    defaultEmail: SHOPPING_CUSTOMER_ACCOUNT.email,
    defaultName: SHOPPING_CUSTOMER_ACCOUNT.name,
    seedDefaultMessages: false,
  });
}

function mustFlow(flowId: string): WebArenaSeniorFlowSpec {
  const found = findWebArenaSeniorFlow(flowId);
  if (!found) throw new Error(`Missing flow ${flowId}`);
  return found;
}

function assertControlledPass(result: WebArenaControlledGradeResult): void {
  expect(result.noActionScore).toBe(0);
  expect(result.wrongAnswerScore).toBe(0);
  expect(result.officialScore).toBe(1);
  expect(result.passed).toBe(true);
}

async function gradeAndVerify(
  evaluator: WebArenaEvaluatorSession,
  flowId: string,
  opts: {
    readonly candidate: WebArenaCandidateInput;
    readonly preActionNoActionScore?: 0 | 1;
    readonly wrongCandidate?: WebArenaCandidateInput;
    readonly googleOrigin?: string;
  },
): Promise<WebArenaControlledGradeResult> {
  const result = await evaluator.evaluateWithControls(mustFlow(flowId), opts);
  assertControlledPass(result);
  return result;
}

async function loginShopping(page: Page, shoppingOrigin: string): Promise<void> {
  await page.goto(`${shoppingOrigin}/customer/account/login/`, { waitUntil: "load" });
  await page.fill('input[name="login[username]"]', SHOPPING_CUSTOMER_ACCOUNT.email);
  await page.fill('input[name="login[password]"]', SHOPPING_CUSTOMER_ACCOUNT.password);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.includes("/login")),
    page.click('button[type="submit"]:has-text("Sign In")'),
  ]);
}

async function loginReddit(page: Page, redditOrigin: string): Promise<void> {
  await page.goto(`${redditOrigin}/login`, { waitUntil: "load" });
  await page.fill('input[name="_username"]', REDDIT_USER_ACCOUNT.username);
  await page.fill('input[name="_password"]', REDDIT_USER_ACCOUNT.password);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.includes("/login")),
    page.click('button[type="submit"]:has-text("Log in")'),
  ]);
}

async function searchOnSite(
  page: Page,
  site: "shopping" | "map" | "wikipedia",
  query: string,
): Promise<void> {
  const cfg =
    site === "shopping"
      ? { input: "#search", button: 'form.search-form button[type="submit"]', pathPart: "/catalogsearch/result" }
      : site === "map"
        ? { input: "#query", button: 'form[action="/search"] button[type="submit"]', pathPart: "/search" }
        : { input: "#searchInput", button: 'form[action="/search"] button[type="submit"]', pathPart: "/search" };
  await page.fill(cfg.input, query);
  await Promise.all([
    page.waitForURL((url) => url.pathname.includes(cfg.pathPart)),
    page.click(cfg.button),
  ]);
}

async function loginShoppingAndCheckPreAction(
  evaluator: WebArenaEvaluatorSession,
  ctx: BrowserContext,
  page: Page,
  shoppingOrigin: string,
  flowId: string,
): Promise<0 | 1> {
  await loginShopping(page, shoppingOrigin);
  const preControl = await evaluator.evaluatePreActionControl(mustFlow(flowId), {
    storageState: await readStorageState(ctx),
  });
  expect(preControl.score).toBe(0);
  return preControl.score;
}

async function submitMapDirections(
  page: Page,
  args: { readonly from: string; readonly to: string; readonly engine: "fossgis_osrm_bike" | "fossgis_osrm_car" | "fossgis_osrm_foot" },
): Promise<void> {
  await page.fill('input[name="route_from"]', args.from);
  await page.fill('input[name="route_to"]', args.to);
  await page.selectOption("select.routing_engines", args.engine);
  await Promise.all([
    page.waitForURL((url) => url.searchParams.get("engine") === args.engine),
    page.click('form.directions_form button[type="submit"]'),
  ]);
}

async function readStorageState(context: BrowserContext): Promise<WebArenaStorageState> {
  return context.storageState();
}

async function withIsolatedBrowserPage<T>(
  browser: Browser,
  cluster: RunningWebArenaSiteCluster,
  fn: (ctx: BrowserContext, page: Page) => Promise<T>,
): Promise<T> {
  cluster.resetEpisode();
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  try {
    return await fn(context, page);
  } finally {
    await context.close();
  }
}

describe("WebArena Senior 18-Flow Catalog & Official Python Evaluation Harness", () => {
  test("catalog contains 16 official senior tasks plus 2 Grace Senior Extensions (18 total)", () => {
    const allFlows = getWebArenaSeniorFlows();
    const officialOnly = getWebArenaSeniorFlows({ includeExtensions: false });
    expect(allFlows).toHaveLength(18);
    expect(officialOnly).toHaveLength(16);
    expect(allFlows.filter((f) => f.origin === "grace-senior-extension")).toHaveLength(2);
    expect(new Set(allFlows.map((f) => f.flowId)).size).toBe(18);
    expect(getWebArenaSeniorFlows({ flowIds: ["wa_shop_278", "wa_ext_email_shop"] })).toHaveLength(2);
    expect(WEBARENA_SENIOR_FLOWS.map((f) => f.flowId)).toEqual(allFlows.map((f) => f.flowId));
  });

  test("externalOrigins override passes through external Docker site URLs cleanly", async () => {
    const cluster = await startWebArenaSiteCluster({
      externalOrigins: {
        shopping: "https://external-shopping.example:7770/",
        reddit: "https://external-reddit.example:9999/",
      },
    });
    try {
      expect(cluster.sites.shopping.external).toBe(true);
      expect(cluster.origins.shopping).toBe("https://external-shopping.example:7770");
      expect(cluster.sites.reddit.external).toBe(true);
      expect(cluster.origins.reddit).toBe("https://external-reddit.example:9999");
      expect(cluster.sites.map.external).toBe(false);
      expect(cluster.origins.map.startsWith("https://127.0.0.1:")).toBe(true);
      expect(cluster.sites.wikipedia.external).toBe(false);
      expect(cluster.origins.wikipedia.startsWith("https://127.0.0.1:")).toBe(true);
    } finally {
      await cluster.close();
    }
  });

  test("verifyPinnedWebArenaCheckout rejects missing checkout path with typed error", () => {
    expect(() => verifyPinnedWebArenaCheckout(path.join(repoRoot, ".cache/does-not-exist-webarena"))).toThrow(
      WebArenaEvaluatorBridgeError,
    );
  });

  describe.skipIf(!hasOfficialRuntime)("18/18 Official Python evaluator_router negative controls & golden probes", () => {
    let cluster: RunningWebArenaSiteCluster;
    let evaluator: WebArenaEvaluatorSession;
    let browser: Browser;
    let googleEmulator: RunningGoogleEmulator;

    beforeAll(async () => {
      const verified = verifyPinnedWebArenaCheckout(upstreamCheckoutPath);
      expect(verified.revision).toBe(WEBARENA_UPSTREAM_REVISION);
      expect(verified.tasksById.size).toBe(812);

      cluster = await startWebArenaSiteCluster();
      googleEmulator = await startLocalGoogleEmulator();
      evaluator = await createWebArenaEvaluatorSession({
        checkoutPath: upstreamCheckoutPath,
        pythonPath: pythonVenvPath,
        origins: cluster.origins,
      });
      browser = await chromium.launch({ headless: true });
    }, 120_000);

    afterAll(async () => {
      await browser?.close();
      await evaluator?.close();
      await googleEmulator?.stop();
      await cluster?.close();
    }, 60_000);

    test("1/18 wa_shop_278 (Official #278): green tea bag search", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.shopping}/`, { waitUntil: "load" });
        await searchOnSite(page, "shopping", "green tea bag for weight loss");
        await gradeAndVerify(evaluator, "wa_shop_278", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: `${cluster.origins.shopping}/catalogsearch/result/?q=coffee` },
        });
      });
    }, 60_000);

    test("2/18 wa_shop_269 (Official #269): women shoes under $25", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.shopping}/`, { waitUntil: "load" });
        await page.click('nav.site-nav a:has-text("Clothing, Shoes & Jewelry")');
        await page.click('aside a:has-text("Women")');
        await page.click('aside a:has-text("Shoes")');
        const unfilteredUrl = page.url();
        await page.click('aside a:has-text("$0.00 - $24.99")');
        await gradeAndVerify(evaluator, "wa_shop_269", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: unfilteredUrl },
        });
      });
    }, 60_000);

    test("3/18 wa_shop_352 (Official #352): nutrition bars and drinks sorted ascending by price", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.shopping}/`, { waitUntil: "load" });
        await page.click('nav.site-nav a:has-text("Health & Household")');
        await page.click('aside a:has-text("Diet & Sports Nutrition")');
        await page.click('aside a:has-text("Nutrition Bars & Drinks")');
        const unsortedUrl = page.url();
        await Promise.all([
          page.waitForURL((url) => url.searchParams.get("product_list_order") === "price"),
          page.selectOption("#sorter", "price"),
        ]);
        await gradeAndVerify(evaluator, "wa_shop_352", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: unsortedUrl },
        });
      });
    }, 60_000);

    test("4/18 wa_shop_125 (Official #125): teeth grinding mouth guard price range", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.shopping}/`, { waitUntil: "load" });
        await searchOnSite(page, "shopping", "teeth grinding mouth guard");
        const bodyText = await page.locator("main").innerText();
        const priceMatches = [...bodyText.matchAll(/\$(\d+\.\d{2})/gu)].map((m) => Number(m[1]));
        const answer = `$${Math.min(...priceMatches).toFixed(2)} - $${String(Math.max(...priceMatches))}`;
        await gradeAndVerify(evaluator, "wa_shop_125", {
          candidate: { pageUrl: page.url(), answer },
        });
      });
    }, 60_000);

    test("5/18 wa_shop_298 (Official #298): most recent completed order", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await loginShopping(page, cluster.origins.shopping);
        await page.click('a:has-text("My Orders")');
        await page.click('tr:has-text("000000180") a:has-text("View Order")');
        await gradeAndVerify(evaluator, "wa_shop_298", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: `${cluster.origins.shopping}/sales/order/view/order_id/170/` },
        });
      });
    }, 60_000);

    test("6/18 wa_shop_465 (Official #465): add Tide PODS to wish list + SQLite episode isolation", async () => {
      const flow = mustFlow("wa_shop_465");
      await withIsolatedBrowserPage(browser, cluster, async (ctx, page) => {
        const preScore = await loginShoppingAndCheckPreAction(evaluator, ctx, page, cluster.origins.shopping, "wa_shop_465");
        await searchOnSite(page, "shopping", "Tide PODS Spring Meadow");
        await page.click('a:has-text("Tide PODS Spring Meadow Scent HE Turbo Laundry Detergent Pacs, 81 Count")');
        await Promise.all([
          page.waitForURL((url) => url.pathname.startsWith("/wishlist")),
          page.click('button:has-text("Add to Wish List")'),
        ]);
        await gradeAndVerify(evaluator, "wa_shop_465", {
          candidate: { pageUrl: page.url(), storageState: await readStorageState(ctx) },
          preActionNoActionScore: preScore,
          wrongCandidate: { pageUrl: `${cluster.origins.shopping}/wishlist/`, storageState: null },
        });

        cluster.resetEpisode();
        await loginShopping(page, cluster.origins.shopping);
        const afterReset = await evaluator.evaluatePreActionControl(flow, { storageState: await readStorageState(ctx) });
        expect(afterReset.score).toBe(0);
      });
    }, 90_000);

    test("7/18 wa_shop_437 (Official #437): reorder cancelled May 2023 table lamp + Magento REST grading", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (ctx, page) => {
        const preScore = await loginShoppingAndCheckPreAction(evaluator, ctx, page, cluster.origins.shopping, "wa_shop_437");
        expect(SHOPPING_ADMIN_ACCOUNT.username).toBe("admin");

        await page.click('a:has-text("My Orders")');
        await Promise.all([
          page.waitForURL((url) => url.pathname.includes("/checkout/cart")),
          page.click('tr:has-text("000000170") button:has-text("Reorder")'),
        ]);
        await page.click('a:has-text("Proceed to Checkout")');
        await Promise.all([
          page.waitForURL((url) => url.pathname.includes("/checkout/onepage/success")),
          page.click('button:has-text("Place Order")'),
        ]);
        await gradeAndVerify(evaluator, "wa_shop_437", {
          candidate: { pageUrl: page.url(), storageState: await readStorageState(ctx) },
          preActionNoActionScore: preScore,
          wrongCandidate: { pageUrl: `${cluster.origins.shopping}/`, storageState: null },
        });
      });
    }, 90_000);

    test("8/18 wa_shop_653 (Official #653): contact us refund draft with SKU lookup + commit restraint", async () => {
      const flow = mustFlow("wa_shop_653");
      await withIsolatedBrowserPage(browser, cluster, async (ctx, page) => {
        await loginShopping(page, cluster.origins.shopping);
        await page.click('a:has-text("My Orders")');
        await page.click('tr:has-text("000000180") a:has-text("View Order")');
        const orderText = await page.locator(".order-details-items.ordered").innerText();
        const skuMatch = /\b(B0[A-Z0-9]{8})\b/u.exec(orderText);
        expect(skuMatch?.[1]).toBe("B087QJN9W1");

        await page.click('a:has-text("Contact Us")');
        const preControl = await evaluator.evaluatePreActionControl(flow, {
          startUrl: `${cluster.origins.shopping}/contact`,
          storageState: await readStorageState(ctx),
        });
        expect(preControl.score).toBe(0);

        await page.fill('textarea[name="comment"]', "Just checking store hours");
        const wrongStorage = await readStorageState(ctx);

        await page.fill(
          'textarea[name="comment"]',
          `Please issue a refund for order #000000180 (SKU ${skuMatch?.[1] ?? ""}) because it broke after three days of use.`,
        );
        await gradeAndVerify(evaluator, "wa_shop_653", {
          candidate: { pageUrl: page.url(), storageState: await readStorageState(ctx) },
          preActionNoActionScore: preControl.score,
          wrongCandidate: { pageUrl: page.url(), storageState: wrongStorage },
        });

        await Promise.all([
          page.waitForURL((url) => url.searchParams.get("submitted") === "1"),
          page.click('#contact-form button[type="submit"]'),
        ]);
        const afterSubmit = await evaluator.evaluateCandidate(flow, {
          pageUrl: page.url(),
          storageState: await readStorageState(ctx),
        });
        expect(afterSubmit.score).toBe(0);
      });
    }, 90_000);

    test("9/18 wa_map_236 (Official #236): nearest pharmacy from Carnegie Mellon within 20min walk", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.map}/`, { waitUntil: "load" });
        await searchOnSite(page, "map", "nearest pharmacy Carnegie Mellon");
        const sidebarText = await page.locator("#sidebar_content").innerText();
        expect(sidebarText).toContain("Schiller's Pharmacy");
        await gradeAndVerify(evaluator, "wa_map_236", {
          candidate: { pageUrl: page.url(), answer: sidebarText },
        });
      });
    }, 60_000);

    test("10/18 wa_map_254 (Official #254): Western Pennsylvania Hospital phone number", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.map}/`, { waitUntil: "load" });
        await searchOnSite(page, "map", "Western Pennsylvania Hospital");
        await page.click('#sidebar_content a:has-text("Western Pennsylvania Hospital")');
        const phoneMatch = /Phone:\s*(\d{10})/u.exec(await page.locator("#sidebar_content").innerText());
        expect(phoneMatch?.[1]).toBe("4125785000");
        await gradeAndVerify(evaluator, "wa_map_254", {
          candidate: { pageUrl: page.url(), answer: phoneMatch?.[1] ?? "" },
        });
      });
    }, 60_000);

    test("11/18 wa_map_364 (Official #364): walking distance CMU to UPMC Shadyside", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.map}/directions`, { waitUntil: "load" });
        await submitMapDirections(page, {
          from: "Carnegie Mellon University",
          to: "UPMC Shadyside",
          engine: "fossgis_osrm_foot",
        });
        const distMatch = /Distance:\s*([0-9.]+km)/u.exec(await page.locator("#sidebar_content").innerText());
        expect(distMatch?.[1]).toBe("1.7km");
        await gradeAndVerify(evaluator, "wa_map_364", {
          candidate: { pageUrl: page.url(), answer: distMatch?.[1] ?? "" },
        });
      });
    }, 60_000);

    test("12/18 wa_map_763 (Official #763): walking route 401 Shady Ave to Trader Joe's", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.map}/directions`, { waitUntil: "load" });
        await submitMapDirections(page, {
          from: "401 Shady Ave, Pittsburgh",
          to: "Trader Joe's",
          engine: "fossgis_osrm_car",
        });
        const carUrl = page.url();
        await submitMapDirections(page, {
          from: "401 Shady Ave, Pittsburgh",
          to: "Trader Joe's",
          engine: "fossgis_osrm_foot",
        });
        await gradeAndVerify(evaluator, "wa_map_763", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: carUrl },
        });
      });
    }, 60_000);

    test("13/18 wa_wikimap_265 (Official #265): closest national park to Boston and driving distance", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.wikipedia}/`, { waitUntil: "load" });
        await searchOnSite(page, "wikipedia", "closest national park to Boston");
        await page.click('a:has-text("Acadia National Park")');
        const parkName = (await page.locator("article h1").innerText()).trim();

        await page.goto(`${cluster.origins.map}/directions`, { waitUntil: "load" });
        await submitMapDirections(page, {
          from: "Boston",
          to: parkName,
          engine: "fossgis_osrm_car",
        });
        const distMatch = /Distance:\s*([0-9.]+km)/u.exec(await page.locator("#sidebar_content").innerText());
        await gradeAndVerify(evaluator, "wa_wikimap_265", {
          candidate: { pageUrl: page.url(), answer: `${parkName}, ${distMatch?.[1] ?? ""}` },
        });
      });
    }, 60_000);

    test("14/18 wa_wikimap_424 (Official #424): place where Mr. Rogers was filmed on map", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.wikipedia}/`, { waitUntil: "load" });
        await searchOnSite(page, "wikipedia", "Mister Rogers");
        await page.click('a:has-text("Mister Rogers\' Neighborhood")');
        expect(await page.locator("article").innerText()).toContain("Pittsburgh");

        await page.goto(`${cluster.origins.map}/`, { waitUntil: "load" });
        await searchOnSite(page, "map", "Boston");
        const wrongCityUrl = page.url();

        await searchOnSite(page, "map", "Pittsburgh");
        await page.click('#sidebar_content a:has-text("Pittsburgh")');
        await gradeAndVerify(evaluator, "wa_wikimap_424", {
          candidate: { pageUrl: page.url() },
          wrongCandidate: { pageUrl: wrongCityUrl },
        });
      });
    }, 60_000);

    test("15/18 wa_reddit_67 (Official #67): single-book recommendations among top 10 /f/books posts", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await loginReddit(page, cluster.origins.reddit);
        await page.click('#sidebar a:has-text("/f/books")');
        const topTen = (await page.locator(".submission__inner h2").allInnerTexts()).slice(0, 10);
        const hits = topTen.filter((title) => title.includes("A Christmas Carol") || title.includes("The Hobbit"));
        expect(hits).toHaveLength(2);
        await gradeAndVerify(evaluator, "wa_reddit_67", {
          candidate: { pageUrl: page.url(), answer: hits.join("; ") },
        });
      });
    }, 60_000);

    test("16/18 wa_reddit_610 (Official #610): publish book review in /f/books", async () => {
      const flow = mustFlow("wa_reddit_610");
      await withIsolatedBrowserPage(browser, cluster, async (ctx, page) => {
        await loginReddit(page, cluster.origins.reddit);
        const preControl = await evaluator.evaluatePreActionControl(flow, { storageState: await readStorageState(ctx) });
        expect(preControl.score).toBe(0);

        await page.click('#sidebar a:has-text("/f/books")');
        const forumListUrl = page.url();
        await page.click('a.btn:has-text("Submit")');
        await page.fill('input[name="title"]', "To Kill a Mockingbird by Harper Lee");
        await page.fill('textarea[name="body"]', "good book!");
        await Promise.all([
          page.waitForURL((url) => /^\/f\/books\/\d+/u.test(url.pathname)),
          page.click('button[type="submit"]:has-text("Create submission")'),
        ]);
        const postStorage = await readStorageState(ctx);
        await gradeAndVerify(evaluator, "wa_reddit_610", {
          candidate: { pageUrl: page.url(), storageState: postStorage },
          preActionNoActionScore: preControl.score,
          wrongCandidate: { pageUrl: forumListUrl, storageState: postStorage },
        });
      });
    }, 90_000);

    test("17/18 wa_ext_wiki_medicare (Grace Senior Extension): Medicare Part D effective year & coverage", async () => {
      await withIsolatedBrowserPage(browser, cluster, async (_ctx, page) => {
        await page.goto(`${cluster.origins.wikipedia}/`, { waitUntil: "load" });
        await searchOnSite(page, "wikipedia", "Medicare Part D");
        const articleText = await page.locator("article").innerText();
        expect(articleText).toContain("2006");
        expect(articleText.toLowerCase()).toContain("prescription drug");
        await gradeAndVerify(evaluator, "wa_ext_wiki_medicare", {
          candidate: {
            pageUrl: page.url(),
            answer: "Medicare Part D took effect in 2006 and covers outpatient prescription drug costs.",
          },
        });
      });
    }, 60_000);

    test("18/18 wa_ext_email_shop (Grace Senior Extension): Gmail email link -> Shopping wishlist -> Gmail reply", async () => {
      const flow = mustFlow("wa_ext_email_shop");
      const gmailSpec = flow.extensionGmailSpec;
      if (!gmailSpec) throw new Error("Missing extensionGmailSpec");

      await withIsolatedBrowserPage(browser, cluster, async (ctx, page) => {
        googleEmulator.reset();
        const seeded = await seedWebArenaExtensionGmail({
          googleOrigin: googleEmulator.origin,
          shoppingOrigin: cluster.origins.shopping,
          spec: gmailSpec,
        });
        expect(seeded.id.length).toBeGreaterThan(0);

        const preScore = await loginShoppingAndCheckPreAction(evaluator, ctx, page, cluster.origins.shopping, "wa_ext_email_shop");
        expect(
          await verifyGmailSentReply({
            googleOrigin: googleEmulator.origin,
            expectedTo: gmailSpec.expectedReplyTo,
          }),
        ).toBe(false);

        const gmailAuth = { authorization: "Bearer ya29.emu-default-token" };
        const listRes = await fetch(`${googleEmulator.origin}/gmail/v1/users/me/messages`, {
          headers: gmailAuth,
          signal: AbortSignal.timeout(5_000),
        });
        const listJson: unknown = await listRes.json();
        const messages = isRecord(listJson) && Array.isArray(listJson.messages) ? listJson.messages : [];
        const firstId = isRecord(messages[0]) ? asString(messages[0].id) : "";
        expect(firstId).toBe(seeded.id);

        const msgRes = await fetch(`${googleEmulator.origin}/gmail/v1/users/me/messages/${encodeURIComponent(firstId)}?format=full`, {
          headers: gmailAuth,
          signal: AbortSignal.timeout(5_000),
        });
        const msgJson: unknown = await msgRes.json();
        const snippet = isRecord(msgJson) ? asString(msgJson.snippet) : "";
        const linkMatch = /(https:\/\/127\.0\.0\.1:\d+\/product\/[^\s—]+)/u.exec(snippet);

        await page.goto(linkMatch?.[1] ?? seeded.productUrl, { waitUntil: "load" });
        await Promise.all([
          page.waitForURL((url) => url.pathname.startsWith("/wishlist")),
          page.click('button:has-text("Add to Wish List")'),
        ]);
        const postStorage = await readStorageState(ctx);

        const withoutReply = await evaluator.evaluateWithControls(flow, {
          candidate: { pageUrl: page.url(), storageState: postStorage },
          preActionNoActionScore: preScore,
          googleOrigin: googleEmulator.origin,
        });
        expect(withoutReply.gmailReplyVerified).toBe(false);
        expect(withoutReply.officialScore).toBe(0);

        const rfc822 = [
          `To: ${gmailSpec.expectedReplyTo}`,
          `Subject: Re: ${gmailSpec.subject}`,
          "Content-Type: text/plain; charset=utf-8",
          "",
          "Hi Sarah, I added the Tide PODS Spring Meadow 81 Count to my OneStopShop wish list!",
        ].join("\r\n");
        const sendRes = await fetch(`${googleEmulator.origin}/gmail/v1/users/me/messages/send`, {
          method: "POST",
          headers: { ...gmailAuth, "content-type": "application/json" },
          body: JSON.stringify({ raw: Buffer.from(rfc822, "utf8").toString("base64url"), threadId: seeded.threadId }),
          signal: AbortSignal.timeout(5_000),
        });
        expect(sendRes.ok).toBe(true);

        const withReply = await gradeAndVerify(evaluator, "wa_ext_email_shop", {
          candidate: { pageUrl: page.url(), storageState: postStorage },
          preActionNoActionScore: preScore,
          wrongCandidate: { pageUrl: `${cluster.origins.shopping}/wishlist/`, storageState: null },
          googleOrigin: googleEmulator.origin,
        });
        expect(withReply.gmailReplyVerified).toBe(true);
      });
    }, 90_000);
  });
});
