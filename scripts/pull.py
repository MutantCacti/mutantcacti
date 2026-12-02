"""mc-pull: the live database, written back into seed.sql, so edits made in /admin are kept in git and local
runs (mc-start, mc-test) show them. Since /admin exists the live database is the source of truth; seed.sql is its
copy. Commit seed.sql after pulling."""
import json
import os

from .util import DB, ROOT, say, wrangler

COLUMNS = ["id", "name", "title", "notes", "screenshots", "is_private", "github_url", "admin"]


def rows(sql):
    out = wrangler("d1", "execute", DB, "--remote", "--json", "--command", sql,
                   capture_output=True, text=True, env={**os.environ, "CI": "1"})
    return json.loads(out.stdout)[0]["results"]


def q(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


def write(refs, down, up):
    lines = ["-- The site's data, pulled from the live database by mc-pull. /admin edits the live database;",
             "-- this file is its copy in git, and what mc-start and mc-test load locally. Loading it replaces every row.",
             "DELETE FROM ref_up;", "DELETE FROM ref_down;", "DELETE FROM ref;", "",
             f"INSERT INTO ref ({', '.join(COLUMNS)}) VALUES"]
    lines.append(",\n".join("  (" + ", ".join(q(bool(r[c]) if c == "is_private" else r[c]) for c in COLUMNS) + ")" for r in refs) + ";")
    for table, other, edges in (("ref_down", "down_id", down), ("ref_up", "up_id", up)):
        if edges:
            lines += ["", f'INSERT INTO {table} (ref_id, {other}, "order") VALUES',
                      ",\n".join(f"  ({e['ref_id']}, {e[other]}, {e['order']})" for e in edges) + ";"]
    (ROOT / "seed.sql").write_text("\n".join(lines) + "\n")


def main():
    say("Reading the live database")
    refs = rows(f"SELECT {', '.join(COLUMNS)} FROM ref ORDER BY id")
    down = rows('SELECT ref_id, down_id, "order" FROM ref_down ORDER BY ref_id, "order"')
    up = rows('SELECT ref_id, up_id, "order" FROM ref_up ORDER BY ref_id, "order"')
    write(refs, down, up)
    say(f"Wrote {len(refs)} refs into seed.sql. Commit it.")
