// spec/app/browserControls.md, "Story: Offer one clear contextual toolbar action for login assist or Home shortcuts"
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { activeTab, finishPageLoad, initial as initialBrowser, navigate as navigateBrowser } from "../gen/app__browser.ts";
import { initial as initialShortcuts } from "../gen/app__shortcuts.ts";
import { computeBrowserToolbarState } from "../src/shortcuts.vibe";
import { it, expect } from "vitest";

function toolbar(url: string, binding?: string, secure = true) {
  const nav = navigateBrowser(initialBrowser, url);
  const tab = activeTab(finishPageLoad(nav, nav.selected, activeTab(nav).loadVersion, "Loaded", secure, url));
  return computeBrowserToolbarState({
    tab,
    shortcuts: initialShortcuts,
    loginVisible: binding !== undefined,
    loginOrigin: binding ?? "",
  });
}

it("offers Add to Home for a new domain", () => {
  expect(toolbar("https://weather.example/").action).toBe("AddToHomePill");
});
it("keeps the toolbar clear for another page on the saved origin", () => {
  expect(toolbar("https://www.youtube.com/feed").action).toBe("NoToolbarAction");
});
it("does not offer a second shortcut for the same domain", () => {
  expect(toolbar("https://music.youtube.com/").action).toBe("NoToolbarAction");
});
it("offers a saved login on its approved origin", () => {
  expect(toolbar("https://shop.example/signin", "https://shop.example").action).toBe("FillSavedLoginPill");
});
it("keeps a different site's login out of the toolbar", () => {
  expect(toolbar("https://weather.example/signin", "https://shop.example").action).toBe("OpenPasswordsPill");
});
it("keeps a login on a different port out of the toolbar", () => {
  expect(toolbar("https://shop.example:9443/signin", "https://shop.example").action).toBe("OpenPasswordsPill");
});
it("separates independent tenants on a private suffix", () => {
  expect(toolbar("https://second.github.io/signin", "https://first.github.io").action).toBe("OpenPasswordsPill");
});
it("does not infer a login grant for an unlisted subdomain", () => {
  expect(toolbar("https://blog.shop.example/signin", "https://shop.example").action).toBe("OpenPasswordsPill");
});

it("drops the login hint until the current secure load is verified", () => {
  for (const url of ["https://shop.example/signin", "http://shop.example/signin"]) {
    const state = toolbar(url, new URL(url).origin, false);
    expect(state.action).toBe("NoToolbarAction");
    expect(state.savedLoginLabel).toBeUndefined();
  }
});
it("does not advertise a matching login for an address containing credentials", () => {
  const state = toolbar("https://member:secret@shop.example/signin", "https://shop.example");
  expect(state.action).toBe("NoToolbarAction");
  expect(state.savedLoginLabel).toBeUndefined();
});
it("keeps the entire approved host and nonstandard port in the login hint", () => {
  const state = toolbar("https://www.shop.example:9443/signin", "https://www.shop.example:9443");
  expect(state.action).toBe("FillSavedLoginPill");
  expect(state.savedLoginLabel).toBe("www.shop.example:9443");
});
it("keeps cross-origin login hints off sibling and lookalike websites", () => {
  for (const url of ["https://shop.example/", "https://shop.example.test/", "https://other.shop.example/"]) {
    const state = toolbar(url, "https://www.shop.example");
    expect(state.action).toBe("OpenPasswordsPill");
    expect(state.savedLoginLabel).toBeUndefined();
  }
});
it("offers no shortcut for credentials in a callback link", () => {
  for (const tail of ["?code=sensitive", "#access_token=sensitive", "#/auth?refreshToken=sensitive", "?%74oken=sensitive", "?continue=%2Flogin%3Fsession_id%3Dsensitive", "?card_number=4111111111111111"]) {
    expect(toolbar("https://shop.example/callback" + tail).action).toBe("NoToolbarAction");
  }
  expect(toolbar("https://shop.example/search?q=flowers#results").action).toBe("AddToHomePill");
});

// spec/app/browser.md, "Story: Browse and return to the page I left"
it("the tablet can parse addresses before startup on WebViews without URL.parse", async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const script = readFileSync(new URL("../public/webview-url.js", import.meta.url), "utf8");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    expect(html).toMatch(/<script src="\/webview-url\.js"><\/script>[\s\S]*<script type="module" src="\/src\/main\.tsx">/u);
    await page.evaluate(() => { Reflect.deleteProperty(URL, "parse"); });
    await page.addScriptTag({ content: script });
    expect(await page.evaluate(() => URL.parse("../news", "https://weather.example/us/today")?.href)).toBe("https://weather.example/news");
    expect(await page.evaluate(() => URL.parse("bad address"))).toBeNull();
    expect(await page.evaluate(() => URL.parse("https://www.example.org:443/pay")?.origin)).toBe("https://www.example.org");
  } finally {
    await browser.close();
  }
});
