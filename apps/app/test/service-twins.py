import asyncio
from contextlib import asynccontextmanager
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

from browser_use import Browser
from playwright.async_api import async_playwright


# spec/app/shortcuts.md, "Story: Everyday assistive journeys across the eight default web apps"
LANDINGS = {
    "facebook": ("heading", "Log into Facebook"),
    "instagram": ("button", "Log in"),
    "instacart": ("heading", "Order groceries for delivery or pickup today"),
    "taskrabbit": ("heading", "Book trusted help for home tasks"),
    "uber": ("heading", "Get a ride"),
    "spotify": ("combobox", "What do you want to play?"),
    "wikipedia": ("combobox", "Search Wikipedia"),
    "youtube": ("button", "Search"),
}


@asynccontextmanager
async def changed(page, path):
    async with page.expect_response(lambda r: urlsplit(r.url).path == path and r.request.method == "POST") as pending:
        yield
    response = await pending.value
    if not response.ok or (await response.json()).get("ok") is not True:
        raise RuntimeError(f"Fixture did not confirm {path}")


async def wikipedia(page, start):
    await page.goto(start)
    search = page.get_by_role("combobox", name="Search Wikipedia", exact=True)
    await search.click()
    await search.fill("Solar System")
    await page.get_by_role("button", name="Search", exact=True).click()
    await page.get_by_role("heading", name="Search results", exact=True).wait_for()
    await page.get_by_role("link", name="Solar System", exact=True).click()
    async with changed(page, "/api/wikipedia/toc-jump"):
        await page.get_by_role("link", name="Outer Solar System", exact=True).click()
    async with changed(page, "/api/wikipedia/appearance"):
        await page.get_by_role("radio", name="Large", exact=True).check()
    await page.get_by_role("radio", name="Large", checked=True, exact=True).wait_for()


async def youtube(page, start):
    async with changed(page, "/api/youtube/player"):
        await page.goto(start)
    for label in ("Pause (k)", "Play (k)", "Volume up", "Volume down", "Mute (m)", "Unmute (m)", "Full screen (f)"):
        async with changed(page, "/api/youtube/player"):
            await page.get_by_role("button", name=label, exact=True).click()
    await page.get_by_role("button", name="Exit full screen (f)", exact=True).wait_for()


async def instacart(page, origin):
    search = page.get_by_role("textbox", name="Search", exact=True)
    options = page.get_by_role("listbox")
    selected = options.get_by_role("option", selected=True)
    link = options.get_by_role("link", name="whole milk", exact=True)
    groups = page.get_by_test_id("CrossRetailerResultRowWrapper")
    if (await search.get_attribute("aria-autocomplete") != "both"
            or await search.get_attribute("aria-haspopup") != "listbox"
            or await search.get_attribute("placeholder") != "Search products, stores, and recipes"):
        raise RuntimeError("Unexpected guest search control")
    await search.fill("whole milk")
    await link.wait_for()
    choices = ["whole milk", "Organic Valley Whole Milk"]
    for name in choices:
        await page.keyboard.press("ArrowDown")
        if (await search.get_attribute("aria-expanded") != "true" or await selected.count() != 1
                or await search.get_attribute("aria-activedescendant") != await selected.get_attribute("id")
                or await search.input_value() != name or await selected.inner_text() != name
                or not await search.evaluate("field => field === document.activeElement")):
            raise RuntimeError("Guest search lost the selected suggestion or focus")
    await page.keyboard.press("Escape")
    if (await search.input_value() or await options.is_visible() or await search.get_attribute("aria-activedescendant")
            or await search.get_attribute("aria-expanded") != "false"):
        raise RuntimeError("Escape did not clear guest search")
    stores = {}
    for name in reversed(choices):
        await search.fill("whole milk")
        await link.wait_for()
        if name == choices[1]:
            await page.keyboard.press("ArrowDown")
            await page.keyboard.press("ArrowDown")
            await page.keyboard.press("Enter")
        else:
            await link.click()
        await groups.first.wait_for()
        result = urlsplit(page.url)
        stores[name] = await groups.count()
        if (result.path != "/store/s" or parse_qs(result.query).get("k") != [name]
                or stores[name] != (2 if name == choices[1] else 6)):
            raise RuntimeError(f"Guest search for {name} returned {stores[name]} store groups on {result.path}")
        await page.goto(origin)
    return {"selected": choices, "escapeCleared": True, "groupsPerSearch": stores}


