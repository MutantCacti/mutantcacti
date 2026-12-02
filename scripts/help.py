"""mc-help: the commands. Run any of them with `uv run <command>`."""

COMMANDS = [
    ("mc-install", "Node packages, pictures, local database (migrations + seed.sql)"),
    ("mc-start", "Serve the site locally on port 8787, after reloading seed.sql"),
    ("mc-test", "Every check; or one of: unit, types, privacy, pages, admin"),
    ("mc-deploy", "Privacy check, then (after a y, or --yes) migrations and deploy; seed.sql only into an empty database"),
    ("mc-pull", "Copy the live database (with /admin edits) into seed.sql"),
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
    print("\nThe live data is edited in /admin. mc-pull copies it into seed.sql, which local runs load.")
