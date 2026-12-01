"""mc-test: every check, or one group.

    uv run mc-test            unit, types, privacy, pages, admin
    uv run mc-test unit       the Python tools' unit tests and the résumé's (node --test tests/)
    uv run mc-test types      TypeScript typecheck
    uv run mc-test pages      serve the site locally and check every page on desktop and phone, light and dark
    uv run mc-test privacy    no email or phone number in the built Worker or its résumé, including the live doc
    uv run mc-test admin      /admin: shut without Access, then every edit, tick, upload and refusal with it

pages and admin run the Worker with its own local database (in .wrangler/test), loaded from seed.sql, and
with tests/fixtures/github.json in place of GitHub and the résumé copy in place of the doc, so they give the
same answer every time.
"""
import contextlib
import json
import re
import shutil
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request

from . import art
from .util import ROOT, TEST_PORT, TEST_STATE, load_local, run, say

BASE = f"http://localhost:{TEST_PORT}"
# GitHub's answer for tests, handed to the Worker as a variable; it is never part of the deployed Worker
FIXTURE = json.dumps(json.loads((ROOT / "tests" / "fixtures" / "github.json").read_text()), separators=(",", ":"), ensure_ascii=False)
VIEWS = [("desktop", 1200, 900), ("phone", 400, 860)]
SCHEMES = ["light", "dark"]
PRIVATE = ["nand-evolver", "gamejam"]       # private in the fixture; their GitHub links must never appear

# The same patterns as src/stores/resume-parse.ts.
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
PHONE = re.compile("|".join([
    r"(?:\+|(?<![\d.,])0)(?:[\s().-]*\d){8,}",
    r"\(\d{1,5}\)\s*\d{3,4}[\s.-]?\d{3,4}",
    r"(?<![\d.,:/-])(?!(?:19|20)\d\d[\s.-](?:19|20)\d\d)\d{4}[\s.-]\d{4}(?![\d.,:/-])",
    r"(?<!\d)(?:\d[\s.-]?){10,}",
]))
POSTCODE = re.compile(r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b")
ADDRESS = re.compile(r"\b\d{1,4}[A-Za-z]?,?\s+(?:[A-Z][a-z'’]+\s+){1,3}(?:Street|Road|Drive|Avenue|Lane|Crescent|Wynd)\b")
NOT_PHONES = re.compile(r"\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b|https?://\S+")
# The one address the site shows on purpose: in the profile beside the emblem (src/site.ts). Never in the résumé.
PROFILE_EMAIL = "mutantcacti@gmail.com"
RESUME_DOC = "1e8cOt9UXZnNmj4_GXbxso5j6i0bwbrzC9m8USY-2_q0"


def private_in(text, allow_profile=False):
    """Every email address, phone number and postcode in text."""
    found = PHONE.findall(NOT_PHONES.sub(" ", text)) + POSTCODE.findall(text) + ADDRESS.findall(text)
    found += [e for e in EMAIL.findall(text) if not (allow_profile and e == PROFILE_EMAIL)]
    return found


# ---------- groups ----------

def unit():
    say("Unit tests")
    suite = unittest.defaultTestLoader.loadTestsFromName("scripts.test_scripts")
    python = unittest.TextTestRunner(verbosity=1).run(suite).wasSuccessful()
    node = run(["node", "--test", "tests/"], check=False).returncode == 0
    return python and node


def privacy():
    """The Worker as it would be deployed, and the résumé as it is in Drive right now."""
    say("Privacy")
    c = Checks()
    out = ROOT / ".wrangler" / "bundle"
    if out.exists():
        shutil.rmtree(out)
    run(["npx", "--no-install", "wrangler", "deploy", "--dry-run", "--outdir", out], check=False, capture_output=True)
    files = [p for p in out.rglob("*") if p.is_file() and p.suffix in (".js", ".mjs", ".map", ".txt", ".md", ".json")]
    c.check(files, "the Worker builds")
    c.check("ADMIN_DEV" not in (ROOT / "wrangler.jsonc").read_text(), "the local /admin bypass is not in wrangler.jsonc")
    for p in files:
        text = p.read_text(errors="ignore")
        if p.suffix in (".js", ".mjs", ".map"):
            # Libraries (Puppeteer) are full of version numbers that look like phone numbers, so phone numbers are
            # looked for in our own code, read back out of the source map; email addresses in the whole bundle.
            emails = [e for e in EMAIL.findall(text) if e != PROFILE_EMAIL]
            c.check(not emails, f"no email address in the built Worker ({p.name}): {emails[:3]}")
            continue
        hits = private_in(text, allow_profile=True)
        c.check(not hits, f"no email or phone number in the built Worker ({p.name}): {hits[:3]}")
    maps = [p for p in files if p.suffix == ".map"]
    c.check(maps, "the built Worker has a source map")
    for m in maps:
        data = json.loads(m.read_text())
        ours = [(src, body) for src, body in zip(data["sources"], data.get("sourcesContent") or []) if "node_modules" not in src]
        c.check(ours, f"the source map holds our own files ({m.name})")
        for src, body in ours:
            hits = private_in(body or "", allow_profile=True)
            c.check(not hits, f"no email or phone number in {src}: {hits[:3]}")
    for p in (ROOT / "public").rglob("*"):
        if p.is_file() and p.suffix in (".css", ".js", ".html", ".txt", ".json", ".svg"):
            hits = private_in(p.read_text(errors="ignore"))
            c.check(not hits, f"no email or phone number in public/{p.relative_to(ROOT / 'public')}: {hits[:3]}")
    # The live doc does hold them; what the Worker makes of it must not.
    try:
        md = urllib.request.urlopen(f"https://docs.google.com/document/d/{RESUME_DOC}/export?format=md", timeout=20).read().decode()
    except Exception as e:
        print(f"  (skipped the live doc: {e})")
        return c.done("Privacy")
    script = ("import { render } from './src/stores/resume-parse.ts';"
              "let s = ''; for await (const b of process.stdin) s += b;"
              "process.stdout.write(JSON.stringify([render(s), render(s, { page: true })]))")
    res = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, input=md, capture_output=True, text=True)
    c.check(res.returncode == 0, f"the live doc renders: {res.stderr.strip()[-200:]}")
    if res.returncode == 0:
        for html in json.loads(res.stdout):
            c.check(not private_in(html), f"no email or phone number in the live doc's résumé: {private_in(html)[:3]}")
            c.check('<h3>EDUCATION</h3>' in html and 'class="job"' in html, "the live doc keeps its sections and entries")
    return c.done("Privacy")


