#!/usr/bin/env python3
"""Génère les actifs de marque Onyx Boot (SVG + PNG + source d'icônes).

Le logo reproduit le visuel officiel fourni : hexagone d'onyx facetté argenté
avec une découpe « play » sombre, et le mot-symbole ONYX en capitales espacées.
Usage : python scripts/onyx-brand/generate.py (nécessite Pillow).
"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]

# --- Géométrie (viewBox 1024 x 1024) --------------------------------------
T = (512, 60)
UR = (900, 285)
LR = (900, 655)
B = (512, 880)
LL = (124, 655)
UL = (124, 285)
t = (512, 182)
ur = (794, 342)
lr = (794, 598)
b = (512, 758)
ll = (230, 598)
ul = (230, 342)
P1 = (372, 342)
P2 = (372, 618)
P3 = (722, 480)
HEX = [T, UR, LR, B, LL, UL]
INNER = [t, ur, lr, b, ll, ul]
HOLE = [P1, P2, P3]

# (points, couleur haut, couleur bas)
FACETS = [
    ([UL, T, ul], "#f7f8fa", "#c6ccd4"),
    ([T, t, ul], "#ffffff", "#b3bac4"),
    ([T, UR, t], "#dfe4ea", "#929aa6"),
    ([UR, ur, t], "#f5f7f9", "#b9c1cb"),
    ([UR, LR, ur], "#cbd1d9", "#7e8793"),
    ([LR, lr, ur], "#aeb6c0", "#6a727e"),
    ([LR, B, lr], "#a2a9b4", "#565d68"),
    ([B, b, lr], "#cdd3db", "#737b87"),
    ([B, LL, b], "#99a1ac", "#4c535e"),
    ([LL, ll, b], "#b6bdc7", "#68707c"),
    ([LL, UL, ll], "#bcc3cd", "#6a727e"),
    ([UL, ul, ll], "#f1f3f6", "#9ba3ae"),
]

INNER_BASE = ([t, ur, lr, b, ll, ul], "#2a2e35", "#191c20")
INNER_FACETS = [
    ([ul, t, ur, P3, P1], "#6b737f", "#3e444d"),
    ([ur, lr, P3], "#d2d8e0", "#8e96a2"),
    ([lr, b, ll, P2, P3], "#3a4049", "#24282e"),
    ([ul, ll, P2, P1], "#57606b", "#30363e"),
]
HOLE_FILL = ("#16181c", "#101216")
WORDMARK = [
    ("O", [(262, 962, 40)]),
    ("N", [(374, 1004), (374, 920), (452, 1004), (452, 920)]),
    ("Y", [(516, 920), (555, 966), (594, 920)]),
    ("Y2", [(555, 966), (555, 1004)]),
    ("X", [(636, 920), (706, 1004)]),
    ("X2", [(706, 920), (636, 1004)]),
]


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16))


def mix(a: str, b: str, tval: float) -> tuple[int, int, int]:
    ra, ga, ba = hex_to_rgb(a)
    rb, gb, bb = hex_to_rgb(b)
    return (
        round(ra + (rb - ra) * tval),
        round(ga + (gb - ga) * tval),
        round(ba + (bb - ba) * tval),
    )


# --- SVG -------------------------------------------------------------------
def make_svg(with_wordmark: bool, dark_bg: bool = False) -> str:
    parts: list[str] = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Onyx Boot">',
        "<defs>",
    ]
    for index, (_, c0, c1) in enumerate(FACETS):
        parts.append(
            f'<linearGradient id="f{index}" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></linearGradient>'
        )
    parts.append(
        '<linearGradient id="innerBase" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{INNER_BASE[1]}"/><stop offset="1" stop-color="{INNER_BASE[2]}"/></linearGradient>'
    )
    for index, (_, c0, c1) in enumerate(INNER_FACETS):
        parts.append(
            f'<linearGradient id="i{index}" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{c0}"/><stop offset="1" stop-color="{c1}"/></linearGradient>'
        )
    parts.append(
        f'<linearGradient id="hole" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{HOLE_FILL[0]}"/><stop offset="1" stop-color="{HOLE_FILL[1]}"/></linearGradient>'
    )
    parts.append("</defs>")
    if dark_bg:
        parts.append('<rect width="1024" height="1024" rx="224" fill="#15171b"/>')
        parts.append('<g transform="translate(512 500) scale(0.82) translate(-512 -470)">')
    else:
        parts.append("<g>")
    for index, (pts, _, _) in enumerate(FACETS):
        d = " ".join(f"{x},{y}" for x, y in pts)
        parts.append(f'<polygon points="{d}" fill="url(#f{index})"/>')
    d = " ".join(f"{x},{y}" for x, y in INNER_BASE[0])
    parts.append(f'<polygon points="{d}" fill="url(#innerBase)"/>')
    for index, (pts, _, _) in enumerate(INNER_FACETS):
        d = " ".join(f"{x},{y}" for x, y in pts)
        parts.append(f'<polygon points="{d}" fill="url(#i{index})"/>')
    d = " ".join(f"{x},{y}" for x, y in HOLE)
    parts.append(f'<polygon points="{d}" fill="url(#hole)"/>')
    parts.append(
        f'<path d="M{P1[0]} {P1[1]} L{P3[0]} {P3[1]} L{P2[0]} {P2[1]}" fill="none" stroke="#ffffff" stroke-opacity="0.42" stroke-width="3"/>'
    )
    ridge = " ".join(f"M{a[0]} {a[1]} L{c[0]} {c[1]}" for a, c in zip(HEX, INNER))
    parts.append(
        f'<path d="{ridge}" fill="none" stroke="#ffffff" stroke-opacity="0.5" stroke-width="4.5" stroke-linecap="round"/>'
    )
    inner_outline = " ".join(f"{x},{y}" for x, y in INNER)
    parts.append(
        f'<polygon points="{inner_outline}" fill="none" stroke="#0c0e11" stroke-opacity="0.4" stroke-width="3"/>'
    )
    outer_outline = " ".join(f"{x},{y}" for x, y in HEX)
    parts.append(
        f'<polygon points="{outer_outline}" fill="none" stroke="#ffffff" stroke-opacity="0.2" stroke-width="4"/>'
    )
    parts.append(f'<polygon points="{UL[0]},{UL[1]} {T[0]},{T[1]} {ul[0]},{ul[1]}" fill="#ffffff" opacity="0.16"/>')
    parts.append("</g>")
    if with_wordmark and not dark_bg:
        parts.append(
            '<g fill="none" stroke="#f3f4f6" stroke-width="26" stroke-linejoin="miter" stroke-linecap="butt">'
            '<circle cx="262" cy="962" r="40"/>'
            '<path d="M374 1004 V920 L452 1004 V920"/>'
            '<path d="M516 920 L555 966 L594 920 M555 966 V1004"/>'
            '<path d="M636 920 L706 1004 M706 920 L636 1004"/>'
            "</g>"
        )
    parts.append("</svg>")
    return "\n".join(parts)


# --- PNG (Pillow) ----------------------------------------------------------
def fill_gradient_polygon(image: Image.Image, pts, c0: str, c1: str):
    width, height = image.size
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    x0, x1 = max(0, int(min(xs)) - 1), min(width, int(max(xs)) + 2)
    y0, y1 = max(0, int(min(ys)) - 1), min(height, int(max(ys)) + 2)
    if x1 <= x0 or y1 <= y0:
        return
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    grad = Image.new("RGB", (width, height), hex_to_rgb(c0))
    gd = ImageDraw.Draw(grad)
    top, bottom = min(ys), max(ys)
    span = max(1.0, bottom - top)
    for yy in range(max(0, int(top)), min(height, int(bottom) + 1)):
        gd.line([(0, yy), (width, yy)], fill=mix(c0, c1, (yy - top) / span))
    image.paste(grad.crop((x0, y0, x1, y1)), (x0, y0), mask.crop((x0, y0, x1, y1)))


def render(size: int, with_wordmark: bool, dark_bg: bool = False) -> Image.Image:
    ss = 3
    canvas_size = size * ss
    unit = canvas_size / 1024.0
    image = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    if dark_bg:
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle(
            [0, 0, canvas_size - 1, canvas_size - 1], radius=int(224 * unit), fill=(21, 23, 27, 255)
        )
        halo = Image.new("L", (canvas_size, canvas_size), 0)
        hd = ImageDraw.Draw(halo)
        r = int(380 * unit)
        cx, cy = int(512 * unit), int(430 * unit)
        hd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=42)
        halo = halo.filter(ImageFilter.GaussianBlur(int(120 * unit)))
        glow = Image.new("RGBA", (canvas_size, canvas_size), (190, 200, 214, 255))
        image.paste(glow, (0, 0), halo)

    def tx(point):
        x, y = point
        gx, gy = x * unit, y * unit
        if dark_bg:
            gx = (gx - 512 * unit) * 0.82 + 512 * unit
            gy = (gy - 470 * unit) * 0.82 + 500 * unit
        return (gx, gy)

    for pts, c0, c1 in FACETS:
        fill_gradient_polygon(image, [tx(p) for p in pts], c0, c1)
    fill_gradient_polygon(image, [tx(p) for p in INNER_BASE[0]], INNER_BASE[1], INNER_BASE[2])
    for pts, c0, c1 in INNER_FACETS:
        fill_gradient_polygon(image, [tx(p) for p in pts], c0, c1)
    fill_gradient_polygon(image, [tx(p) for p in HOLE], HOLE_FILL[0], HOLE_FILL[1])

    draw = ImageDraw.Draw(image, "RGBA")
    lw = lambda value: max(1, int(round(value * unit)))
    draw.line([tx(P1), tx(P3), tx(P2)], fill=(255, 255, 255, 110), width=lw(3), joint="curve")
    for a, c in zip(HEX, INNER):
        draw.line([tx(a), tx(c)], fill=(255, 255, 255, 128), width=lw(4.5))
    draw.line([tx(p) for p in INNER] + [tx(INNER[0])], fill=(12, 14, 17, 105), width=lw(3), joint="curve")
    draw.line([tx(p) for p in HEX] + [tx(HEX[0])], fill=(255, 255, 255, 55), width=lw(4), joint="curve")
    draw.polygon([tx(UL), tx(T), tx(ul)], fill=(255, 255, 255, 38))

    if with_wordmark and not dark_bg:
        white = (243, 244, 246, 255)
        cx, cy = tx((262, 962))
        r = 40 * unit
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=white, width=lw(26))
        for _, pts in WORDMARK[1:]:
            draw.line([tx(p) for p in pts], fill=white, width=lw(26))

    return image.resize((size, size), Image.LANCZOS)


def main():
    (ROOT / "public/brand").mkdir(parents=True, exist_ok=True)
    (ROOT / "brand").mkdir(parents=True, exist_ok=True)
    (ROOT / "public/brand/onyx-mark.svg").write_text(make_svg(False), encoding="utf-8")
    (ROOT / "public/brand/onyx-logo.svg").write_text(make_svg(True), encoding="utf-8")
    (ROOT / "public/favicon.svg").write_text(make_svg(False, dark_bg=True), encoding="utf-8")
    render(512, False).save(ROOT / "public/brand/onyx-mark.png")
    render(1024, True).save(ROOT / "public/brand/onyx-logo.png")
    render(1024, False, dark_bg=True).save(ROOT / "public/brand/onyx-emblem.png")
    # Source d'icônes : fond sombre plein cadre, marque centrée à 82 %.
    background = Image.new("RGBA", (1024, 1024), (21, 23, 27, 255))
    mark = render(840, False)
    background.alpha_composite(mark, (92, 92))
    background.convert("RGB").save(ROOT / "brand/onyx-icon-source.png")
    print("Actifs Onyx générés.")


if __name__ == "__main__":
    main()
