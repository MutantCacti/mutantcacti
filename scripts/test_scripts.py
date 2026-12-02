"""uv run mc-test unit (or: uv run python -m unittest scripts.test_scripts)"""
import json
import pathlib
import sqlite3
import struct
import tempfile
import unittest
import zlib

from scripts import common, gather, refs, seed, tickets

HERE = pathlib.Path(__file__).parent
MIGRATION = HERE.parent / "migrations" / "0001_init.sql"
PUBLIC = {"name": "shelf", "full_name": "MutantCacti/shelf", "owner": {"login": "MutantCacti"}, "private": False,
          "pushed_at": "2026-09-07T10:00:00Z", "html_url": "https://github.com/MutantCacti/shelf",
          "description": "A website for sending things to yourself"}
PRIVATE = {"name": "nand-evolver", "full_name": "MutantCacti/nand-evolver", "owner": {"login": "MutantCacti"},
           "private": True, "pushed_at": "2026-11-24T09:00:00Z",
           "html_url": "https://github.com/MutantCacti/nand-evolver", "description": "secret words"}
FORK = dict(PUBLIC, name="forked", full_name="MutantCacti/forked", fork=True)
OTHERS = dict(PUBLIC, name="theirs", full_name="someone/theirs", owner={"login": "someone"})


def png(path, width, height, bulk=20_000):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    body = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body + b"\0" * bulk)


class Privacy(unittest.TestCase):
    def test_public_repository_keeps_link_and_description(self):
        view = common.public_view(PUBLIC)
        self.assertEqual(view["github_url"], "https://github.com/MutantCacti/shelf")
        self.assertEqual(view["description"], "A website for sending things to yourself")
        self.assertEqual(view["pushed_at"], "2026-09-07")

    def test_private_repository_gives_name_and_push_date_only(self):
        view = common.public_view(PRIVATE)
        self.assertEqual((view["name"], view["is_private"], view["pushed_at"]), ("nand-evolver", True, "2026-11-24"))
        self.assertIsNone(view["github_url"])
        self.assertIsNone(view["description"])
        self.assertNotIn("secret", json.dumps(view))


class Refs(unittest.TestCase):
    def fetch(self, path):
        return {"user/repos?affiliation=owner&per_page=100": [PUBLIC, PRIVATE, FORK, OTHERS],
                "orgs/standrewsvcs/repos?per_page=100": [dict(PUBLIC, name="design", full_name="standrewsvcs/design",
                                                              owner={"login": "standrewsvcs"},
                                                              pushed_at="2026-11-19T00:00:00Z")],
                "repos/tamrachan/koolskools-website": [dict(PUBLIC, name="koolskools-website",
                                                           full_name="tamrachan/koolskools-website",
                                                           owner={"login": "tamrachan"},
                                                           pushed_at="2026-11-06T00:00:00Z")]}[path]

    def test_collects_newest_first_without_forks_or_other_owners(self):
        got = refs.collect(["MutantCacti"], ["standrewsvcs"], ["tamrachan/koolskools-website"], fetch=self.fetch)
        self.assertEqual([r["name"] for r in got], ["nand-evolver", "design", "koolskools-website", "shelf"])


class Readme(unittest.TestCase):
    def test_skips_badges_and_takes_the_first_prose(self):
        title, text = common.first_paragraph("# Shelf\n\n![shot](a.png)\n[![ci](b)](c)\n\nA *website* for "
                                             "[sending](http://x) things\nto yourself.\n\n## Install\nmore")
        self.assertEqual(title, "Shelf")
        self.assertEqual(text, "A website for sending things to yourself.")

    def test_empty_readme(self):
        self.assertEqual(common.first_paragraph(""), (None, None))


