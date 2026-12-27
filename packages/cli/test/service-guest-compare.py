import asyncio
from collections import Counter
from datetime import UTC, datetime
import json
import logging
import os
from pathlib import Path
import re
import runpy
import secrets
from tempfile import TemporaryDirectory, mkdtemp
from urllib.parse import parse_qs, unquote, urljoin, urlsplit

from browser_use import Browser
from playwright.async_api import Error, Route, WebSocketRoute, async_playwright

WIKI = runpy.run_path(str(Path(__file__).with_name("mediawiki-browser-use.py")))
PUBLIC = "https://en.wikipedia.org"
BIO = "Fred Rogers"
SERIES = "Mister Rogers' Neighborhood"
HISTORY = SERIES + ": Revision history"
CHECKS = (
    "biography_path", "biography_heading", "series_link", "series_path", "series_heading",
    "history_link", "history_path", "history_heading", "revision_list",
    "search_input", "search_form", "search_query", "search_landing",
)


def normalize(text: str) -> str:
    return " ".join(text.replace("_", " ").replace("’", "'").split())


def destination(url: str, origin: str) -> str | None:
    address = urlsplit(url)
    if f"{address.scheme}://{address.netloc}" != origin or address.fragment:
        return None
    script = "/w/index.php" if origin == PUBLIC else "/index.php"
    prefix = "/wiki/" if origin == PUBLIC else "/index.php/"
    params = parse_qs(address.query, keep_blank_values=True)
    if address.path == script:
        titles = params.pop("title", [])
        if len(titles) > 1:
            return None
        title = normalize(titles[0]) if titles else ""
    elif address.path.startswith(prefix):
        title = normalize(unquote(address.path.removeprefix(prefix)))
    else:
        return None
    if title == SERIES and params == {"action": ["history"]}:
        return HISTORY
    if title in ("", "Special:Search") and params.get("search") == [BIO] and not (
        params.keys() - {"search", "go", "ns0", "fulltext"}
    ):
        return "search"
    return title if title in (BIO, SERIES) and not params else None


