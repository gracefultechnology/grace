import argparse
from datetime import UTC, datetime
import json
from pathlib import Path
import re
import runpy
import secrets
import subprocess
from tempfile import mkdtemp

WIKI = runpy.run_path(str(Path(__file__).with_name("mediawiki-browser-use.py")))
ROOT = WIKI["ROOT"]
docker = WIKI["docker"]


def observe_writes(container):
    sql = """$db = new PDO('sqlite:/var/www/data/grace.sqlite');
    $db->exec('CREATE TABLE grace_writes (target TEXT NOT NULL)');
    foreach (['page', 'revision', 'watchlist'] as $table) {
      foreach (['INSERT', 'DELETE', 'UPDATE'] as $event) {
        $db->exec("CREATE TRIGGER grace_{$table}_{$event} AFTER $event ON $table
          BEGIN INSERT INTO grace_writes VALUES ('$table'); END");
      }
    }"""
    docker("exec", container, "php", "-r", sql)


def account_state(container):
    sql = """$db = new PDO('sqlite:/var/www/data/grace.sqlite');
    echo json_encode([$db->query('SELECT COUNT(*) FROM revision')->fetchColumn(),
    $db->query('SELECT COUNT(*) FROM page')->fetchColumn(),
    $db->query('SELECT COUNT(*) FROM watchlist')->fetchColumn(),
    $db->query('SELECT COUNT(*) FROM grace_writes')->fetchColumn()]);"""
    return json.loads(docker("exec", container, "php", "-r", sql))


# spec/app/workspace.md, "Story: Follow one reviewed plan across apps"
def exercise(provider: str):
    container = docker("run", "-d", "--rm", "--publish", "127.0.0.1::80",
                       "--tmpfs", "/var/www/data:uid=33,gid=33,size=192m", WIKI["IMAGE"])
    try:
        address = docker("port", container, "80/tcp")
        if not re.fullmatch(r"127\.0\.0\.1:\d+", address):
            raise RuntimeError("Expected the temporary wiki on loopback")
        origin = "http://" + address
        password = secrets.token_urlsafe(24)
        WIKI["provision"](container, origin, password)
        observe_writes(container)
        initial = account_state(container)
        run = subprocess.run(["node", str(Path(__file__).with_suffix(".ts")), origin, provider],
                             text=True, input=password, cwd=ROOT, timeout=240, capture_output=True)
        if run.returncode:
            raise RuntimeError("App walkthrough failed: " + run.stderr.replace(password, "[redacted]")[-650:])
        if password in run.stdout:
            raise RuntimeError("The test credential appeared in the results")
        report = json.loads(run.stdout)
        final = account_state(container)
        report["wiki_writes"] = final[-1]
        report["checks"]["unchanged_wiki"] = initial == final and final[-1] == 0 and not WIKI["watched"](container)
        report["observed"] = datetime.now(UTC).isoformat()
        report["image"] = WIKI["IMAGE"]
        report["mode"] = "full-app"
        evidence = ROOT / ".cache/service-evidence/mediawiki"
        evidence.mkdir(parents=True, exist_ok=True)
        dest = Path(mkdtemp(prefix="app-", dir=evidence))
        report["evidence"] = str(dest.relative_to(ROOT))
        (dest / "result.json").write_text(json.dumps(report, indent=2) + "\n")
        print(json.dumps(report), flush=True)
        return all(report["checks"].values())
    finally:
        docker("rm", "-f", container)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", required=True)
    raise SystemExit(0 if exercise(parser.parse_args().provider) else 1)
