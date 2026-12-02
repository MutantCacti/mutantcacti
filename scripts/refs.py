"""List every repository the site should know about, as refs.

    uv run mc-refs --user MutantCacti --org standrewsvcs --repo tamrachan/koolskools-website > data/refs.json

Reads GitHub through the `gh` command line tool, so it sees private repositories you can see. Private ones
come out with a name, is_private and a push date only (common.public_view). Newest push first.
"""
import argparse
import json
import subprocess
import sys

from .common import public_view


def gh(path):
    out = subprocess.run(["gh", "api", "--paginate", "--slurp", path], capture_output=True, text=True)
    if out.returncode:
        sys.exit(f"gh api {path} failed: {out.stderr.strip()}")
    pages = json.loads(out.stdout)
    return [item for page in pages for item in (page if isinstance(page, list) else [page])]


def collect(users=(), orgs=(), repos=(), fetch=gh):
    found = {}
    for user in users:
        # "user/repos" is the signed-in account and includes private repositories; "users/NAME/repos" is public only
        for repo in fetch("user/repos?affiliation=owner&per_page=100"):
            if repo["owner"]["login"].lower() == user.lower():
                found[repo["full_name"].lower()] = repo
    for org in orgs:
        for repo in fetch(f"orgs/{org}/repos?per_page=100"):
            found[repo["full_name"].lower()] = repo
    for full_name in repos:
        for repo in fetch(f"repos/{full_name}"):
            found[repo["full_name"].lower()] = repo
    refs = [public_view(r) for r in found.values() if not r.get("fork")]
    return sorted(refs, key=lambda r: r["pushed_at"], reverse=True)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--user", action="append", default=[])
    p.add_argument("--org", action="append", default=[])
    p.add_argument("--repo", action="append", default=[], help="owner/name of a repository owned by someone else")
    a = p.parse_args()
    json.dump(collect(a.user, a.org, a.repo), sys.stdout, indent=2)
    print()


if __name__ == "__main__":
    main()