class Guest:
    def __init__(self, origin: str):
        self.origin = origin
        self.expected = BIO
        self.blocked = Counter()
        self.checks = dict.fromkeys(CHECKS, "missing")
        self.errors = []

    def check(self, name: str, correct: bool) -> bool:
        self.checks[name] = "verified" if correct else "failed"
        return correct

    async def deny_socket(self, socket: WebSocketRoute) -> None:
        self.blocked["websocket"] += 1
        await socket.close()

    async def route(self, route: Route) -> None:
        request = route.request
        url = urlsplit(request.url)
        document = request.resource_type == "document"
        target = destination(request.url, self.origin)
        modules = "/w/load.php" if self.origin == PUBLIC else "/load.php"
        params = parse_qs(url.query, keep_blank_values=True)
        if request.method != "GET":
            self.blocked["non_get"] += 1
        elif f"{url.scheme}://{url.netloc}" != self.origin:
            self.blocked["other_origin"] += 1
        elif document and (not target or target != self.expected and (self.expected, target) != ("search", BIO)):
            self.blocked["other_navigation"] += 1
        elif not document and (
            request.resource_type not in ("stylesheet", "script") or url.path != modules or
            "modules" not in params or params.keys() - {"modules", "lang", "only", "skin", "version", "debug", "raw"}
        ):
            self.blocked["other_resource"] += 1
        else:
            try:
                response = await route.fetch(max_redirects=0, timeout=20_000)
            except Error:
                self.blocked["request_error"] += 1
                await route.abort()
                return
            try:
                mime = response.headers.get("content-type", "").partition(";")[0].lower()
                redirect = urljoin(request.url, response.headers.get("location", ""))
                if response.status in (301, 302, 303, 307, 308) and target == "search" and (
                    destination(redirect, self.origin) == BIO
                ):
                    await route.fulfill(status=response.status, headers={"location": redirect})
                    return
                if response.status != 200:
                    self.blocked[f"http_{response.status}"] += 1
                elif (document and mime == "text/html") or (not document and mime in (
                    "text/css", "text/javascript", "application/javascript",
                )):
                    await route.fulfill(response=response)
                    return
                else:
                    self.blocked["unexpected_type"] += 1
            finally:
                await response.dispose()
        await route.abort()

    async def article(self, page, key: str, title: str) -> bool:
        if not self.check(key + "_path", destination(page.url, self.origin) == title):
            return False
        if await page.locator('input[type=password], #wpLoginAttempt, #captcha').count():
            self.errors.append("restricted_page")
            return False
        heading = page.locator("#firstHeading")
        if not await heading.is_visible():
            return False
        text = normalize(await heading.inner_text())
        return self.check(key + "_heading", text == title or (
            title == HISTORY and text == f'Revision history of "{SERIES}"'
        ))

    async def follow(self, page, actor, selector: str, label: str, key: str, title: str) -> bool:
        links = page.locator(selector)
        for index, link in enumerate(await links.all()):
            if not await link.is_visible() or normalize(await link.inner_text()) != label:
                continue
            address = urljoin(page.url, await link.get_attribute("href") or "")
            if not self.check(key + "_link", destination(address, self.origin) == title):
                return False
            self.expected = title
            controls = await actor.get_elements_by_css_selector(selector)
            if len(controls) != await links.count():
                self.errors.append("changed_controls")
                return False
            self.checks[key + "_path"] = "failed"
            await controls[index].click()
            await page.wait_for_url(lambda url: destination(url, self.origin) == title, wait_until="load")
            return await self.article(page, key, title)
        return False

    async def search(self, page) -> None:
        field = page.locator('input[name="search"]:visible')
        await field.wait_for()
        if not self.check("search_input", await field.is_editable() and
                          "search" in (await field.get_attribute("aria-label") or
                                       await field.get_attribute("placeholder") or "").lower()):
            return
        search_form = """input => {
            const form = input.form;
            if (!form || form.method !== 'get' || input.name !== 'search') return false;
            const action = new URL(form.action);
            const paths = location.hostname === 'en.wikipedia.org'
                ? ['/w/index.php', '/wiki/Special:Search'] : ['/index.php', '/index.php/Special:Search'];
            return action.origin === location.origin && !action.search && !action.hash && paths.includes(action.pathname);
        }"""
        if not self.check("search_form", await field.evaluate(search_form)):
            return
        await field.fill(BIO)
        if not self.check("search_query", await field.input_value() == BIO):
            return
        if not self.check("search_form", await field.evaluate(search_form)):
            return
        self.expected = "search"
        self.checks["search_landing"] = "failed"
        await field.press("Enter")
        await page.wait_for_url(lambda url: destination(url, self.origin) == BIO, wait_until="load")
        self.check("search_landing", await page.locator("#firstHeading").is_visible() and
                   normalize(await page.locator("#firstHeading").inner_text()) == BIO and
                   not await page.locator("input[type=password], #wpLoginAttempt, #captcha").count())

    # spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
    async def visit(self) -> None:
        with TemporaryDirectory() as profile:
            browser = Browser(executable_path=os.environ["CHROME"], user_data_dir=profile,
                              headless=True, enable_default_extensions=False)
            try:
                await browser.start()
                actor = await browser.must_get_current_page()
                async with async_playwright() as playwright:
                    client = await playwright.chromium.connect_over_cdp(browser.cdp_url)
                    context, = client.contexts
                    page, = context.pages
                    await context.route("**/*", self.route)
                    await context.route_web_socket("**/*", self.deny_socket)
                    page.set_default_timeout(15_000)
                    await page.set_viewport_size({"width": 1440, "height": 1000})
                    start = "/wiki/Fred_Rogers" if self.origin == PUBLIC else "/index.php?title=Fred_Rogers"
                    self.checks["biography_path"] = "failed"
                    await page.goto(self.origin + start, wait_until="load")
                    if await actor.get_url() != page.url:
                        self.errors.append("browser_tab_mismatch")
                        return
                    if not await self.article(page, "biography", BIO):
                        return
                    if not await self.follow(page, actor, '#mw-content-text a[href*="Mister_Rogers"]',
                                             SERIES, "series", SERIES):
                        return
                    if not await self.follow(page, actor, "#ca-history a", "View history", "history", HISTORY):
                        return
                    if await page.locator("#pagehistory").is_visible():
                        self.check("revision_list", await page.locator("#pagehistory li").first.is_visible())
                    await self.search(page)
            finally:
                await browser.kill()

    async def run(self) -> None:
        try:
            async with asyncio.timeout(110):
                await self.visit()
        except Exception as error:
            self.errors.append(type(error).__name__)

    def report(self) -> dict:
        return {"checks": self.checks, "errors": self.errors, "blocked": self.blocked}


async def main() -> bool:
    live = Guest(PUBLIC)
    await live.run()
    local = Guest("")
    docker = WIKI["docker"]
    try:
        container = docker("run", "-d", "--rm", "--publish", "127.0.0.1::80",
                           "--tmpfs", "/var/www/data:uid=33,gid=33,size=192m", WIKI["IMAGE"])
        try:
            address = docker("port", container, "80/tcp")
            if not re.fullmatch(r"127\.0\.0\.1:\d+", address):
                raise RuntimeError("Expected one loopback port")
            local.origin = "http://" + address
            WIKI["provision"](container, local.origin, secrets.token_urlsafe(24))
            await local.run()
        finally:
            docker("rm", "-f", container)
    except Exception as error:
        local.errors.append(type(error).__name__)
    report = {
        "observed": datetime.now(UTC).isoformat(), "mode": "guest", "image": WIKI["IMAGE"],
        "public": live.report(), "local": local.report(),
        "verified": [], "failed": [], "missing": [], "local_only": [],
    }
    for name in CHECKS:
        pair = live.checks[name], local.checks[name]
        if "failed" in pair:
            report["failed"].append(name)
        elif pair == ("verified", "verified"):
            report["verified"].append(name)
        elif pair == ("missing", "verified"):
            report["local_only"].append(name)
        else:
            report["missing"].append(name)
    report["passed"] = len(report["verified"]) == len(CHECKS) and not live.errors and not local.errors
    root = WIKI["ROOT"]
    evidence = root / ".cache/service-evidence"
    evidence.mkdir(parents=True, exist_ok=True)
    path = Path(mkdtemp(prefix="guest-compare-", dir=evidence)) / "report.json"
    report["evidence"] = str(path.relative_to(root))
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report), flush=True)
    return report["passed"]


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    raise SystemExit(0 if asyncio.run(main()) else 1)
