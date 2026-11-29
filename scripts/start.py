"""mc-start: the site on http://localhost:8787, reading the local database. Reloads seed.sql first, so the
local site always shows what the file says. Pictures are rebuilt only if their sources changed."""
from . import art
from .util import DEV_PORT, load_local, say, wrangler


def main():
    art.build()
    load_local()
    say(f"Serving http://localhost:{DEV_PORT}")
    wrangler("dev", "--port", DEV_PORT, check=False)
