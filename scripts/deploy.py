"""mc-deploy: publish. It does not run the test suite (run `uv run mc-test` yourself first); it runs only the
privacy check, which is quick and keeps an email or phone number from ever being published. Creates the live database the first time and writes its id into
wrangler.jsonc, and the R2 bucket for uploads. Each deploy applies new migrations. seed.sql is loaded only into an
empty live database: since /admin, the live database is the source of truth (mc-pull copies it back into seed.sql).
The Worker is reachable on workers.dev; pointing mutantcacti.com at it is done once in the Cloudflare dashboard."""
import json
import os
import re
import sys

from . import test
from .util import DB, ROOT, run, say, wrangler

CONFIG = ROOT / "wrangler.jsonc"


def ask(question):
    """Yes from --yes, or from typing y. With no terminal to type in and no --yes, the answer is no."""
    if "--yes" in sys.argv:
        return True
    if not sys.stdin.isatty():
        print(f"{question} No terminal to answer in; run `uv run mc-deploy --yes` to deploy.")
        return False
    return input(f"{question} [y/N] ").strip().lower() in ("y", "yes")


def database_id():
    text = CONFIG.read_text()
    current = re.search(r'"database_id":\s*"([^"]*)"', text).group(1)
    if current != "local":
        return current
    listed = json.loads(wrangler("d1", "list", "--json", capture_output=True, text=True).stdout)
    found = next((d["uuid"] for d in listed if d["name"] == DB), None)
    if not found:
        say(f"Creating the live database {DB}")
        wrangler("d1", "create", DB, env={**os.environ, "CI": "1"})   # no questions; this script writes the id itself
        listed = json.loads(wrangler("d1", "list", "--json", capture_output=True, text=True).stdout)
        found = next(d["uuid"] for d in listed if d["name"] == DB)
    CONFIG.write_text(text.replace('"database_id": "local"', f'"database_id": "{found}"'))
    say("Wrote the database id into wrangler.jsonc; commit it.")
    return found


def bucket():
    listed = wrangler("r2", "bucket", "list", capture_output=True, text=True).stdout
    if "mutantcacti-media" not in listed:
        say("Creating the R2 bucket for uploads")
        wrangler("r2", "bucket", "create", "mutantcacti-media", env={**os.environ, "CI": "1"})


def empty(env):
    out = wrangler("d1", "execute", DB, "--remote", "--json", "--command", "SELECT count(*) AS n FROM ref",
                   capture_output=True, text=True, env=env)
    return json.loads(out.stdout)[0]["results"][0]["n"] == 0


def main():
    if not test.privacy():
        sys.exit("The privacy check failed; nothing was deployed.")
    if not ask("Deploy?"):
        sys.exit("Not deployed.")
    database_id()
    env = {**os.environ, "CI": "1"}     # no interactive confirmation for migrations
    bucket()
    wrangler("d1", "migrations", "apply", DB, "--remote", env=env)
    if empty(env):
        say("The live database is empty: loading seed.sql")
        wrangler("d1", "execute", DB, "--remote", "--file", "seed.sql", env=env)
    else:
        say("The live database keeps its data (edit it in /admin; mc-pull copies it into seed.sql)")
    wrangler("deploy")
    run(["git", "status", "--short", "wrangler.jsonc"], check=False)
