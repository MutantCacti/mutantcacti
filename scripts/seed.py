"""Turn refs and the home order into SQL for the three tables (ref, ref_up, ref_down).

    python3 scripts/seed.py data/refs.json data/content.json --order nand-evolver rotateai-pipelines ... > seed.sql

Home is itself a ref; the order is its ref_down rows. Nothing from GitHub is stored except the URL of a
public repository: descriptions and push dates are read from GitHub when a page loads.
"""
import argparse
import json
import sys

from common import read_json


def q(value):
    return "NULL" if value is None else "'" + str(value).replace("'", "''") + "'"


def seed(refs, content, order):
    names = {r["name"] for r in refs}
    unknown = [n for n in order if n not in names]
    if unknown:
        raise ValueError(f"in the order but not among the refs: {', '.join(unknown)}")
    lines = ["INSERT INTO ref (name, notes, screenshots, is_private, github_url) VALUES",
             "  ('home', NULL, NULL, FALSE, NULL),"]
    rows = []
    for r in refs:
        have = content.get(r["name"], {})
        shots = json.dumps(have["screenshots"]) if have.get("screenshots") else None
        rows.append(f"  ({q(r['name'])}, {q(have.get('notes'))}, {q(shots)}, "
                    f"{'TRUE' if r['is_private'] else 'FALSE'}, {q(r['github_url'])})")
    lines.append(",\n".join(rows) + ";")
    if order:
        # SELECT ... UNION ALL names its columns the same way in SQLite (D1) and Postgres; VALUES does not
        pairs = " UNION ALL ".join(f"SELECT {q(n)} AS name, {i} AS n" for i, n in enumerate(order, 1))
        lines += ['INSERT INTO ref_down (ref_id, down_id, "order")',
                  "SELECT home.id, r.id, o.n FROM ref home",
                  f"JOIN ({pairs}) AS o",
                  "JOIN ref r ON r.name = o.name WHERE home.name = 'home';"]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("refs")
    ap.add_argument("content")
    ap.add_argument("--order", nargs="*", default=[])
    a = ap.parse_args()
    sys.stdout.write(seed(read_json(a.refs, []), read_json(a.content, {}), a.order))
