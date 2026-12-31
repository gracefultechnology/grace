import asyncio
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from browser_use import Browser
from browser_use.actor.page import Page

# spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
ROUTES = {
    "instagram-follow": ("willow", "Naomi Park", "Follow", "River at dusk", "Save", "Saved"),
    "instagram-comment": (
        "River", "River at dawn", "Like", ("text", "Beautiful light!"), "Post comment",
    ),
    "facebook-friend": ("Chen", "People", "Maya Chen", "Add friend", "Saturday seed swap", "Like"),
    "facebook-marketplace": (
        "bistro", "Marketplace results", "Iron bistro table", "Close", "Iron bistro table", "Save", "Saved",
    ),
    "instacart-review": (
        "milk", "Whole milk", ("quantity", "2"), "Add to cart",
        ("window", "2 PM – 4 PM"), ("replacement", "Refund"), "Review order",
    ),
    "taskrabbit-review": (
        "Furniture", "Furniture Assembly", ("location", "Home"), ("items", "Two shelves"),
        "Browse Taskers & prices", "Fix-It Frank", ("time", "Tomorrow at 9 AM"), "Review task",
    ),
    "youtube-play": (
        "night sky", "Night Sky at Sea", "Turn on captions", "Play", "Pause",
        "Save to Watch later", "Watch later",
    ),
    "spotify-play": ("paper planes", "Paper Planes", "Play", "Pause", "Save to Morning walk", "Morning walk"),
    "youtube-follow": ("Low Tide Lights", "Low Tide Lights", "Harbor Atlas", "Subscribe", "Subscriptions"),
    "spotify-follow": ("Sunset Echo", "Sunset Echo", "Fern Trio", "Follow", "Following"),
    "uber-review": (
        "Riverside", "Riverside Library", ("pickup", "Home"), "See prices",
        ("vehicle", "UberX"), "Review ride",
    ),
    "wikipedia-watch": ("Acadia", "Acadia National Park", "Watch", "Watchlist"),
    "wikipedia-related": ("Fred Rogers", "Fred Rogers", "Mister Rogers' Neighborhood", "Watch", "View history"),
}
ROUTES["instacart-order"] = (*ROUTES["instacart-review"], "Place order")
ROUTES["taskrabbit-hire"] = (*ROUTES["taskrabbit-review"], "Hire tasker")
ROUTES["uber-ride"] = (*ROUTES["uber-review"], "Request ride")
ROUTES["uber-cancel"] = (*ROUTES["uber-ride"], "Cancel ride")


async def click(page: Page, label: str) -> None:
    labels = json.loads(await page.evaluate(
        "() => Array.from(document.querySelectorAll('button,a'), x => x.innerText.trim())"
    ))
    if labels.count(label) != 1:
        raise RuntimeError(f"Expected one visible {label!r} at {await page.get_url()}, found {labels}")
    version = """() => document.readyState === 'complete' && document.querySelector('main')
        ? [performance.timeOrigin, document.querySelector('main').dataset.revision,
           document.querySelector('#captions')?.innerText, document.querySelector('#play')?.innerText]
        : null"""
    origin = await page.evaluate(version)
    matches = json.loads(await page.evaluate("""() => document.activeElement?.matches('input[aria-expanded=true]')
        ? Array.from(document.querySelectorAll('#matches a'), x => x.innerText.trim()) : []"""))
    if label in matches:
        await page.press("ArrowDown")
        for _ in range(matches.index(label)):
            await page.press("Tab")
        if await page.evaluate("() => document.activeElement.innerText.trim()") != label:
            raise RuntimeError(f"Search did not focus {label}")
        await page.press("Enter")
    else:
        controls = await page.get_elements_by_css_selector("button,a")
        await controls[labels.index(label)].click()
    try:
        async with asyncio.timeout(8):
            while True:
                try:
                    stamp = await page.evaluate(f"() => new Promise(resolve => requestAnimationFrame(() => resolve(({version})())))")
                except RuntimeError as error:
                    if "navigated or closed" not in str(error) and "context was destroyed" not in str(error).lower():
                        raise
                    continue
                if stamp and stamp != origin:
                    return
    except TimeoutError:
        raise RuntimeError(f"No change after {label!r} at {await page.get_url()}") from None


