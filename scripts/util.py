"""Shared pieces for the mc-* commands."""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = "mutantcacti"           # database_name in wrangler.jsonc
DEV_PORT = 8787
TEST_PORT = 8788
TEST_STATE = ROOT / ".wrangler" / "test"   # the test run's own local database, apart from the dev one


def say(text):
    print(f"\033[1m{text}\033[0m", flush=True)


def run(cmd, check=True, **kw):
    """Run a command from the repository root, echoing it first."""
    cmd = [str(c) for c in cmd]
    print("\033[32m$ " + " ".join(cmd) + "\033[0m", flush=True)
    result = subprocess.run(cmd, cwd=kw.pop("cwd", ROOT), **kw)
    if check and result.returncode:
        sys.exit(result.returncode)
    return result


def wrangler(*args, **kw):
    return run(["npx", "--no-install", "wrangler", *args], **kw)


def load_local(state=None):
    """Apply migrations and load seed.sql into a local database (the dev one, or `state` for tests)."""
    extra = ["--persist-to", state] if state else []
    env = {**os.environ, "CI": "1"}     # no interactive confirmation for migrations
    wrangler("d1", "migrations", "apply", DB, "--local", *extra, env=env)
    wrangler("d1", "execute", DB, "--local", *extra, "--file", "seed.sql", env=env)
