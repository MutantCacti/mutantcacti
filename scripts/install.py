"""mc-install: everything a fresh clone needs. Node packages, the pictures, and a local database with
migrations and seed.sql applied. Python packages come from `uv run` itself. Safe to run again."""
from . import art
from .util import ROOT, load_local, run, say


def main():
    say("Node packages")
    run(["npm", "ci" if (ROOT / "package-lock.json").exists() else "install"])
    art.build()
    say("Local database")
    load_local()
    say("Installed. Next: uv run mc-start")
