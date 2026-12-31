import argparse
import asyncio
import hashlib
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import subprocess
from tempfile import TemporaryDirectory, mkdtemp
from urllib.parse import parse_qs, urlsplit

from browser_use import Browser

IMAGE = "docker.io/library/mediawiki@sha256:57e38051ec9792abcf54b68eefe473782ee5c4c39966dba00bbcdf31ba29843f"
ROOT = Path(__file__).resolve().parents[3]
SITE = "Grace Test Wiki"
ACTOR = "Sample Reader"


def docker(*args: str, data: str = "") -> str:
    result = subprocess.run(
        ["docker", *args], input=data, capture_output=True, text=True, timeout=240,
    )
    if result.returncode:
        raise RuntimeError((result.stderr or result.stdout)[-1000:])
    return result.stdout.strip()


def provision(container: str, origin: str, password: str) -> None:
    def maintenance(*args: str, data: str = "") -> None:
        docker("exec", "-i", container, "php", "maintenance/run.php", *args, data=data)

    docker(
        "exec", "-i", container, "sh", "-ec",
        'umask 077; file=$(mktemp /var/www/data/install.XXXXXX); cat > "$file"; '
        'php maintenance/run.php install --passfile="$file" "$@"; rm "$file"; chmod 644 LocalSettings.php',
        "install", "--dbtype=sqlite", "--dbpath=/var/www/data", "--dbname=grace",
        "--server=" + origin, "--scriptpath=", "--lang=en",
        SITE, "Fixture Maintainer", data=secrets.token_hex(24) + "\n",
    )
    docker("exec", "-i", container, "sh", "-c", "cat >> LocalSettings.php", data="""
$wgDefaultSkin = 'vector-2022';
$wgEnableEmail = false;
$wgGroupPermissions['*']['createaccount'] = false;
$wgGroupPermissions['*']['edit'] = false;
$wgPingback = false;
""")
    docker("exec", "-i", container, "sh", "-ec",
           'read -r password; php maintenance/run.php createAndPromote "Sample Reader" "$password"',
           data=password + "\n")
    extract = """import { WIKI_ARTICLES } from './packages/cli/src/lib/webarena-sites/wikipedia-server.ts';
    process.stdout.write(JSON.stringify(WIKI_ARTICLES));"""
    articles = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", extract], cwd=ROOT))
    for article in articles:
        text = [article["summary"]]
        for section in article["sections"]:
            text.extend(["== " + section["heading"] + " ==", section["body"]])
        text.append("== See also ==")
        text.extend("* [[" + entry["title"] + "]]" for entry in article["seeAlso"])
        maintenance("edit", "--user=Fixture Maintainer", article["title"], data="\n\n".join(text))
    maintenance("runJobs", "--maxjobs=40")
    docker("exec", container, "chown", "-R", "www-data:www-data", "/var/www/data")


def watched(container: str) -> list[str]:
    statement = """$db = new PDO('sqlite:/var/www/data/grace.sqlite');
    $rows = $db->query("SELECT wl_title FROM watchlist JOIN user ON user_id=wl_user
    WHERE user_name='Sample Reader' AND wl_namespace=0 ORDER BY wl_title");
    echo json_encode($rows->fetchAll(PDO::FETCH_COLUMN));"""
    return json.loads(docker("exec", container, "php", "-r", statement))


async def wait_for(page, selector: str):
    try:
        async with asyncio.timeout(12):
            while True:
                try:
                    ready = await page.evaluate("""() => new Promise(resolve => requestAnimationFrame(
                        () => resolve(document.readyState)))""")
                    if ready != "complete":
                        continue
                    found = await page.get_elements_by_css_selector(selector)
                except RuntimeError as error:
                    if any(message in str(error).lower() for message in (
                        "navigated or closed", "context was destroyed", "could not find node with given id",
                    )):
                        continue
                    raise
                if found:
                    return found[0]
    except TimeoutError:
        title = await page.evaluate("() => document.title")
        raise RuntimeError(f"Missing {selector} on {title}") from None


async def collect_modules(page, origin: str, dest: Path) -> int:
    resources = json.loads(await page.evaluate("""() => performance.getEntriesByType("resource")
        .filter(r => new URL(r.name).origin === location.origin && new URL(r.name).pathname === '/load.php')
        .map(r => r.name)"""))
    manifest = []
    for url in sorted(set(resources)):
        parts = urlsplit(url)
        params = parse_qs(parts.query)
        if "user" in params or not url.startswith(origin + "/load.php?") or "modules" not in params:
            continue
        conn = HTTPConnection("127.0.0.1", urlsplit(origin).port, timeout=10)
        try:
            conn.request("GET", "/load.php?" + parts.query)
            response = conn.getresponse()
            mime = response.headers.get_content_type()
            if response.status != 200 or mime not in ("text/css", "text/javascript", "application/javascript"):
                continue
            content = response.read()
        finally:
            conn.close()
        digest = hashlib.sha256(content).hexdigest()
        name = digest + (".css" if mime == "text/css" else ".js")
        (dest / name).write_bytes(content)
        manifest.append({"file": name, "bytes": len(content), "modules": params["modules"]})
    if not all(any(m["file"].endswith(ext) for m in manifest) for ext in (".css", ".js")):
        raise RuntimeError("Expected both stylesheet and JavaScript modules from the local article")
    (dest / "manifest.json").write_text(json.dumps({"image": IMAGE, "assets": manifest}, indent=2) + "\n")
    return len(manifest)