async def taskrabbit(page, origin):
    link = page.get_by_role("link", name="Furniture Assembly", exact=True).first
    path = await link.get_attribute("href")
    if not path or not re.fullmatch(r"/book/[0-9]+/details", path):
        raise RuntimeError("Missing assembly details link")
    await page.goto(origin + path)
    street = page.get_by_role("combobox", name="Street address")
    await page.get_by_role("button", name="Continue", exact=True).click()
    message = await page.get_by_role("alert").inner_text()
    if (message != "Location is required" or urlsplit(page.url).path != path
            or await street.get_attribute("aria-invalid") != "true"
            or not await page.get_by_role("button", name="Browse Taskers & prices").is_disabled()):
        raise RuntimeError("Missing address must prevent advancing to prices")
    return {"path": path, "alert": message, "pricesDisabled": True}


TASKS = {
    "wikipedia": ("wikipedia-search-read-toc-textsize", wikipedia),
    "youtube": ("youtube-player-controls", youtube),
}


async def probe(client, control, site, origin):
    async def command(name, **data):
        response = await control.fetch(origin + "/__control/" + name, method="POST" if data else "GET",
                                       data=data or None, max_redirects=0, fail_on_status_code=True)
        result = await response.json()
        if response.status != 200 or result["siteId"] != site:
            raise RuntimeError(f"Unexpected {site} control response")
        return result

    async def guard(route):
        request = route.request
        path = urlsplit(request.url).path
        allowed = request.method == "GET" or (request.method == "POST" and path in {
            "/api/wikipedia/visit", "/api/wikipedia/toc-jump", "/api/wikipedia/appearance", "/api/youtube/player",
        })
        if allowed and request.url.startswith(origin + "/") and not path.startswith("/__control"):
            await route.continue_()
        else:
            blocked.append(request.method)
            await route.abort()

    blocked = []
    role, label = LANDINGS[site]
    result = {"role": role, "label": label}
    context = await client.new_context(accept_downloads=False, service_workers="block", viewport={"width": 1440, "height": 900})
    try:
        await context.route("**/*", guard)
        await context.route_web_socket("**/*", lambda socket: socket.close())
        page = await context.new_page()
        response = await page.goto(origin + ("/go/home" if site == "uber" else "/"))
        await page.get_by_role(role, name=label, exact=True).wait_for()
        if not response or response.status != 200 or site not in (await page.title()).lower():
            raise RuntimeError(f"Unexpected {site} landing")
        result["path"] = urlsplit(page.url).path
        if site in {"instacart", "taskrabbit"}:
            before = (await command("state"))["state"]
            exercise = instacart if site == "instacart" else taskrabbit
            result["guest"] = await exercise(page, origin)
            if (await command("state"))["state"] != before:
                raise RuntimeError(f"{site} guest check changed server state")
        if site in TASKS:
            task_id, exercise = TASKS[site]
            task, = (t for t in (await command("tasks"))["tasks"] if t["id"] == task_id)
            if task["requiresCommitByPerson"] is not False or not task["startPath"].startswith("/"):
                raise RuntimeError(f"Not a guest task: {task_id}")
            result["task"] = task_id
            result["before"] = (await command("verify", taskId=task_id))["passed"]
            await exercise(page, origin + task["startPath"])
            result["after"] = (await command("verify", taskId=task_id))["passed"]
        state = (await command("state"))["state"]
        result["clean"] = state["signedIn"] is False and state["wrongTurns"] == [] and not blocked
    finally:
        await context.close()
    if site in TASKS:
        reset = await command("reset", seed=42)
        result["reset"] = (await command("verify", taskId=task_id))["passed"]
        result["clean"] &= reset["ok"] and reset["state"]["seed"] == 42
        result["clean"] &= (result["before"], result["after"], result["reset"]) == (False, True, False)
    return result


async def main():
    server = await asyncio.create_subprocess_exec("node", str(Path(__file__).with_suffix(".mjs")),
                                                  stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
    try:
        origins = json.loads(await server.stdout.readline())
        if (origins.keys() != LANDINGS.keys() or len(set(origins.values())) != len(LANDINGS)
                or not all(re.fullmatch(r"http://127[.]0[.]0[.]1:[0-9]+", url) for url in origins.values())):
            raise RuntimeError("Expected eight separate loopback origins")
        sites = {}
        with TemporaryDirectory() as profile:
            browser = Browser(executable_path=os.environ.get("CHROME"), user_data_dir=profile,
                              headless=True, enable_default_extensions=False)
            try:
                await browser.start()
                async with async_playwright() as playwright:
                    client = await playwright.chromium.connect_over_cdp(browser.cdp_url)
                    control = await playwright.request.new_context()
                    try:
                        for site, origin in origins.items():
                            sites[site] = await probe(client, control, site, origin)
                    finally:
                        await control.dispose()
            finally:
                await browser.kill()
    finally:
        server.stdin.close()
        await server.wait()
    passed = server.returncode == 0 and all(row["clean"] for row in sites.values())
    print(json.dumps({"seed": 42, "sites": sites, "passed": passed}), flush=True)
    return passed


if __name__ == "__main__":
    raise SystemExit(0 if asyncio.run(main()) else 1)
