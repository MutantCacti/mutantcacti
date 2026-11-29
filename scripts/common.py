"""Shared pieces for the mutantcacti.com scripts. Standard library only."""
import json
import pathlib
import re

IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
SKIP_DIRS = {".git", "node_modules", "dist", "build", ".venv", "venv", "__pycache__", ".next", "target"}
# A field is "missing" for the admin page when it is absent or empty.
FIELDS = ("notes", "screenshots")


def read_json(path, default=None):
    path = pathlib.Path(path)
    return json.loads(path.read_text()) if path.exists() else default


def write_json(path, value):
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


def public_view(repo):
    """What the site may keep from a GitHub repository record.

    A private repository gives its name, that it is private, and its push date. Its description, link and
    anything else from GitHub are dropped here, at the source, so no later step can show them by mistake.
    """
    private = bool(repo.get("private"))
    return {
        "name": repo["name"],
        "owner": repo["owner"]["login"] if isinstance(repo.get("owner"), dict) else repo.get("owner", ""),
        "is_private": private,
        "pushed_at": (repo.get("pushed_at") or "")[:10],
        "github_url": None if private else repo.get("html_url"),
        "description": None if private else (repo.get("description") or None),
    }


def first_paragraph(markdown):
    """A README's title and its first paragraph of prose, skipping badges, images, HTML and headings."""
    title, lines, started = None, [], False
    for raw in markdown.splitlines():
        line = raw.strip()
        if title is None and line.startswith("# "):
            title = line[2:].strip()
            continue
        if not started:
            if not line or line.startswith(("#", "<", "![", "[![", "---", "```", "|", ">")):
                continue
            started = True
        elif not line or line.startswith(("#", "```", "|")):
            break
        lines.append(line)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", " ".join(lines))     # links become their text
    return title, re.sub(r"[*_`]", "", text).strip() or None
