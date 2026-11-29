"""The admin page's list, from the command line: every ref with something missing, newest push first.

    uv run mc-tickets data/refs.json data/content.json [--found data/found.json]

content.json maps a ref's name to what you have written for it: {"shelf": {"notes": "...", "screenshots": [...]}}.
With --found, each ticket also carries what gather.py turned up, as suggestions to accept or ignore.
"""
import argparse
import json
import sys

from .common import FIELDS, read_json


def tickets(refs, content, found=()):
    by_name = {f["name"].lower(): f for f in found}
    out = []
    for ref in sorted(refs, key=lambda r: r["pushed_at"], reverse=True):
        have = content.get(ref["name"], {})
        missing = [f for f in FIELDS if not have.get(f)]
        if not missing:
            continue
        ticket = {"name": ref["name"], "pushed_at": ref["pushed_at"], "is_private": ref["is_private"],
                  "missing": missing}
        hint = by_name.get(ref["name"].lower())
        if hint:
            ticket["suggested"] = {"notes": hint["readme_paragraph"],
                                   "screenshots": [s["file"] for s in hint["screenshots"][:4]]}
        out.append(ticket)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("refs")
    ap.add_argument("content")
    ap.add_argument("--found")
    a = ap.parse_args()
    result = tickets(read_json(a.refs, []), read_json(a.content, {}), read_json(a.found, []) if a.found else ())
    json.dump(result, sys.stdout, indent=2, ensure_ascii=False)
    print(f"\n{len(result)} tickets", file=sys.stderr)


if __name__ == "__main__":
    main()