class Gather(unittest.TestCase):
    def test_ranks_the_readme_image_first_and_drops_icons_and_dependencies(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d) / "shelf"
            (root / ".git").mkdir(parents=True)
            (root / "README.md").write_text("# Shelf\n\nSends things.\n\n![x](docs/main-view.png)\n")
            png(root / "docs/main-view.png", 1280, 800)
            png(root / "working/deep/plot.png", 1200, 700)
            png(root / "public/favicon.png", 512, 512)
            png(root / "public/tiny.png", 64, 64)
            png(root / "node_modules/pkg/screenshot.png", 1280, 800)
            found = gather.project(root)
            files = [pathlib.Path(s["file"]).name for s in found["screenshots"]]
            self.assertEqual(files[0], "main-view.png")
            self.assertIn("plot.png", files)
            self.assertNotIn("tiny.png", files)
            self.assertNotIn("screenshot.png", files)
            self.assertLess(files.index("plot.png"), files.index("favicon.png"))
            self.assertEqual(found["readme_paragraph"], "Sends things.")
            self.assertIn("main-view.png", gather.sheet([found]))


class Tickets(unittest.TestCase):
    refs = [common.public_view(PUBLIC), common.public_view(PRIVATE)]

    def test_lists_what_is_missing_newest_first(self):
        got = tickets.tickets(self.refs, {"shelf": {"notes": "mine"}})
        self.assertEqual([(t["name"], t["missing"]) for t in got],
                         [("nand-evolver", ["notes", "screenshots"]), ("shelf", ["screenshots"])])

    def test_a_complete_ref_has_no_ticket(self):
        done = {"notes": "n", "screenshots": ["a.png"]}
        self.assertEqual(tickets.tickets(self.refs, {"shelf": done, "nand-evolver": done}), [])

    def test_suggestions_come_from_what_was_found(self):
        found = [{"name": "shelf", "readme_paragraph": "Sends things.", "screenshots": [{"file": "/x/a.png"}]}]
        got = {t["name"]: t for t in tickets.tickets(self.refs, {}, found)}
        self.assertEqual(got["shelf"]["suggested"], {"notes": "Sends things.", "screenshots": ["/x/a.png"]})
        self.assertNotIn("suggested", got["nand-evolver"])


class Seed(unittest.TestCase):
    refs = [common.public_view(PRIVATE), common.public_view(PUBLIC)]

    def load(self, order):
        db = sqlite3.connect(":memory:")
        db.executescript(MIGRATION.read_text())
        db.executescript(seed.seed(self.refs, {"shelf": {"notes": "it's mine", "screenshots": ["a.png"]}}, order))
        return db

    def test_loads_into_the_schema_with_home_as_a_ref(self):
        db = self.load(["shelf", "nand-evolver"])
        self.assertEqual(db.execute("SELECT count(*) FROM ref").fetchone()[0], 3)
        self.assertEqual(db.execute("SELECT notes, screenshots FROM ref WHERE name='shelf'").fetchone(),
                         ("it's mine", '["a.png"]'))
        # a private ref keeps its address so the Worker can ask GitHub for its push date; pages never show it
        self.assertEqual(db.execute("SELECT github_url, is_private FROM ref WHERE name='nand-evolver'").fetchone(),
                         ("https://github.com/MutantCacti/nand-evolver", 1))

    def test_titles_and_parents_come_from_content(self):
        db = sqlite3.connect(":memory:")
        db.executescript(MIGRATION.read_text())
        db.executescript(seed.seed(self.refs, {"nand-evolver": {"title": "NAND Evolver", "down": ["shelf"]}}, []))
        self.assertEqual(db.execute("SELECT title FROM ref WHERE name='nand-evolver'").fetchone(), ("NAND Evolver",))
        up = db.execute("SELECT p.name FROM ref_up u JOIN ref c ON c.id = u.ref_id JOIN ref p ON p.id = u.up_id "
                        "WHERE c.name = 'shelf'").fetchall()
        self.assertEqual(up, [("nand-evolver",)])

    def test_home_order_is_ref_down(self):
        db = self.load(["shelf", "nand-evolver"])
        rows = db.execute('SELECT r.name FROM ref_down d JOIN ref h ON h.id = d.ref_id JOIN ref r ON r.id = d.down_id '
                          'WHERE h.name = \'home\' ORDER BY d."order"').fetchall()
        self.assertEqual([n for (n,) in rows], ["shelf", "nand-evolver"])

    def test_an_unknown_name_in_the_order_is_refused(self):
        with self.assertRaises(ValueError):
            seed.seed(self.refs, {}, ["compendium"])


if __name__ == "__main__":
    unittest.main()
