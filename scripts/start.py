"""mc-start: the site on port 8787 of every address this machine has (localhost, and its address on your network,
for a phone), with /admin open without sign-in, reading the local database. Reloads seed.sql first, so the
local site always shows what the file says. Pictures are rebuilt only if their sources changed."""
from . import art
import socket

from .util import DEV_PORT, load_local, say, wrangler


def lan_address():
    """This machine's address on the local network (no packet is sent: connecting a UDP socket only picks a route)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
    except OSError:
        return None


def main():
    art.build()
    load_local()
    lan = lan_address()
    say(f"Serving http://localhost:{DEV_PORT}" + (f" and, on your network, http://{lan}:{DEV_PORT}" if lan else ""))
    say("While this runs, anyone on the same network can open /admin. It edits only the local copy, never the live site.")
    # listens on every interface so a phone on the same network can open it; /admin opens without Access, locally only
    wrangler("dev", "--ip", "0.0.0.0", "--port", DEV_PORT, "--var", "ADMIN_DEV:1", check=False)
