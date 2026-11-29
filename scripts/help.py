"""mc-help: the commands. Run any of them with `uv run <command>`."""

COMMANDS = [
    ("mc-install", "Node packages, pictures, local database (migrations + seed.sql)"),
    ("mc-start", "Serve the site locally on port 8787, after reloading seed.sql"),
    ("mc-test", "Everything below; or one of: unit, types, pages, parity"),
    ("mc-deploy", "Privacy check, then (after a y, or --yes) load migrations and seed.sql into the live database and deploy the Worker"),
    ("mc-art", "Rebuild the pictures in public/ (--force to rebuild unchanged ones)"),
    ("mc-refs", "List repositories from GitHub as refs (needs gh)"),
    ("mc-gather", "Find screenshot candidates and README text in local clones"),
    ("mc-tickets", "Refs still missing notes or screenshots"),
    ("mc-seed", "Write seed.sql from refs and content"),
]


def main():
    print(__doc__ + "\n")
    for name, text in COMMANDS:
        print(f"  \033[32m{name:12}\033[0m {text}")
    print("\nThe site's data is seed.sql. Edit it, then mc-start to see it, mc-deploy to publish it.")
