"""mc-test: every check, or one group.

    uv run mc-test            unit, types, pages, parity
    uv run mc-test unit       the Python tools' unit tests
    uv run mc-test types      TypeScript typecheck
    uv run mc-test pages      serve the site locally and check every page on desktop and phone, light and dark
    uv run mc-test parity     the same site against the prototype in prototype/index.html

pages and parity run the Worker with its own local database (in .wrangler/test), loaded from seed.sql, and
without a GitHub token, so they read the fixture and give the same answer every time.
"""
import contextlib
import shutil
import subprocess
import sys
import time
import unittest
import urllib.request

from . import art
from .util import ROOT, TEST_PORT, TEST_STATE, load_local, run, say

BASE = f"http://localhost:{TEST_PORT}"
PROTOTYPE = (ROOT / "prototype" / "index.html").as_uri()
VIEWS = [("desktop", 1200, 900), ("phone", 400, 860)]
SCHEMES = ["light", "dark"]
PRIVATE = ["nand-evolver", "gamejam"]       # private in the fixture; their GitHub links must never appear
PIXEL_TOLERANCE = 0.01                       # parity: at most 1% of pixels may differ from the prototype


# ---------- groups ----------

def unit():
    say("Unit tests")
    suite = unittest.defaultTestLoader.loadTestsFromName("scripts.test_scripts")
    return unittest.TextTestRunner(verbosity=1).run(suite).wasSuccessful()


def types():
    say("Typecheck")
    return run(["npx", "--no-install", "tsc", "--noEmit"], check=False).returncode == 0


@contextlib.contextmanager
def server():
    art.build()
    if TEST_STATE.exists():
        shutil.rmtree(TEST_STATE)
    load_local(TEST_STATE)
    cmd = ["npx", "--no-install", "wrangler", "dev", "--port", str(TEST_PORT), "--persist-to", str(TEST_STATE),
           "--var", "GITHUB_TOKEN:"]
    proc = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    try:
        for _ in range(120):
            try:
                urllib.request.urlopen(BASE + "/robots.txt", timeout=2)
                break
            except Exception:
                if proc.poll() is not None:
                    sys.exit("wrangler dev stopped:\n" + proc.stderr.read())
                time.sleep(0.5)
        else:
            sys.exit("wrangler dev did not answer within 60 s")
        yield
    finally:
        proc.terminate()
        try:
            proc.wait(10)
        except subprocess.TimeoutExpired:
            proc.kill()


@contextlib.contextmanager
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        path = shutil.which("chromium") or shutil.which("chromium-browser")
        b = p.chromium.launch(executable_path=path) if path else p.chromium.launch()
        try:
            yield b
        finally:
            b.close()


def ref_names():
    """Every ref with a page, from the sitemap."""
    body = urllib.request.urlopen(BASE + "/sitemap.xml").read().decode()
    paths = [line.split("<loc>")[1].split("</loc>")[0].removeprefix("https://mutantcacti.com") for line in body.splitlines() if "<loc>" in line]
    return [p.lstrip("/") for p in paths if p not in ("/", "/resume")]


class Checks:
    def __init__(self):
        self.failures = []

    def check(self, ok, what):
        if not ok:
            self.failures.append(what)
            print(f"  \033[31mfail\033[0m {what}")

    def done(self, title):
        if self.failures:
            say(f"{title}: {len(self.failures)} failed")
            return False
        say(f"{title}: all passed")
        return True


