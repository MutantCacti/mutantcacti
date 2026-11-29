"""Search local clones for screenshot candidates and README text, one entry per project.

    uv run mc-gather ~/code/* --out data/found.json [--sheet data/found.html]

For each directory that is a git checkout: the README's title and first paragraph, and every image that could
be a screenshot, best first. --sheet also writes one HTML page of thumbnails to look through and pick from.
Nothing is copied or uploaded; the output only points at files on this machine.
"""
import argparse
import html
import pathlib
import struct

from .common import IMAGE_TYPES, SKIP_DIRS, first_paragraph, write_json

MIN_BYTES, MAX_BYTES = 8_000, 8_000_000      # smaller is an icon, larger is probably a photo or raw data
GOOD_WORDS = ("screenshot", "screen", "demo", "preview", "figure", "fig", "plot", "result", "docs", "readme")
BAD_WORDS = ("icon", "favicon", "logo", "sprite", "avatar", "emoji", "tile", "texture", "thumb")


def png_size(path):
    with open(path, "rb") as f:
        head = f.read(24)
    return struct.unpack(">II", head[16:24]) if head[:8] == b"\x89PNG\r\n\x1a\n" else None


def images(root):
    for path in root.rglob("*"):
        if path.suffix.lower() in IMAGE_TYPES and not (set(path.relative_to(root).parts[:-1]) & SKIP_DIRS):
            yield path


def score(path, root, readme_text):
    """Higher is more likely a screenshot worth showing. Named in the README beats everything."""
    rel = path.relative_to(root).as_posix().lower()
    size = path.stat().st_size
    if not MIN_BYTES <= size <= MAX_BYTES:
        return None
    points = 0.0
    if path.name.lower() in readme_text or rel in readme_text:
        points += 5
    points += sum(1 for w in GOOD_WORDS if w in rel) - 2 * sum(1 for w in BAD_WORDS if w in rel)
    dims = png_size(path) if path.suffix.lower() == ".png" else None
    if dims:
        w, h = dims
        if w < 300 or h < 200:
            return None
        if 1.2 <= w / h <= 2.4:
            points += 1                      # screen-shaped
    points -= 0.2 * (len(path.relative_to(root).parts) - 1)      # deep files are usually working files
    return points


def project(root, limit=12):
    readme = next((p for p in sorted(root.iterdir()) if p.name.lower().startswith("readme")), None)
    text = readme.read_text(errors="replace") if readme else ""
    title, paragraph = first_paragraph(text)
    scored = [(score(p, root, text.lower()), p) for p in images(root)]
    ranked = sorted(((s, p) for s, p in scored if s is not None), key=lambda sp: (-sp[0], -sp[1].stat().st_mtime))
    return {
        "name": root.name,
        "path": str(root),
        "readme_title": title,
        "readme_paragraph": paragraph,
        "screenshots": [{"file": str(p), "score": round(s, 1)} for s, p in ranked[:limit]],
        "images_seen": len(scored),
    }


def sheet(projects):
    out = ["<!doctype html><meta charset=utf-8><title>Screenshot candidates</title>",
           "<style>body{font:15px system-ui;margin:2rem}img{height:180px;margin:4px;border:1px solid #ccc}"
           "figure{display:inline-block;margin:0 8px 8px 0}figcaption{font:11px monospace;max-width:320px;"
           "overflow-wrap:anywhere}</style>"]
    for p in projects:
        out.append(f"<h2>{html.escape(p['name'])}</h2><p>{html.escape(p['readme_paragraph'] or '')}</p>")
        for s in p["screenshots"]:
            uri = pathlib.Path(s["file"]).as_uri()
            out.append(f"<figure><img src='{uri}' loading=lazy><figcaption>{s['score']} "
                       f"{html.escape(s['file'])}</figcaption></figure>")
    return "\n".join(out) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dirs", nargs="+", type=pathlib.Path)
    ap.add_argument("--out", required=True)
    ap.add_argument("--sheet")
    a = ap.parse_args()
    found = [project(d) for d in a.dirs if (d / ".git").exists()]
    write_json(a.out, found)
    if a.sheet:
        pathlib.Path(a.sheet).write_text(sheet(found))
    print(f"{len(found)} projects, {sum(len(p['screenshots']) for p in found)} screenshot candidates")


if __name__ == "__main__":
    main()
