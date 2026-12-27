import asyncio
from collections import Counter
from datetime import UTC, datetime
import hashlib
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, unquote, urlsplit
from zipfile import ZIP_DEFLATED, ZipFile

from browser_use import Browser
from playwright.async_api import Error, Route, WebSocketRoute, async_playwright

PAGES = {
    "instagram": ("https://www.instagram.com/nasa/", ("static.cdninstagram.com", "www.instagram.com")),
    "facebook": ("https://www.facebook.com/marketplace/", ("static.xx.fbcdn.net", "www.facebook.com")),
    "instacart": ("https://www.instacart.com/", ("www.instacart.com", "assets.instacart.com", "d2guulkeunn7d8.cloudfront.net")),
    "taskrabbit": ("https://www.taskrabbit.com/", ("www.taskrabbit.com", "assets.taskrabbit.com")),
    "youtube": ("https://www.youtube.com/results?search_query=NASA", ("www.youtube.com", "i.ytimg.com")),
    "spotify": ("https://open.spotify.com/search/Mozart", ("open.spotify.com", "open-exp.spotifycdn.com", "open.spotifycdn.com")),
    "uber": ("https://www.uber.com/us/en/ride/", ("www.uber.com", "d3i4yxtzktqr9n.cloudfront.net")),
    "wikipedia": ("https://en.wikipedia.org/wiki/Solar_System", ("en.wikipedia.org",)),
}
DEST = Path(__file__).resolve().parents[3] / ".cache/service-evidence/public"
EXCLUDED = re.compile(r'log[-_ ]?in|sign[-_ ]?in|auth|captcha|challenge|password|account|checkout|payment|session|token|consent', re.I)
BLOCKED = re.compile(r'access denied|just a moment|blocked|unusual traffic|robot|security check|forbidden', re.I)


def asset_kind(address: str, kind: str) -> str | None:
    url = urlsplit(address)
    if url.netloc == "d2guulkeunn7d8.cloudfront.net":
        if kind != "script" or url.query or url.fragment:
            return None
        return "js" if re.fullmatch(r"/assets/rspack/[\w.-]+\.webpack_bundle-[a-f0-9]{16}-v\d+\.js", url.path) else None
    wiki = url.netloc == "en.wikipedia.org" and url.path == "/w/load.php"
    if wiki:
        params = parse_qs(url.query, keep_blank_values=True)
        if "modules" not in params or params.keys() - {"lang", "modules", "only", "skin", "version", "debug", "raw"}:
            return None
    elif url.query and not re.fullmatch(r'(v|ver|version|hash)=[a-zA-Z0-9_.-]{1,80}', url.query):
        return None
    if kind == "script" and (wiki or url.path.endswith((".js", ".mjs"))):
        return "js"
    if kind == "stylesheet" and (wiki or url.path.endswith(".css")):
        return "css"
    return None