def types():
    say("Typecheck")
    return run(["npx", "--no-install", "tsc", "--noEmit"], check=False).returncode == 0


@contextlib.contextmanager
def server(*extra):
    art.build()
    if TEST_STATE.exists():
        shutil.rmtree(TEST_STATE)
    load_local(TEST_STATE)
    cmd = ["npx", "--no-install", "wrangler", "dev", "--port", str(TEST_PORT), "--persist-to", str(TEST_STATE),
           "--var", "GITHUB_TOKEN:", "--var", "RESUME_DOC:", "--var", "GITHUB_FIXTURE:" + FIXTURE, *extra]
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
                    html = page.content()
                    c.check(not private_in(html, allow_profile=True), f"{where} has no phone number or other email: {private_in(html, True)[:3]}")
                    sheet = page.locator(".sheet").first
                    if sheet.count():
                        words = sheet.inner_html()
                        c.check(not private_in(words), f"{where} résumé has no email or phone number: {private_in(words)[:3]}")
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
        # the résumé as a file: a PDF, offered as a download, and free of private details like the page
        pdf = urllib.request.urlopen(BASE + "/resume.pdf", timeout=120)
        body = pdf.read()
        c.check(pdf.headers.get("content-type") == "application/pdf" and body[:5] == b"%PDF-", "/resume.pdf is a PDF")
        c.check("attachment" in (pdf.headers.get("content-disposition") or ""), "/resume.pdf downloads as a file")
        import io
        from pypdf import PdfReader
        words = "".join(page.extract_text() for page in PdfReader(io.BytesIO(body)).pages)
        c.check(not private_in(words), f"/resume.pdf has no email or phone number: {private_in(words)[:3]}")
        c.check("EDUCATION" in words and "Download PDF" not in words, "/resume.pdf holds the résumé and not the button")
        # the résumé: Download PDF sits just left of Close, the same kind of link; the sheet starts with the name
        for w in (400, 1200):
            page = b.new_page(viewport={"width": w, "height": 860})
            for path, where in [("/resume", f"on /resume ({w})"), ("/shelf", f"over /shelf ({w})")]:
                page.goto(BASE + path, wait_until="networkidle")
                if path != "/resume":
                    page.click("nav .open")
                c.check(page.evaluate("document.getElementById('cv').matches(':modal')"), f"the résumé is open full screen {where}")
                pdf_link, close = page.locator(".cv .tools a.shut"), page.locator("#shut")
                c.check(pdf_link.is_visible() and pdf_link.get_attribute("href") == "/resume.pdf", f"Download PDF is shown {where}")
                a, z = pdf_link.bounding_box(), close.bounding_box()
                c.check(a and z and abs(a["y"] - z["y"]) < 2 and 0 < z["x"] - (a["x"] + a["width"]) < 40, f"Download PDF is just left of Close {where}")
                style = "e => [getComputedStyle(e).fontFamily, getComputedStyle(e).fontSize, getComputedStyle(e).color]"
                c.check(pdf_link.evaluate(style) == close.evaluate(style), f"Download PDF looks like Close {where}")
                first = page.evaluate("document.querySelector('#cv .sheet').firstElementChild.id")
                c.check(first == "cv-name", f"the sheet starts with the name {where}")
                page.click("#shut")
                expected = "/" if path == "/resume" else path
                try:
                    page.wait_for_function(f"!document.getElementById('cv').open && location.pathname == {json.dumps(expected)}", timeout=3000)
                    ok = True
                except Exception:
                    ok = False
                c.check(ok, f"Close leaves the visitor on {expected} {where} (at {page.evaluate('location.pathname')})")
            page.close()
        # opening it changes the address, and Back closes it
        page = b.new_page(viewport={"width": 1200, "height": 860})
        page.goto(BASE + "/shelf", wait_until="networkidle")
        page.click("nav .open")
        c.check(page.evaluate("location.pathname") == "/resume", "the address reads /resume while it is open")
        page.go_back()
        page.wait_for_function("!document.getElementById('cv').open")
        c.check(page.evaluate("location.pathname") == "/shelf", "Back closes it and returns to the page")
        # the sky fills the window on a short page, with no frame
        page.goto(BASE + "/nand-evolver", wait_until="networkidle")
        c.check(page.evaluate("document.body.getBoundingClientRect().height >= innerHeight && getComputedStyle(document.body).marginTop == '0px'"),
                "the background fills the window on a short page")
        # suggestions at the foot of a page all have pictures
        c.check(page.evaluate("[...document.querySelectorAll('.recs .rec')].every(a => a.querySelector('img'))"), "every suggestion has a picture")
        page.close()
        # pictures on a project page open the gallery full screen; Escape closes it and focus comes back
        page = b.new_page(viewport={"width": 1200, "height": 860})
        page.goto(BASE + "/shelf", wait_until="networkidle")
        page.click(".gallery .gitem")
        c.check(page.evaluate("document.querySelector('dialog.viewer').open") and page.locator(".vstage img").count() == 1, "a picture opens the gallery")
        c.check(page.locator(".vcount").inner_text() == "1 of 1" and page.locator(".vthumb").count() == 1, "the gallery counts and lists its pictures")
        c.check(page.locator('.vstrip [role="listitem"]').count() == 0 and page.locator('.vthumb[aria-current="true"]').count() == 1,
                "gallery thumbnails are plain buttons, the current one marked")
        said = page.locator(".vsay").text_content()
        c.check(said.startswith("1 of 1: ") and len(said) > 8, f"the gallery tells a screen reader the position and the description ({said!r})")
        page.keyboard.press("Escape")
        c.check(not page.evaluate("document.querySelector('dialog.viewer').open"), "Escape closes the gallery")
        c.check(page.evaluate("document.activeElement.classList.contains('gitem')"), "focus returns to the picture")
        page.close()
        # the light/dark switch: flips the page, swaps the photo, and is remembered
        page = b.new_page(viewport={"width": 1200, "height": 860}, color_scheme="light")
        page.goto(BASE + "/", wait_until="networkidle")
        c.check(page.locator("#theme").is_visible() and page.locator("#theme").inner_text() == "Dark mode", "the switch offers dark mode in light mode")
        c.check(page.locator("nav #theme").count() == 0 and page.locator("footer.foot #theme").count() == 1, "the switch sits at the foot of the page, not in the nav")
        page.click("#theme")
        c.check(page.evaluate("document.documentElement.dataset.theme") == "dark" and page.locator(".photo .for-dark").is_visible()
                and not page.locator(".photo .for-light").is_visible(), "the switch turns the page dark and swaps the photo")
        page.reload(wait_until="networkidle")
        c.check(page.evaluate("document.documentElement.dataset.theme") == "dark", "the choice is remembered")
        page.close()
        # without JavaScript, /resume is the home page with the résumé open, and Close shuts it
        plain = b.new_page(java_script_enabled=False, viewport={"width": 1200, "height": 860})
        plain.goto(BASE + "/resume", wait_until="networkidle")
        c.check(plain.locator("#cv .sheet h2#cv-name").is_visible() and plain.locator("#top").count() == 1, "without JavaScript /resume shows the résumé over the home page")
        plain.click("#shut")
        c.check(not plain.evaluate("document.getElementById('cv').open"), "and Close shuts it")
        plain.close()
        res = urllib.request.Request(BASE + "/no-such-page")
        try:
            urllib.request.urlopen(res)
            c.check(False, "an unknown page answers 404")
        except urllib.error.HTTPError as e:
            c.check(e.code == 404, "an unknown page answers 404")
    return c.done("Pages")