def pages():
    say("Pages")
    c = Checks()
    with server(), browser() as b:
        names = ref_names()
        c.check(len(names) >= 20, f"sitemap lists {len(names)} refs")
        robots = urllib.request.urlopen(BASE + "/robots.txt").read().decode()
        c.check("Sitemap:" in robots, "robots.txt points at the sitemap")
        for view, w, h in VIEWS:
            for scheme in SCHEMES:
                page = b.new_page(viewport={"width": w, "height": h}, color_scheme=scheme)
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: m.type == "error" and errors.append(m.text))
                for path in ["/", "/resume", *("/" + n for n in names)]:
                    where = f"{path} ({view}, {scheme})"
                    res = page.goto(BASE + path, wait_until="networkidle")
                    c.check(res and res.status == 200, f"{where} answers 200")
                    c.check(page.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, f"{where} has no sideways scroll")
                    broken = page.evaluate("[...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.src)")
                    c.check(not broken, f"{where} images load {broken}")
                    for priv in PRIVATE:
                        c.check(page.locator(f'a[href*="/{priv}"][href*="github.com"]').count() == 0, f"{where} has no GitHub link for private {priv}")
                    if scheme == "light" and view == "desktop":
                        c.check(page.title() != "", f"{where} has a title")
                        c.check(page.locator('meta[name="description"]').count() == 1, f"{where} has a description")
                        c.check(page.locator('link[rel="canonical"]').count() == 1, f"{where} has a canonical link")
                        c.check(page.locator("h1").count() == 1, f"{where} has one h1")
                c.check(not errors, f"no script or console errors ({view}, {scheme}): {errors[:3]}")
                # the résumé opens over the page, with Close exactly where Résumé was
                page.goto(BASE + "/", wait_until="networkidle")
                before = page.locator("nav .open").bounding_box()
                page.click("nav .open")
                c.check(page.evaluate("document.getElementById('cv').open"), f"résumé opens ({view}, {scheme})")
                after = page.locator("#shut").bounding_box()
                c.check(before and after and abs(before["x"] - after["x"]) < 1 and abs(before["y"] - after["y"]) < 1,
                        f"Close sits where Résumé was ({view}, {scheme})")
                page.close()
        res = urllib.request.Request(BASE + "/no-such-page")
        try:
            urllib.request.urlopen(res)
            c.check(False, "an unknown page answers 404")
        except urllib.error.HTTPError as e:
            c.check(e.code == 404, "an unknown page answers 404")
    return c.done("Pages")


# ---------- parity with the prototype ----------

TEXT_PARTS = ["#top", "#list", "#me", "#rest"]


def text(page, selector):
    """The words in an element, with runs of white space collapsed (source indentation is not rendered)."""
    return " ".join(page.locator(selector).text_content().split())


def differ(a_png, b_png):
    """Share of pixels that differ by more than a little, between two screenshots of the same size."""
    import io
    import numpy as np
    from PIL import Image
    a = np.asarray(Image.open(io.BytesIO(a_png)).convert("RGB")).astype(int)
    b = np.asarray(Image.open(io.BytesIO(b_png)).convert("RGB")).astype(int)
    if a.shape != b.shape:
        h, w = min(a.shape[0], b.shape[0]), min(a.shape[1], b.shape[1])
        rows = abs(a.shape[0] - b.shape[0]) * w
        a, b = a[:h, :w], b[:h, :w]
        return ((np.abs(a - b).max(axis=2) > 24).sum() + rows) / (h * w + rows)
    return (np.abs(a - b).max(axis=2) > 24).mean()


def parity():
    say("Parity with prototype/index.html")
    c = Checks()
    with server(), browser() as b:
        names = ref_names()
        for view, w, h in VIEWS:
            for scheme in SCHEMES:
                ours = b.new_page(viewport={"width": w, "height": h}, color_scheme=scheme)
                theirs = b.new_page(viewport={"width": w, "height": h}, color_scheme=scheme)
                ours.goto(BASE + "/", wait_until="networkidle")
                theirs.goto(PROTOTYPE, wait_until="networkidle")
                where = f"({view}, {scheme})"
                if scheme == "light":
                    for part in TEXT_PARTS:
                        c.check(text(ours, part) == text(theirs, part), f"home {part} text matches {where}")
                    c.check(text(ours, "#cv .sheet") == text(theirs, "#cv .sheet"), f"résumé text matches {where}")
                share = differ(ours.screenshot(full_page=True), theirs.screenshot(full_page=True))
                print(f"  home {where}: {share:.2%} of pixels differ")
                c.check(share <= PIXEL_TOLERANCE, f"home looks the same {where}: {share:.2%} of pixels differ")
                if scheme == "light" and view == "desktop":
                    for n in names:
                        ours.goto(f"{BASE}/{n}", wait_until="networkidle")
                        theirs.goto(f"{PROTOTYPE}#/{n}", wait_until="networkidle")
                        c.check(text(ours, "#ref") == text(theirs, "#ref"), f"/{n} text matches")
                ours.close()
                theirs.close()
    return c.done("Parity")


GROUPS = {"unit": unit, "types": types, "pages": pages, "parity": parity}


def all_tests():
    return all([GROUPS[g]() for g in GROUPS])


def main():
    picked = sys.argv[1:] or list(GROUPS)
    unknown = [g for g in picked if g not in GROUPS]
    if unknown:
        sys.exit(f"unknown group {unknown[0]}; groups: {', '.join(GROUPS)}")
    results = [GROUPS[g]() for g in picked]
    sys.exit(0 if all(results) else 1)