async def run_route(page: Page, task: str) -> None:
    query, *steps = ROUTES[task]
    for step in ("Continue as Alex Morgan", "Approve test sign-in", "Search", *steps):
        if isinstance(step, tuple):
            name, option = step
            if name == "vehicle":
                field, = await page.get_elements_by_css_selector(f'input[name="vehicle"][value="{option}"]')
                await field.click()
            elif name in ("pickup", "text"):
                field, = await page.get_elements_by_css_selector(f'input[name="{name}"]')
                await field.fill(option)
            else:
                field, = await page.get_elements_by_css_selector(f'select[name="{name}"]')
                await field.select_option(option)
        else:
            if step == "Search":
                field, = await page.get_elements_by_css_selector('input[type="search"]')
                live = await page.get_elements_by_css_selector('input[aria-autocomplete="list"]')
                await field.fill(query)
                if live:
                    async with asyncio.timeout(8):
                        heading = await page.evaluate("""() => new Promise(resolve => {
                            const observer = new MutationObserver(read);
                            function read() {
                                const h1 = document.querySelector('main h1')?.innerText;
                                if (h1 === 'Search results for ' + document.querySelector('input[type=search]').value) {
                                    observer.disconnect();
                                    resolve(h1);
                                }
                            }
                            observer.observe(document.querySelector('main'), { childList: true });
                            read();
                        })""")
                        if heading != f"Search results for {query}":
                            raise RuntimeError("Search results did not match the requested query")
                    continue
            await click(page, step)


async def main() -> None:
    runner = await asyncio.create_subprocess_exec(
        "node", str(Path(__file__).with_name("service-episodes.ts")), *ROUTES,
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
    )
    failures = set()
    browser = None
    with TemporaryDirectory() as profile:
        try:
            for task in ROUTES:
                episode = json.loads(await runner.stdout.readline())
                if episode["id"] != task or not episode["url"].startswith("http://127.0.0.1:"):
                    raise RuntimeError("Expected a local test episode")
                if browser is None:
                    browser = Browser(
                        executable_path=os.getenv("CHROME") or episode["chromium"], user_data_dir=profile,
                        headless=True, enable_default_extensions=False, allowed_domains=["127.0.0.1"],
                    )
                    await browser.start()
                await browser.navigate_to(episode["url"])
                page = await browser.must_get_current_page()
                if not await page.get_elements_by_css_selector("main button"):
                    raise RuntimeError(await page.evaluate("() => [location.href,document.title,document.body?.innerText.slice(0,160)]"))
                try:
                    async with asyncio.timeout(60):
                        await run_route(page, task)
                except (TimeoutError, RuntimeError, ValueError) as error:
                    failures.add(task)
                    print(json.dumps({"id": task, "error": type(error).__name__, "detail": str(error)}), flush=True)
                observed = {
                    "url": await page.get_url(),
                    "text": await page.evaluate("() => document.querySelector('main')?.innerText ?? ''"),
                }
                runner.stdin.write((json.dumps(observed) + "\n").encode())
                await runner.stdin.drain()
                grade = json.loads(await runner.stdout.readline())
                print(json.dumps(grade), flush=True)
                if not grade["success"]:
                    failures.add(task)
                if grade["id"] != task:
                    raise RuntimeError("Episode identity changed")
        finally:
            runner.stdin.close()
            if browser:
                await browser.kill()
            await runner.wait()
    if failures:
        raise RuntimeError(f"Failed service journeys: {sorted(failures)}")
    if runner.returncode:
        raise RuntimeError("The episode host failed")


if __name__ == "__main__":
    asyncio.run(main())
