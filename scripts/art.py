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

    def mask(al, size):
        o = np.zeros((*al.shape, 4), "uint8")
        o[..., :3] = 255
        o[..., 3] = (al * 255).astype("uint8")
        return Image.fromarray(o).resize((size, size), Image.LANCZOS)

    # mipmaps: the emblem shows at about 38 px, so it is made at 1x, 2x and 3x that size, each downscaled smoothly
    # from the full 460 px, and the browser picks the one for its screen (image-set in site.css)
    for size in (48, 96, 144):
        save(mask(alpha, size), f"art/emblem-{size}.png", optimize=True)
        save(mask(eyes, size), f"art/eyes-{size}.png", optimize=True)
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


# The photo in two tones, one per colour scheme: dark ink to pale Greek-French sky blue by day, night to lilac
# after dark. Tinting the whole picture leaves the flash's red eyes as plain dark, with no patch to see.
PHOTO_TONES = {"light": ((16, 38, 66), (196, 222, 240)), "dark": ((24, 16, 48), (214, 196, 240))}
EYES = [(490, 665), (745, 578)]   # pupil centres in assets/me.png (1421 px square)


def me_photos():
    im = Image.open(SRC / "me.png")   # background cut out (rembg, birefnet-portrait), original colours
    a = np.asarray(im.convert("RGBA")).astype(float)
    R, G, B, alpha = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    lum = 0.30 * R + 0.59 * G + 0.11 * B
    yy, xx = np.mgrid[0:lum.shape[0], 0:lum.shape[1]]
    near = np.zeros(lum.shape, bool)
    for cx, cy in EYES:
        near |= ((xx - cx) ** 2 + (yy - cy) ** 2) < 60 ** 2
    # where the flash turned the pupils red (blue above green, green far below red), darken a little, in tone only
    red = np.clip((B - G + 2) / 14, 0, 1) * np.clip((0.70 - G / np.maximum(R, 1)) / 0.1, 0, 1) * (R > 60) * near
    red = np.asarray(Image.fromarray((red * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3))).astype(float) / 255
    lum = lum * (1 - 0.55 * red)
    solid = lum[alpha > 128]
    lo, hi = np.percentile(solid, 2), np.percentile(solid, 99)
    t = np.clip((lum - lo) / (hi - lo), 0, 1) ** 1.05
    side = min(im.size)
    box = ((im.width - side) // 2, (im.height - side) // 2, (im.width + side) // 2, (im.height + side) // 2)
    for scheme, (dark, light) in PHOTO_TONES.items():
        d, l = np.array(dark, float), np.array(light, float)
        rgba = np.dstack([d + (l - d) * t[..., None], alpha]).clip(0, 255).astype("uint8")
        out = Image.fromarray(rgba, "RGBA").crop(box).resize((240, 240), Image.LANCZOS)
        save(out, f"img/me-{scheme}.webp", quality=85)


def pictures():
    save(Image.open(SRC / "vcs-pfp.png").convert("RGB").resize((84, 84), Image.LANCZOS), "img/vcs.png", optimize=True)
    me_photos()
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