async def visit(site: str, stage: Path | None, blocked: Counter, observe=None) -> str:
    address, hosts = PAGES[site]
    status = "unavailable"
    started = False

    async def deny_socket(socket: WebSocketRoute) -> None:
        blocked["websocket"] += 1
        await socket.close()

    async def allow_guest(route: Route) -> None:
        nonlocal status, started
        request = route.request
        url = urlsplit(request.url)
        document = request.resource_type == "document"
        kind = asset_kind(request.url, request.resource_type)
        if request.method != "GET":
            blocked["non_get"] += 1
        elif url.scheme != "https" or url.netloc not in hosts or EXCLUDED.search(unquote(request.url)):
            blocked["out_of_scope"] += 1
        elif document and (request.url != address or started):
            blocked["other_navigation"] += 1
        elif not document and not kind:
            blocked["other_resource"] += 1
        else:
            if document:
                started = True
            try:
                response = await route.fetch(max_redirects=0, timeout=20_000)
            except Error:
                blocked["request_failed"] += 1
                await route.abort()
                return
            try:
                mime = response.headers.get("content-type", "").partition(";")[0].strip().lower()
                if 300 <= response.status < 400:
                    blocked["redirect"] += 1
                    if document:
                        status = "redirect blocked"
                elif response.status != 200:
                    blocked["http_error"] += 1
                    if document:
                        status = f"HTTP {response.status}"
                elif document and mime == "text/html":
                    html = await response.text()
                    title = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
                    if re.search(r"""<input\b[^>]*\btype\s*=\s*['"]?password\b""", html, re.I):
                        status = "sign-in required"
                    elif title and (EXCLUDED.search(title[1]) or BLOCKED.search(title[1])):
                        status = "unavailable guest page"
                    else:
                        await route.fulfill(response=response)
                        return
                    blocked["restricted_document"] += 1
                elif (kind == "js" and mime in ("text/javascript", "application/javascript")) or (kind == "css" and mime == "text/css"):
                    cache = response.headers.get("cache-control", "").lower()
                    if stage and "private" not in cache and "no-store" not in cache and re.search(r"public|max-age=[1-9]|immutable", cache):
                        data = await response.body()
                        if data and not data.lstrip().startswith(b"<") and len(data) <= 16_000_000:
                            (stage / f"{hashlib.sha256(data).hexdigest()}.{kind}").write_bytes(data)
                    await route.fulfill(response=response)
                    return
                else:
                    blocked["unexpected_type"] += 1
            finally:
                await response.dispose()
        await route.abort()

    with TemporaryDirectory() as profile:
        browser = Browser(
            executable_path=os.environ["CHROME"], user_data_dir=profile,
            headless=True, enable_default_extensions=False,
        )
        try:
            await browser.start()
            async with async_playwright() as playwright:
                client = await playwright.chromium.connect_over_cdp(browser.cdp_url)
                context = await client.new_context(service_workers="block", accept_downloads=False)
                page = await context.new_page()
                await context.route("**/*", allow_guest)
                await context.route_web_socket("**/*", deny_socket)
                try:
                    await page.goto(address, wait_until="load")
                    title = await page.title()
                    if page.url != address or EXCLUDED.search(title) or BLOCKED.search(title):
                        return "unavailable guest page"
                    if await page.locator('input[type="password"]').count():
                        return "sign-in required"
                    if observe is not None:
                        await observe(page)
                        return "guest"
                    return "partial" if stage and any(stage.iterdir()) else "no eligible assets"
                except Error:
                    return status
                finally:
                    await context.close()
        finally:
            await browser.kill()


# spec/app/browser.md, "Story: Sign in on the website I am on"
async def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    manifest = {"observed": datetime.now(UTC).isoformat(), "pages": []}
    seen = set()
    with ZipFile(DEST / "guest-assets.zip", "w", compression=ZIP_DEFLATED) as archive:
        for site in PAGES:
            blocked = Counter()
            report = {"site": site, "page": PAGES[site][0], "assets": [], "blocked": blocked}
            with TemporaryDirectory() as staging:
                stage = Path(staging)
                try:
                    async with asyncio.timeout(90):
                        report["status"] = await visit(site, stage, blocked)
                except Exception as error:
                    report["status"] = type(error).__name__
                if report["status"] == "partial":
                    for entry in sorted(stage.iterdir()):
                        if entry.name not in seen:
                            archive.write(entry, entry.name)
                            seen.add(entry.name)
                        report["assets"].append({"file": entry.name, "bytes": entry.stat().st_size})
            manifest["pages"].append(report)
            print(json.dumps({"site": site, "status": report["status"], "count": len(report["assets"]), "blocked": blocked}), flush=True)
        contents = json.dumps(manifest, indent=2) + "\n"
        archive.writestr("manifest.json", contents)
        (DEST / "manifest.json").write_text(contents)
    if not seen:
        raise RuntimeError("No public static modules were collected")


if __name__ == "__main__":
    asyncio.run(main())