def text(page, selector):
    """The words in an element, with runs of white space collapsed (source indentation is not rendered)."""
    return " ".join(page.locator(selector).text_content().split())


def post(path, data, origin=BASE):
    """A form post as another site (or no browser at all) would send it."""
    req = urllib.request.Request(BASE + path, data=urllib.parse.urlencode(data).encode(), method="POST",
                                 headers={"origin": origin, "content-type": "application/x-www-form-urlencoded"})
    try:
        return urllib.request.urlopen(req).status
    except urllib.error.HTTPError as e:
        return e.code


def status(path):
    try:
        return urllib.request.urlopen(BASE + path).status
    except urllib.error.HTTPError as e:
        return e.code


def admin():
    say("Admin")
    c = Checks()
    with server():
        for path in ["/admin", "/admin/shelf"]:
            c.check(status(path) == 403, f"{path} is shut without Access")
        c.check(post("/admin/shelf/notes", {"value": "x"}) == 403, "saving is shut without Access")
        c.check("Disallow: /admin" in urllib.request.urlopen(BASE + "/robots.txt").read().decode(), "robots.txt keeps /admin out of search")
    with server("--var", "ADMIN_DEV:1"), browser() as b:
        page = b.new_page(viewport={"width": 1200, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        names = ref_names()
        page.goto(BASE + "/admin", wait_until="networkidle")
        c.check(page.locator(".admin-list li").count() == len(names), f"/admin lists all {len(names)} refs")
        ticked_at_start = page.locator(".tick.on").count()
        c.check(page.locator("li:has(a[href='/admin/shelf']) .tick.on").count() == 0, "shelf starts with nothing ticked")
        c.check(page.locator(".tick").count() == 3 * len(names), "every ref shows its three ticks")
        c.check(post("/admin/shelf/notes", {"value": "x"}, origin="https://elsewhere.example") == 403, "a form posted from another site is refused")

        def flash():
            shown = page.locator(".flash:not([hidden])")
            return shown.first.inner_text() if shown.count() else ""

        def save(target):
            """Press a button and wait for the background save to land (admin.js swaps in the fresh section)."""
            before = page.evaluate("Number(document.body.dataset.saves || 0)")
            (page.locator(target) if isinstance(target, str) else target).click()
            page.wait_for_function(f"Number(document.body.dataset.saves || 0) > {before}")

        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        page.fill('textarea[name="value"]', "Sends a thing to me, from any device.")
        save("text=Save notes")
        c.check("saved" in flash(), "notes save")
        page.fill('form[action$="/title"] input[name="value"]', "Shelf")
        save("text=Save title")
        page.goto(BASE + "/shelf", wait_until="networkidle")
        c.check(page.locator("h1").inner_text() == "Shelf", "a saved title shows on the page")
        c.check("Sends a thing to me" in page.locator(".notes").inner_text(), "saved notes show on the page")
        c.check(page.evaluate("!!(document.querySelector('#ref .notes').compareDocumentPosition(document.querySelector('#ref .gallery')) & Node.DOCUMENT_POSITION_FOLLOWING)"),
                "notes come before the first picture")
        page.goto(BASE + "/", wait_until="networkidle")
        c.check("Sends a thing to me" in page.locator("#p-shelf").inner_text(), "notes replace GitHub's description on the home page")

        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        save('form.tickform:has(input[value="notes"]) button')
        c.check("ticked" in flash() and page.locator('button.tickbutton.on').count() == 1, "a field ticks")
        page.goto(BASE + "/admin", wait_until="networkidle")
        row = page.locator("li:has(a[href='/admin/shelf'])")
        c.check(row.locator(".tick.on").inner_text().strip() == "✓ Notes", "the list shows the tick")
        c.check(page.locator(".tick.on").count() == ticked_at_start + 1, "ticking one field ticks nothing else")
        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        save('form.tickform:has(input[value="notes"]) button')
        c.check("unticked" in flash() and page.locator('button.tickbutton.on').count() == 0, "and unticks")

        for bad in ["Call me on +44 7700 900123", "write to someone@example.org", "KY16 9ZZ"]:
            writing = "A long description written with care. " + bad + " And more after it."
            page.fill('textarea[name="value"]', writing)
            save("text=Save notes")
            c.check(flash().startswith("Not saved"), f"notes holding {bad!r} are refused")
            box = page.locator('#field-notes textarea[name="value"]')
            c.check(box.input_value() == writing, f"a refused save keeps every word in the box ({bad!r})")
            chosen = page.evaluate("(() => { const t = document.querySelector('#field-notes textarea'); return t.value.slice(t.selectionStart, t.selectionEnd) })()")
            c.check(bad.split()[-1] in chosen or chosen in bad, f"the refused part is selected ({chosen!r})")
        # unsaved writing survives a reload
        page.fill('#field-notes textarea[name="value"]', "Draft that was never saved.")
        page.reload(wait_until="networkidle")
        c.check(page.locator('#field-notes textarea[name="value"]').input_value() == "Draft that was never saved.", "unsaved writing comes back after a reload")
        c.check("put back" in page.locator("#field-notes .flash").inner_text(), "and says it was put back")
        page.evaluate("localStorage.clear()")
        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        page.goto(BASE + "/shelf", wait_until="networkidle")
        c.check("Sends a thing to me" in page.locator(".notes").inner_text(), "a refused save leaves the notes as they were")

        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        before = page.locator(".media li").count()
        page.set_input_files('form.upload input[name="file"]', str(ROOT / "assets" / "vcs-pfp.png"))
        page.fill('form.upload textarea[name="alt"]', "A test picture")
        save("form.upload button")
        c.check(flash() == "Added." and page.locator(".media li").count() == before + 1, "a picture uploads")
        page.fill('form.link input[name="url"]', "https://youtu.be/dQw4w9WgXcQ")
        page.fill('form.link textarea[name="alt"]', "A test video")
        save("form.link button")
        c.check(page.locator(".media li").count() == before + 2, "a YouTube link adds a video")
        page.fill('form.link input[name="url"]', "https://example.com/a.png")
        page.fill('form.link textarea[name="alt"]', "mail me at someone@example.org")
        save("form.link button")
        c.check(flash().startswith("Not saved") and page.locator(".media li").count() == before + 2, "alt text with an email is refused")
        page.set_input_files('form.upload input[name="file"]', str(ROOT / "tests" / "fixtures" / "page.html"))
        page.fill('form.upload textarea[name="alt"]', "A test page")
        save("form.upload button")
        c.check(page.locator('.media li .preview.link', has_text="Interactive page").count() == 1, "an HTML file uploads as an interactive page")
        page.goto(BASE + "/shelf", wait_until="networkidle")
        frame = page.locator('.gallery .embed iframe')
        c.check(frame.count() == 1 and "allow-scripts" in (frame.get_attribute("sandbox") or "") and "allow-same-origin" not in (frame.get_attribute("sandbox") or ""),
                "the page shows in a sealed frame")
        embed_src = frame.get_attribute("src") if frame.count() else "/media/none"
        with urllib.request.urlopen(BASE + embed_src) as res:
            c.check("sandbox" in (res.headers.get("content-security-policy") or ""), "the page is served sealed even on its own")
        page.wait_for_timeout(500)
        c.check(page.title() != "reached", "the page's script cannot reach the site")
        page.goto(BASE + "/shelf", wait_until="networkidle")
        upload = page.locator('.gallery img[src^="/media/"]')
        c.check(upload.count() == 1 and page.evaluate("[...document.querySelectorAll('.gallery img')].every(i => i.naturalWidth > 0)"), "the upload shows on the page")
        c.check(page.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]').count() == 1, "the video shows on the page")
        src = upload.get_attribute("src") if upload.count() else "/media/none"

        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        last = page.locator(".media li").count() - 1
        save(page.locator(".media li").nth(last).locator("text=Up"))
        c.check(page.locator(".media li").nth(last - 1).locator('textarea[name="alt"]').input_value() == "A test page", "media moves up")
        # Delete asks first; Keep it changes nothing, Delete deletes
        page.locator('.media li:has(img[src^="/media/"]) form.remove button').click()
        page.click('dialog.confirm button[value="no"]')
        c.check(page.locator('.media li:has(img[src^="/media/"])').count() == 1, "Keep it in the Delete box changes nothing")
        before_saves = page.evaluate("Number(document.body.dataset.saves || 0)")
        page.locator('.media li:has(img[src^="/media/"]) form.remove button').click()
        page.click('dialog.confirm button[value="yes"]')
        page.wait_for_function(f"Number(document.body.dataset.saves || 0) > {before_saves}")
        c.check(page.locator('.media li .preview.link').count() >= 1, "a linked item shows its link where a picture would be")
        c.check(status(src) == 404, "removing an upload deletes its file")
        # saving keeps the page still: no reload, no jump to the top
        page.set_viewport_size({"width": 1200, "height": 500})
        page.goto(BASE + "/admin/shelf", wait_until="networkidle")
        # bring the button fully into view first, so the click itself has no reason to scroll
        page.locator('form.tickform:has(input[value="screenshots"]) button').scroll_into_view_if_needed()
        y = page.evaluate("scrollY")
        page.evaluate("window.marker = 1")
        save('form.tickform:has(input[value="screenshots"]) button')
        c.check(page.evaluate("window.marker") == 1, "saving does not reload the page")
        c.check(abs(page.evaluate("scrollY") - y) < 2, f"saving does not move the page ({y} to {page.evaluate('scrollY')})")
        c.check("ticked" in page.locator("#field-screenshots .flash").inner_text(), "the note shows beside the buttons that saved")
        c.check(post("/admin/shelf/media/0/remove", {"was": "/shots/not-this-one.webp"}) in (200, 303)
                and page.goto(BASE + "/admin/shelf") and page.locator(".media li").count() >= 1, "a button from an out-of-date page changes nothing")
        c.check(not errors, f"no script errors in /admin: {errors[:3]}")
        # without JavaScript the forms still work, and come back to the same section
        plain = b.new_page(java_script_enabled=False, viewport={"width": 1200, "height": 500})
        plain.goto(BASE + "/admin/shelf", wait_until="networkidle")
        plain.locator('form.tickform:has(input[value="screenshots"]) button').click()
        plain.wait_for_load_state("networkidle")
        c.check(plain.url.endswith("#field-screenshots"), "without JavaScript a save returns to its section")
        c.check("unticked" in plain.locator("#field-screenshots .flash").inner_text(), "and shows its note there")
        plain.close()
        for path in ["/", "/shelf", "/admin", "/admin/shelf"]:
            page.goto(BASE + path, wait_until="networkidle")
            c.check(not private_in(page.content(), allow_profile=True), f"{path} holds no email or phone number after the edits")
        page.close()
    return c.done("Admin")


GROUPS = {"unit": unit, "types": types, "privacy": privacy, "pages": pages, "admin": admin}


def all_tests():
    return all([GROUPS[g]() for g in GROUPS])


def main():
    picked = sys.argv[1:] or list(GROUPS)
    unknown = [g for g in picked if g not in GROUPS]
    if unknown:
        sys.exit(f"unknown group {unknown[0]}; groups: {', '.join(GROUPS)}")
    results = [GROUPS[g]() for g in picked]
    sys.exit(0 if all(results) else 1)