# spec/app/browser.md, "Story: Sign in on the website I am on"
async def exercise(container: str, origin: str, password: str, profile: str, dest: Path) -> None:
    browser = Browser(
        executable_path=os.environ["CHROME"], user_data_dir=profile,
        headless=True, enable_default_extensions=False, allowed_domains=["127.0.0.1"],
    )
    try:
        await browser.start()
        await browser.navigate_to(origin + "/index.php?title=Special:UserLogin")
        page = await browser.must_get_current_page()
        username = await wait_for(page, "#wpName1")
        if not (await page.get_url()).startswith(origin + "/"):
            raise RuntimeError("Expected the local test site")
        await username.fill(ACTOR)
        await (await wait_for(page, "#wpPassword1")).fill(password)
        await (await wait_for(page, "#wpLoginAttempt")).click()
        await wait_for(page, "#pt-userpage, #pt-userpage-2")
        if watched(container):
            raise RuntimeError("The fresh test account already has a watched page")
        search = await wait_for(page, "input[name=search]")
        await search.fill("Fred Rogers")
        await page.press("Enter")
        await wait_for(page, "#mw-content-text a[title=\"Mister Rogers' Neighborhood\"]")
        heading = await page.evaluate("() => document.querySelector('#firstHeading').innerText")
        if heading != "Fred Rogers":
            raise RuntimeError(f"Expected the biography, opened {heading}")
        related = await wait_for(page, "#mw-content-text a[title=\"Mister Rogers' Neighborhood\"]")
        await related.click()
        await wait_for(page, '#mw-content-text a[title="Fred Rogers"]')
        heading = await page.evaluate("() => document.querySelector('#firstHeading').innerText")
        if heading != "Mister Rogers' Neighborhood":
            raise RuntimeError(f"Expected the linked series, opened {heading}")
        await (await wait_for(page, "#ca-watch a")).click()
        await wait_for(page, "#ca-unwatch a")
        if watched(container) != ["Mister_Rogers'_Neighborhood"]:
            raise RuntimeError("The server did not save exactly the series")
        await browser.navigate_to(await page.get_url())
        await wait_for(page, "#ca-unwatch a")
        await (await wait_for(page, "#ca-history a")).click()
        await wait_for(page, "#pagehistory")
        await browser.navigate_to(origin + "/index.php?title=Special:EditWatchlist")
        await wait_for(page, '#mw-content-text a[title="Mister Rogers\' Neighborhood"]')
        await browser.navigate_to(origin + "/index.php?title=Acadia_National_Park")
        await wait_for(page, "#ca-watch a")
        modules = await collect_modules(page, origin, dest)
        result = {"site": SITE, "image": IMAGE, "article_modules": modules,
                  "evidence": str(dest.relative_to(ROOT)),
                  "checks": ["login", "search", "linked_article", "watch", "persisted_watch", "history", "watchlist"]}
        (dest / "result.json").write_text(json.dumps(result, indent=2) + "\n")
        print(json.dumps(result), flush=True)
    finally:
        await browser.kill()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", help="Also run the Grace planner against the disposable wiki")
    args = parser.parse_args()
    evidence = ROOT / ".cache/service-evidence/mediawiki"
    evidence.mkdir(parents=True, exist_ok=True)
    dest = Path(mkdtemp(prefix="run-", dir=evidence))
    container = docker("run", "-d", "--rm", "--publish", "127.0.0.1::80",
                       "--tmpfs", "/var/www/data:uid=33,gid=33,size=192m", IMAGE)
    try:
        address = docker("port", container, "80/tcp")
        if not address.startswith("127.0.0.1:") or not address.split(":")[1].isdecimal():
            raise RuntimeError("Expected one loopback port")
        origin = "http://" + address
        password = secrets.token_urlsafe(24)
        provision(container, origin, password)
        with TemporaryDirectory() as profile:
            asyncio.run(exercise(container, origin, password, profile, dest))
        if args.provider:
            planner = Path(__file__).with_name("mediawiki-planner.ts")
            process = subprocess.run(
                ["node", str(planner), origin, args.provider], input=password, text=True,
                capture_output=True, timeout=240, check=True, cwd=ROOT,
            )
            report = json.loads(process.stdout)
            report["checks"]["saved_articles"] = watched(container) == [
                "Acadia_National_Park", "Mister_Rogers'_Neighborhood",
            ]
            report["evidence"] = str(dest.relative_to(ROOT))
            (dest / "planner.json").write_text(json.dumps(report, indent=2) + "\n")
            print(json.dumps(report), flush=True)
            if not all(report["checks"].values()):
                raise RuntimeError("The Grace planner did not complete the MediaWiki task")
    finally:
        docker("rm", "-f", container)


if __name__ == "__main__":
    main()
