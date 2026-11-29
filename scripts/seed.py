"""Turn refs and my content into seed.sql for the three tables (ref, ref_up, ref_down).

    uv run mc-seed data/refs.json data/content.json --order nand-evolver rotateai-pipelines ... > seed.sql

content.json maps a ref's name to what I write about it: title, notes, screenshots, and down (its children,
in order). Home is itself a ref; --order is its ref_down rows. Every ref_down row gets the matching ref_up row.

Nothing from GitHub is stored except where the repository is, so the Worker can ask about it. That address is
kept for a private repository too (its name is shown anyway); the pages never show a private ref's link.
"""
import argparse
import json
import sys

from .common import read_json


def q(value):
    return "NULL" if value is None else "'" + str(value).replace("'", "''") + "'"


def seed(refs, content, order):
    names = [r["name"] for r in refs]
    known = set(names)
    downs = {"home": list(order)}
    for name, have in content.items():
        if have.get("down"):
            downs[name] = list(have["down"])
    for parent, kids in downs.items():
        unknown = [n for n in kids if n not in known] + ([] if parent == "home" or parent in known else [parent])
        if unknown:
            where = "the order" if parent == "home" else f"{parent}'s children"
            raise ValueError(f"in {where} but not among the refs: {', '.join(unknown)}")
    ids = {"home": 1, **{n: i for i, n in enumerate(names, 2)}}

    lines = ["-- Made by mc-seed. Loading it replaces every row.",
             "DELETE FROM ref_up;", "DELETE FROM ref_down;", "DELETE FROM ref;", "",
             "INSERT INTO ref (id, name, title, notes, screenshots, is_private, github_url) VALUES",
             "  (1, 'home', NULL, NULL, NULL, FALSE, NULL),"]
    rows = []
    for r in refs:
        have = content.get(r["name"], {})
        shots = json.dumps(have["screenshots"], ensure_ascii=False) if have.get("screenshots") else None
        url = f"https://github.com/{r['owner']}/{r['name']}" if r.get("owner") else r.get("github_url")
        rows.append(f"  ({ids[r['name']]}, {q(r['name'])}, {q(have.get('title'))}, {q(have.get('notes'))}, {q(shots)}, "
                    f"{'TRUE' if r['is_private'] else 'FALSE'}, {q(url)})")
    lines.append(",\n".join(rows) + ";")
    edges = [(parent, kid, i) for parent, kids in downs.items() for i, kid in enumerate(kids, 1)]
    if edges:
        lines += ["", 'INSERT INTO ref_down (ref_id, down_id, "order") VALUES',
                  ",\n".join(f"  ({ids[p]}, {ids[k]}, {i})" for p, k, i in edges) + ";"]
        ups = {}
        for p, k, _ in edges:
            ups.setdefault(k, []).append(p)
        lines += ["", 'INSERT INTO ref_up (ref_id, up_id, "order") VALUES',
                  ",\n".join(f"  ({ids[k]}, {ids[p]}, {i})" for k, ps in ups.items() for i, p in enumerate(ps, 1)) + ";"]
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("refs")
    ap.add_argument("content")
    ap.add_argument("--order", nargs="*", default=[])
    a = ap.parse_args()
    sys.stdout.write(seed(read_json(a.refs, []), read_json(a.content, {}), a.order))


if __name__ == "__main__":
    main()
