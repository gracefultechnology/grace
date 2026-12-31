import asyncio
from collections import Counter
from datetime import UTC, datetime
import json
import os
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory, mkdtemp
from urllib.parse import urljoin, urlsplit

from browser_use import Browser
from playwright.async_api import Error, TimeoutError as BrowserTimeout, async_playwright

GUEST = runpy.run_path(str(Path(__file__).with_name("service-guest-controls.py")))
PUBLIC = GUEST["PUBLIC"]
STEPS = {
    "taskrabbit": ("Furniture Assembly", "guest/furniture-assembly",
                   ["Describe your task", "Your task location", "Street address", "Unit or apt #",
                    "Continue", "Your Items", "Choose date & time", "Confirm details", "Browse Taskers & prices"]),
    "uber": ("Request a ride", "guest",
             ["Pickup now", "pickup location input", "destination location input", "See prices"]),
}


async def inspect(page, labels):
    try:
        await page.get_by_text(labels[-1], exact=True).filter(visible=True).first.wait_for(state="visible", timeout=7_000)
    except BrowserTimeout:
        pass
    return await GUEST["controls"](page, labels)


async def observe(playwright, site, steps):
    address = PUBLIC["PAGES"][site][0]
    blocked = Counter()
    hosts = {urlsplit(address).hostname}
    if site == "uber":
        hosts.add("m.uber.com")

    def eligible(url):
        parts = urlsplit(url)
        return (parts.scheme == "https" and parts.netloc in hosts
                and not PUBLIC["EXCLUDED"].search(url))

    async def guard(route):
        request = route.request
        if request.is_navigation_request() and (
                request.method != "GET" or not eligible(request.url)):
            blocked["outside_guest_navigation"] += 1
            await route.abort()
        else:
            await route.continue_()

    with TemporaryDirectory() as profile:
        browser = Browser(executable_path=os.environ["CHROME"], user_data_dir=profile,
                          headless=True, enable_default_extensions=False)
        try:
            await browser.start()
            client = await playwright.chromium.connect_over_cdp(browser.cdp_url)
            context = await client.new_context(accept_downloads=False, service_workers="block")
            try:
                await context.route("**/*", guard)
                page = await context.new_page()
                for name, step in steps.items():
                    blocked = Counter()
                    step["blocked"] = blocked
                    if name != site and site == "uber":
                        pickup = page.get_by_role("combobox", name="pickup location input", exact=True)
                        if await pickup.filter(visible=True).count():
                            step["inline"] = True
                    if name != site and not step.get("inline"):
                        link = page.get_by_role("link", name=step["link"], exact=True).filter(visible=True).first
                        if site == "uber" and not await link.is_visible():
                            step["link"] = "See prices"
                            link = page.get_by_role("link", name=step["link"], exact=True).filter(visible=True).first
                        if not await link.is_visible():
                            step["status"] = "link unavailable"
                            break
                        href = await link.get_attribute("href")
                        destination = urljoin(page.url, href or "")
                        if not href or destination == page.url or not eligible(destination):
                            step["status"] = "no guest destination"
                            break
                        address = destination
                    try:
                        if not step.get("inline"):
                            response = await page.goto(address, wait_until="domcontentloaded", timeout=25_000)
                            if not response or response.status != 200:
                                step["status"] = f"HTTP {response.status}" if response else "unavailable"
                                break
                        if not eligible(page.url) or await page.locator('input[type="password"]').count():
                            step["status"] = "sign-in or non-guest page"
                            break
                        observed = await inspect(page, step["labels"])
                        title = await page.title()
                        if (not eligible(page.url) or PUBLIC["EXCLUDED"].search(title)
                                or PUBLIC["BLOCKED"].search(title) or await page.locator('input[type="password"]').count()):
                            step["status"] = "unavailable guest page"
                            break
                        location = urlsplit(page.url)
                        step.update(status="guest", observed=observed,
                                    page=location._replace(query="", fragment="").geturl())
                    except Error as error:
                        step["status"] = type(error).__name__
                        break
            finally:
                await context.close()
        finally:
            await browser.kill()


# spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
async def main():
    report = {"observed": datetime.now(UTC).isoformat(), "sites": {}}
    async with async_playwright() as playwright:
        local = await playwright.chromium.launch(executable_path=os.environ["CHROME"])
        try:
            for site, (task, suffix, labels) in GUEST["CASES"].items():
                steps = {site: {"labels": labels[:1] + labels[-1:] if site == "uber" else labels, "suffix": suffix}}
                if site in STEPS:
                    link, path, fields = STEPS[site]
                    steps[site + "-form"] = {"labels": fields, "path": path, "link": link}
                try:
                    async with asyncio.timeout(100):
                        await observe(playwright, site, steps)
                except (Error, TimeoutError) as error:
                    current = next((step for step in steps.values() if "status" not in step), steps[site])
                    current["status"] = type(error).__name__
                for name, step in steps.items():
                    simulated = await GUEST["simulated"](local, task, step.get("suffix", ""), step["labels"],
                                                         path=step.get("path"))
                    entry = GUEST["comparison"](step.get("status", "not reached"), step.get("observed", {}),
                                                simulated, step.get("page", PUBLIC["PAGES"][site][0]),
                                                step.get("blocked", {}))
                    if "link" in step:
                        entry["via"] = "form on landing page" if step.get("inline") else step["link"]
                    report["sites"][name] = entry
        finally:
            await local.close()
    report["passed"] = all(value == "matched" for entry in report["sites"].values()
                           for value in entry["checks"].values())
    folder = PUBLIC["DEST"].parent
    folder.mkdir(parents=True, exist_ok=True)
    path = Path(mkdtemp(prefix="guest-journeys-", dir=folder)) / "report.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report), flush=True)
    return report["passed"]


if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
