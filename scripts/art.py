"""Builds the site's pictures and fonts into public/: the emblem and its eyes, the night's stars, the favicon,
the St Andrews VCS picture, the screenshots, and the three fonts cut down to the characters a page can use. Sources are in assets/. Idempotent: it does nothing when
neither the sources nor this file changed since the last build. Run on its own: uv run mc-art."""
import hashlib
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from .util import ROOT, say

SRC = ROOT / "assets"
OUT = ROOT / "public"
STAMP = ROOT / ".wrangler" / "art-stamp"   # outside public/, so it is never uploaded


def fingerprint():
    h = hashlib.sha256(Path(__file__).read_bytes())
    for p in sorted(SRC.rglob("*")):
        if p.is_file():
            h.update(p.relative_to(SRC).as_posix().encode())
            h.update(p.read_bytes())
    return h.hexdigest()


def save(im, rel, **kw):
    path = OUT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    im.save(buf, path.suffix.lstrip(".").upper().replace("JPG", "JPEG"), **kw)
    path.write_bytes(buf.getvalue())


def emblem():
    """Two masks cut from the GitHub avatar: the whole emblem, and its three eyes with a soft halo."""
    a = np.asarray(Image.open(SRC / "avatar.png").convert("RGB")).astype(float)
    background = np.array([46, 34, 47.0])
    alpha = np.clip((np.abs(a - background).max(axis=2) - 18) / 70, 0, 1)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    centre = (xx > 150) & (xx < 310) & (yy > 150) & (yy < 280)
    eye = np.clip((a[:, :, 0] - 95) / 60, 0, 1) * centre      # the eyes are the only place the red channel rises
    halo = np.asarray(Image.fromarray((eye * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5))).astype(float) / 255
    eyes = np.clip(eye + halo * 1.6, 0, 1)

    def mask(al, size=300):
        o = np.zeros((*al.shape, 4), "uint8")
        o[..., :3] = 255
        o[..., 3] = (al * 255).astype("uint8")
        return Image.fromarray(o).resize((size, size), Image.LANCZOS)

    save(mask(alpha), "art/emblem.png", optimize=True)
    save(mask(eyes), "art/eyes.png", optimize=True)
    # the favicon: the emblem in turquoise on the night sky
    icon = Image.new("RGBA", (64, 64), (11, 20, 47, 255))
    shape = mask(alpha, 56)
    icon.paste(Image.new("RGBA", (56, 56), (29, 251, 222, 255)), (4, 4), shape)
    save(icon, "art/favicon.png", optimize=True)


def stars():
    """A sparse tile of single-pixel stars and four plus-shaped sparkles, drawn pixel by pixel."""
    rng = np.random.default_rng(3)
    rng.random((128, 128))
    rng.random((128, 128))      # two draws the grain once used, kept so the stars stay where they were
    w, h = 400, 240
    t = np.zeros((h, w, 4), "uint8")

    def px(x, y, al, c=(225, 242, 249)):
        if 0 <= x < w and 0 <= y < h and al > t[y, x, 3]:
            t[y, x] = (*c, al)

    for _ in range(46):
        x = int(rng.integers(0, w))
        y = int((rng.random() ** 2.2) * h * 0.95)
        px(x, y, int(rng.integers(70, 170) * (1 - y / h * 0.7)))
    for x, y in [(52, 18), (301, 40), (188, 9), (356, 96)]:
        px(x, y, 235, (255, 255, 255))
        for dx, dy in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
            px(x + dx, y + dy, 110)
    save(Image.fromarray(t), "art/stars.png", optimize=True)


def pictures():
    save(Image.open(SRC / "vcs-pfp.png").convert("RGB").resize((84, 84), Image.LANCZOS), "img/vcs.png", optimize=True)
    # my photo for the profile column, square, at twice its largest display size; keeps transparency if the source has it
    me = Image.open(SRC / "me.png")   # background cut out (rembg, birefnet-portrait), red-eye corrected
    me = me.convert("RGBA" if me.mode in ("RGBA", "LA", "P") else "RGB")
    side = min(me.size)
    me = me.crop(((me.width - side) // 2, (me.height - side) // 2, (me.width + side) // 2, (me.height + side) // 2))
    save(me.resize((240, 240), Image.LANCZOS), "img/me.webp", quality=85)
    for p in sorted((SRC / "shots").iterdir()):
        im = Image.open(p).convert("RGB")
        im.thumbnail((1100, 1100), Image.LANCZOS)
        save(im, f"shots/{p.stem}.webp", quality=80)


# Latin, Latin-1 (é, £, µ, °), and the punctuation the text uses (– — ‘ ’ “ ” • … € ™ →).
CHARACTERS = "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2010-2027,U+2030-203A,U+20AC,U+2122,U+2190-2193,U+2212"
FONTS = [   # source in assets/fonts, published name, the weights (or axes) pages use
    ("AtkinsonHyperlegibleNext-VariableFont_wght.ttf", "atkinson.woff2", (400, 700)),
    ("NotoSans-VariableFont_wdth_wght.ttf", "noto-sans.woff2", {"wght": (400, 600), "wdth": 100}),   # wordmark, dates, figures
]


def fonts():
    """Each font cut to CHARACTERS, a variable font narrowed to the weights used, saved as woff2."""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    out = OUT / "fonts"
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.woff2"):          # a font no longer listed is not published
        if old.name not in {name for _, name, _ in FONTS}:
            old.unlink()
    for src, name, weights in FONTS:
        font = TTFont(SRC / "fonts" / src)
        if weights:
            axes = weights if isinstance(weights, dict) else {"wght": weights}
            limits = {k: (v if not isinstance(v, tuple) or v[0] != v[1] else v[0]) for k, v in axes.items()}
            font = instancer.instantiateVariableFont(font, limits)
            buf = io.BytesIO()     # reload the instance, so the subsetter reads finished tables
            font.save(buf)
            buf.seek(0)
            font = TTFont(buf)
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        opts.name_IDs = ["*"]           # keeps the licence and copyright notices inside the file
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=subset.parse_unicodes(CHARACTERS))
        sub.subset(font)
        font.flavor = "woff2"
        font.save(out / name)


def build(force=False):
    want = fingerprint()
    if not force and STAMP.exists() and STAMP.read_text() == want:
        return
    say("Building pictures")
    emblem()
    stars()
    pictures()
    fonts()
    STAMP.parent.mkdir(parents=True, exist_ok=True)
    STAMP.write_text(want)


def main():
    import sys
    build(force="--force" in sys.argv)
