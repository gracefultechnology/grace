import asyncio
from collections import Counter
from datetime import UTC, datetime
import json
import os
from pathlib import Path
import re
import runpy
from tempfile import mkdtemp
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

PUBLIC = runpy.run_path(str(Path(__file__).with_name("service-public-assets.py")))
CASES = {
    "taskrabbit": ("taskrabbit-review", "", ["Furniture Assembly"]),
    "youtube": ("youtube-play", "?q=night+sky", ["Search or ask a question", "Subscribe"]),
    "spotify": ("spotify-play", "?q=paper+planes", ["What do you want to play?", "Top result"]),
    "uber": ("uber-review", "", ["Request a ride", "Pickup now", "pickup location input",
                                    "destination location input", "See prices"]),
}


async def controls(page, labels):
    result = {}
    for label in labels:
        roles = []
        for role in ("button", "link", "heading", "combobox", "textbox", "searchbox", "region"):
            candidates = page.get_by_role(role, name=label, exact=True).filter(visible=True)
            if await candidates.count():
                roles.append(role)
                if role == "button" and await candidates.first.is_disabled():
                    roles.append("disabled")
        if await page.get_by_placeholder(label, exact=True).filter(visible=True).count():
            roles.append("placeholder")
        if await page.get_by_text(label, exact=True).filter(visible=True).count():
            roles.append("text")
        result[label] = roles
    return result


async def simulated(browser, task, suffix, labels, *, path=None):
    process = await asyncio.create_subprocess_exec(
        "node", str(Path(__file__).with_name("service-preview.ts")), task,
        stdout=asyncio.subprocess.PIPE,
    )
    try:
        address = (await process.stdout.readline()).decode().strip()
        if not re.fullmatch(r"http://127\.0\.0\.1:\d+/", address):
            raise RuntimeError("Expected the local guest preview")
        context = await browser.new_context(service_workers="block", accept_downloads=False)
        try:
            async def local_only(route):
                if route.request.method == "GET" and route.request.url.startswith(address):
                    await route.continue_()
                else:
                    await route.abort()

            await context.route("**/*", local_only)
            await context.route_web_socket("**/*", lambda socket: socket.close())
            page = await context.new_page()
            path = path or ("us/en/ride/" if task == "uber-review" else "guest")
            response = await page.goto(address + path + suffix)
            if response.status != 200 or urlsplit(page.url).path != "/" + path:
                raise RuntimeError("Missing local guest controls")
            await page.get_by_text("Grace simulation · Guest", exact=True).wait_for()
            return await controls(page, labels)
        finally:
            await context.close()
    finally:
        if process.returncode is None:
            process.terminate()
        await process.wait()


# spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
async def compare(browser, site, task, suffix, labels):
    local = await simulated(browser, task, suffix, labels)
    observed = {}
    blocked = Counter()

    async def inspect(page):
        observed.update(await controls(page, labels))

    try:
        async with asyncio.timeout(90):
            status = await PUBLIC["visit"](site, None, blocked, inspect)
    except Exception as error:
        status = type(error).__name__
    return comparison(status, observed, local, PUBLIC["PAGES"][site][0], blocked)


def comparison(status, observed, local, address, blocked):
    checks = {}
    for label in local:
        live = observed.get(label)
        if status != "guest" or not live:
            checks[label] = "unobserved"
        elif not local[label]:
            checks[label] = "missing locally"
        elif set(live) != set(local[label]):
            checks[label] = "different roles or labels"
        else:
            checks[label] = "matched"
    return {"page": address, "status": status, "checks": checks,
            "public": observed, "local": local, "blocked": blocked}


async def main():
    report = {"observed": datetime.now(UTC).isoformat(), "sites": {}}
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=os.environ["CHROME"])
        try:
            for site, case in CASES.items():
                report["sites"][site] = await compare(browser, site, *case)
        finally:
            await browser.close()
    report["passed"] = all(v == "matched" for result in report["sites"].values() for v in result["checks"].values())
    folder = PUBLIC["DEST"].parent
    folder.mkdir(parents=True, exist_ok=True)
    path = Path(mkdtemp(prefix="guest-controls-", dir=folder)) / "report.json"
    path.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report), flush=True)
    return report["passed"]


if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
