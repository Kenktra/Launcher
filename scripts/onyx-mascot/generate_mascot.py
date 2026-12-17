#!/usr/bin/env python3
"""Génère la bibliothèque d'assets de la mascotte Onyx (le « Boss » en noir).

La référence fournie est une silhouette noire : homme en costume, chapeau
fedora, chemise blanche, cravate noire et pince grise, mains dans les poches.
Le générateur décline cette silhouette sans la déformer :
  - 10 expressions (traits de visage blancs minimalistes),
  - 9 poses et situations,
  - 8 animations en spritesheets PNG transparentes + posters SVG animés,
  - un manifeste JSON décrivant chaque planche et ses dimensions.

Usage : python scripts/onyx-mascot/generate_mascot.py (nécessite Pillow).
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "mascot"

ART_W, ART_H = 320, 440
OFFSET = 10  # marge autour du dessin 300x420
CELL_W, CELL_H = 256, 352
SS = 3  # supersampling pour les PNG

BLACK = "#090a0d"
BLACK_SOFT = "#111318"
WHITE = "#f5f7fa"
GRAY = "#9aa1ab"
GRAY_LIGHT = "#c8ced7"

EXPRESSIONS = [
    "neutral", "content", "surprised", "focused", "confused",
    "tired", "proud", "curious", "disappointed", "thinking",
]
POSE_IDS = [
    "standing", "sitting", "waving", "pointing", "download",
    "presenting", "error", "celebrate", "loading",
]
ANIMATIONS = {
    "idle": {"frames": 6, "fps": 6, "loop": True, "pose": "standing", "expr": "neutral"},
    "blink": {"frames": 4, "fps": 8, "loop": True, "pose": "standing", "expr": "neutral"},
    "interact": {"frames": 4, "fps": 10, "loop": False, "pose": "standing", "expr": "content"},
    "appear": {"frames": 4, "fps": 12, "loop": False, "pose": "standing", "expr": "content"},
    "transition": {"frames": 4, "fps": 10, "loop": False, "pose": "standing", "expr": "content"},
    "welcome": {"frames": 6, "fps": 10, "loop": True, "pose": "waving", "expr": "content"},
    "success": {"frames": 6, "fps": 10, "loop": True, "pose": "celebrate", "expr": "proud"},
    "waiting": {"frames": 6, "fps": 8, "loop": True, "pose": "loading", "expr": "focused"},
}


def ellipse(cx, cy, rx, ry, color=BLACK):
    return {"t": "e", "cx": cx, "cy": cy, "rx": rx, "ry": ry, "c": color}


def poly(points, color=BLACK):
    return {"t": "p", "pts": points, "c": color}


def rect(x, y, w, h, r=0, color=BLACK, fill=True, width=3):
    return {"t": "r", "x": x, "y": y, "w": w, "h": h, "r": r, "c": color, "fill": fill, "sw": width}


def line(x1, y1, x2, y2, color=WHITE, width=3):
    return {"t": "l", "a": (x1, y1), "b": (x2, y2), "c": color, "w": width}


def qcurve(p0, ctrl, p1, color=WHITE, width=3):
    return {"t": "q", "p0": p0, "c1": ctrl, "p1": p1, "c": color, "w": width}


def star(cx, cy, r, color=WHITE):
    pts = []
    for i in range(8):
        rad = r if i % 2 == 0 else r * 0.34
        angle = -math.pi / 2 + i * math.pi / 4
        pts.append((cx + math.cos(angle) * rad, cy + math.sin(angle) * rad))
    return poly(pts, color)


# --- Silhouette de base (coordonnées 300x420) -------------------------------

def base_body():
    p = []
    # Chapeau fedora : calotte bombée avec pince centrale, bord large.
    p.append(poly([(120, 14), (138, 6), (150, 11), (162, 6), (180, 14), (186, 44), (192, 50),
                   (108, 50), (114, 44)]))
    p.append(ellipse(150, 54, 57, 11))
    # Tête et cou.
    p.append(ellipse(150, 78, 27, 29))
    p.append(rect(139, 96, 22, 18, 6))
    # Torse et épaules (veste ajustée).
    p.append(poly([(104, 108), (128, 102), (150, 110), (172, 102), (196, 108), (213, 124),
                   (217, 152), (219, 196), (221, 240), (211, 254), (191, 250), (182, 258),
                   (118, 258), (109, 250), (89, 254), (79, 240), (81, 196), (83, 152),
                   (87, 124)]))
    # Bras gauche (main dans la poche, coude légèrement sortant).
    p.append(poly([(87, 124), (70, 150), (65, 184), (70, 212), (62, 234), (77, 250),
                   (100, 251), (102, 222), (93, 192), (99, 150)]))
    # Bras droit.
    p.append(poly([(213, 124), (230, 150), (235, 184), (230, 212), (238, 234), (223, 250),
                   (200, 251), (198, 222), (207, 192), (201, 150)]))
    # Jambes (pantalon).
    p.append(poly([(110, 250), (148, 250), (146, 300), (144, 360), (146, 392), (114, 394),
                   (108, 360), (108, 300)]))
    p.append(poly([(152, 250), (190, 250), (192, 300), (192, 360), (194, 392), (162, 394),
                   (154, 360), (154, 300)]))
    # Chaussures.
    p.append(poly([(110, 390), (146, 390), (144, 406), (120, 414), (98, 412), (95, 404)]))
    p.append(poly([(154, 390), (194, 390), (206, 404), (204, 412), (180, 414), (156, 406)]))
    # Chemise blanche visible entre les revers.
    p.append(poly([(138, 102), (162, 102), (170, 148), (165, 170), (135, 170), (130, 148)],
                  WHITE))
    p.append(poly([(136, 100), (150, 112), (133, 116)], WHITE))
    p.append(poly([(164, 100), (150, 112), (167, 116)], WHITE))
    # Revers noirs de la veste.
    p.append(poly([(128, 104), (138, 102), (131, 148), (136, 170), (116, 170), (122, 128)]))
    p.append(poly([(172, 104), (162, 102), (169, 148), (164, 170), (184, 170), (178, 128)]))
    # Cravate noire et pince grise.
    p.append(poly([(146, 108), (154, 108), (157, 116), (150, 123), (143, 116)]))
    p.append(poly([(146, 121), (154, 121), (159, 156), (150, 171), (141, 156)]))
    p.append(rect(142, 148, 16, 6, 1.5, GRAY))
    # Ceinture et boucle.
    p.append(rect(130, 168, 40, 10, 2, BLACK_SOFT))
    p.append(rect(146, 170, 9, 7, 1.5, GRAY))
    return p


def face_parts(expr: str, eye_mode: str = "open"):
    """Traits du visage : fins, blancs, centrés dans la zone du visage."""
    out = []
    lx, rx, ey = 139, 161, 77
    if eye_mode == "closed":
        out += [line(lx - 6, ey, lx + 6, ey, WHITE, 3.4), line(rx - 6, ey, rx + 6, ey, WHITE, 3.4)]
        return out + [line(145, 90, 155, 90, GRAY_LIGHT, 2.6)]
    if eye_mode == "half":
        out += [line(lx - 6, ey + 1, lx + 6, ey + 1, WHITE, 4), line(rx - 6, ey + 1, rx + 6, ey + 1, WHITE, 4)]
        return out + _mouth(expr)

    def dot(x, y, r=2.8, color=WHITE):
        return ellipse(x, y, r, r * 1.3, color)

    if expr == "neutral":
        out += [dot(lx, ey), dot(rx, ey)]
    elif expr == "content":
        out += [qcurve((lx - 6, ey + 2), (lx, ey - 6), (lx + 6, ey + 2), WHITE, 3.4),
                qcurve((rx - 6, ey + 2), (rx, ey - 6), (rx + 6, ey + 2), WHITE, 3.4)]
    elif expr == "surprised":
        out += [ellipse(lx, ey - 1, 5.2, 6, WHITE), ellipse(rx, ey - 1, 5.2, 6, WHITE),
                ellipse(lx, ey - 0.5, 1.8, 2.2, BLACK), ellipse(rx, ey - 0.5, 1.8, 2.2, BLACK)]
    elif expr == "focused":
        out += [line(lx - 6, ey - 4, lx + 6, ey + 1, WHITE, 3.6), line(rx + 6, ey - 4, rx - 6, ey + 1, WHITE, 3.6)]
    elif expr == "confused":
        out += [dot(lx, ey + 1, 2.6), qcurve((rx - 6, ey + 1), (rx, ey - 6), (rx + 6, ey), WHITE, 3.4),
                line(rx - 6, ey - 10, rx + 5, ey - 12, GRAY_LIGHT, 2.6)]
        out += [line(176, 42, 176, 52, GRAY_LIGHT, 3.4), ellipse(176, 58, 1.8, 1.8, GRAY_LIGHT)]
    elif expr == "tired":
        out += [line(lx - 6, ey, lx + 6, ey, WHITE, 3.6), line(rx - 6, ey, rx + 6, ey, WHITE, 3.6),
                qcurve((lx - 5, ey + 6), (lx, ey + 8), (lx + 5, ey + 6), GRAY, 2),
                qcurve((rx - 5, ey + 6), (rx, ey + 8), (rx + 5, ey + 6), GRAY, 2)]
    elif expr == "proud":
        out += [qcurve((lx - 6, ey + 2), (lx, ey - 5), (lx + 6, ey + 1), WHITE, 3.4),
                qcurve((rx - 6, ey + 1), (rx, ey - 5), (rx + 6, ey + 2), WHITE, 3.4),
                line(lx - 7, ey - 8, lx + 5, ey - 10, GRAY_LIGHT, 2.2), line(rx + 7, ey - 8, rx - 5, ey - 10, GRAY_LIGHT, 2.2)]
        out += [star(190, 132, 8, WHITE)]
    elif expr == "curious":
        out += [ellipse(lx, ey - 1, 5, 5.6, WHITE), ellipse(rx, ey - 1, 5, 5.6, WHITE),
                ellipse(lx + 1.8, ey - 2.2, 2.1, 2.4, BLACK), ellipse(rx + 1.8, ey - 2.2, 2.1, 2.4, BLACK)]
        out += [line(178, 42, 178, 52, GRAY_LIGHT, 3.4), ellipse(178, 58, 1.8, 1.8, GRAY_LIGHT)]
    elif expr == "disappointed":
        out += [qcurve((lx - 6, ey + 3), (lx, ey - 3), (lx + 6, ey + 3), WHITE, 3.2),
                qcurve((rx - 6, ey + 3), (rx, ey - 3), (rx + 6, ey + 3), WHITE, 3.2)]
    elif expr == "thinking":
        out += [dot(lx, ey - 1, 2.6), dot(rx, ey - 2, 2.6),
                qcurve((lx - 6, ey - 10), (lx, ey - 13), (lx + 6, ey - 10), GRAY_LIGHT, 2.2)]
        out += [ellipse(178, 44, 3, 3, GRAY_LIGHT), ellipse(187, 37, 2.2, 2.2, GRAY_LIGHT),
                ellipse(194, 31, 1.5, 1.5, GRAY_LIGHT)]
    return out + _mouth(expr)


def _mouth(expr: str):
    if expr in ("content", "proud"):
        return [qcurve((143, 87), (150, 96), (157, 87), WHITE, 3)]
    if expr == "surprised":
        return [ellipse(150, 90, 3.8, 4.8, WHITE), ellipse(150, 90.5, 1.8, 2.6, BLACK)]
    if expr == "confused":
        return [qcurve((143, 90), (147, 86), (151, 90), GRAY_LIGHT, 2.8), qcurve((151, 90), (155, 93), (158, 89), GRAY_LIGHT, 2.8)]
    if expr == "focused":
        return [line(145, 90, 155, 90, WHITE, 3.2)]
    if expr == "tired":
        return [line(146, 90, 154, 90, GRAY_LIGHT, 2.6)]
    if expr == "disappointed":
        return [qcurve((143, 93), (150, 86), (157, 93), GRAY_LIGHT, 3)]
    if expr == "thinking":
        return [line(146, 90, 153, 89, GRAY_LIGHT, 2.6)]
    if expr == "curious":
        return [ellipse(150, 90, 2.6, 3, WHITE)]
    return [line(145, 90, 155, 90, GRAY_LIGHT, 2.6)]


def pose_parts(pose: str, phase: int = 0):
    """Éléments propres à la pose, dessinés par-dessus la silhouette de base."""
    out = []
    if pose == "sitting":
        # Assis sur un banc : cuisses horizontales, jambes fléchies, pieds au sol.
        out.append(rect(80, 276, 140, 13, 5, BLACK))
        out.append(rect(90, 289, 10, 104, 3, BLACK))
        out.append(rect(198, 289, 10, 104, 3, BLACK))
        out.append(poly([(170, 286), (192, 288), (188, 350), (198, 370), (196, 390), (172, 392),
                         (160, 376), (164, 354)], BLACK))
        out.append(poly([(212, 282), (238, 284), (234, 356), (250, 382), (244, 400), (214, 402),
                         (202, 384), (206, 360)], BLACK))
        out.append(poly([(108, 244), (198, 244), (236, 256), (236, 282), (170, 288), (104, 280)], BLACK))
    if pose == "waving":
        dx = [-6, 0, 7, 0][phase % 4]
        out.append(poly([(210, 126), (238, 134), (258 + dx, 96), (268 + dx, 66), (262 + dx, 52),
                         (250 + dx, 58), (248 + dx, 82), (228, 112), (204, 116)], BLACK))
        out.append(ellipse(260 + dx, 56, 10, 12, BLACK))
        out.append(ellipse(251 + dx, 52, 4, 6, BLACK))
        out.append(qcurve((280 + dx, 48), (288 + dx, 58), (280 + dx, 68), GRAY_LIGHT, 2.6))
        out.append(qcurve((288 + dx, 42), (298 + dx, 56), (288 + dx, 72), GRAY, 2))
    if pose == "pointing":
        out.append(poly([(212, 130), (236, 124), (266, 140), (290, 146), (294, 154), (286, 160),
                         (260, 158), (232, 156), (212, 150)], BLACK))
        out.append(line(286, 152, 303, 149, BLACK, 7))
        out.append(ellipse(288, 158, 8, 4, BLACK))
    if pose == "download":
        out.append(poly([(80, 148), (102, 162), (136, 192), (156, 220), (146, 236), (116, 226),
                         (88, 204), (68, 178)], BLACK))
        out.append(poly([(220, 148), (198, 162), (164, 192), (144, 220), (154, 236), (184, 226),
                         (212, 204), (232, 178)], BLACK))
        out.append(rect(126, 176, 88, 68, 9, WHITE, fill=False, width=5))
        out.append(line(170, 190, 170, 224, WHITE, 5))
        out.append(qcurve((154, 210), (170, 226), (186, 210), WHITE, 5))
        out.append(ellipse(128, 222, 11, 8, BLACK))
        out.append(ellipse(212, 222, 11, 8, BLACK))
    if pose == "presenting":
        out.append(rect(236, 100, 62, 44, 6, WHITE, fill=False, width=3.4))
        out.append(line(246, 114, 282, 114, GRAY_LIGHT, 3))
        out.append(line(246, 124, 276, 124, GRAY, 2.6))
        out.append(line(246, 132, 272, 132, GRAY, 2.6))
        out.append(poly([(212, 130), (236, 128), (268, 158), (288, 164), (286, 174), (264, 178),
                         (236, 164), (212, 150)], BLACK))
        out.append(ellipse(288, 168, 11, 7, BLACK))
        out.append(star(270, 82, 7, WHITE))
    if pose == "error":
        out.append(poly([(82, 126), (58, 148), (40, 176), (28, 188), (36, 198), (58, 190),
                         (78, 168), (96, 148)], BLACK))
        out.append(ellipse(30, 190, 11, 8, BLACK))
        out.append(poly([(218, 126), (242, 148), (260, 176), (272, 188), (264, 198), (242, 190),
                         (222, 168), (204, 148)], BLACK))
        out.append(ellipse(270, 190, 11, 8, BLACK))
        out.append(poly([(262, 96), (286, 138), (238, 138)], WHITE))
        out.append(poly([(262, 107), (277, 132), (247, 132)], BLACK))
        out.append(line(262, 114, 262, 123, WHITE, 3))
        out.append(ellipse(262, 128, 1.8, 1.8, WHITE))
    if pose == "celebrate":
        out.append(poly([(82, 128), (58, 114), (38, 78), (30, 48), (40, 40), (54, 66), (76, 96), (98, 116)], BLACK))
        out.append(ellipse(34, 42, 10, 11, BLACK))
        out.append(poly([(218, 128), (242, 114), (262, 78), (270, 48), (260, 40), (246, 66), (224, 96), (202, 116)], BLACK))
        out.append(ellipse(266, 42, 10, 11, BLACK))
        for cx, cy, r in ((58, 38, 8), (244, 26, 9), (286, 78, 7), (26, 92, 7), (204, 52, 5)):
            out.append(star(cx, cy, r, WHITE))
    if pose == "loading":
        cx, cy, rad = 248, 200, 28
        for start in (10, 130, 250):
            a0 = math.radians(start + phase * 60)
            a1 = math.radians(start + 80 + phase * 60)
            pts = [(cx + math.cos(a0 + (a1 - a0) * i / 8) * rad, cy + math.sin(a0 + (a1 - a0) * i / 8) * rad)
                   for i in range(9)]
            out.append(poly(pts, WHITE if start == 10 else GRAY_LIGHT))
    return out


def parts_for(pose="standing", expr="neutral", phase=0, eye_mode="open"):
    parts = base_body()
    if pose == "sitting":
        # On retire jambes et chaussures debout (indices 7 à 10) : la pose assise
        # redessine le bas du corps.
        parts = parts[:7] + parts[11:]
    parts += pose_parts(pose, phase)
    parts += face_parts(expr, eye_mode)
    return parts


# --- Rendu SVG ---------------------------------------------------------------

def _f(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def parts_to_svg(parts, width=ART_W, height=ART_H, label="Onyx", extra_style="", cls=""):
    body = []
    for p in parts:
        t = p["t"]
        if t == "p":
            pts = " ".join(f"{_f(x + OFFSET)},{_f(y + OFFSET)}" for x, y in p["pts"])
            body.append(f'<polygon points="{pts}" fill="{p["c"]}"/>')
        elif t == "e":
            body.append(
                f'<ellipse cx="{_f(p["cx"] + OFFSET)}" cy="{_f(p["cy"] + OFFSET)}" rx="{_f(p["rx"])}" ry="{_f(p["ry"])}" fill="{p["c"]}"/>'
            )
        elif t == "r":
            fill = p["c"] if p["fill"] else "none"
            body.append(
                f'<rect x="{_f(p["x"] + OFFSET)}" y="{_f(p["y"] + OFFSET)}" width="{_f(p["w"])}" height="{_f(p["h"])}" rx="{_f(p["r"])}" fill="{fill}" stroke="{p["c"] if not p["fill"] else "none"}" stroke-width="{_f(p["sw"])}"/>'
            )
        elif t == "l":
            x1, y1 = p["a"]
            x2, y2 = p["b"]
            body.append(
                f'<path d="M{_f(x1 + OFFSET)} {_f(y1 + OFFSET)} L{_f(x2 + OFFSET)} {_f(y2 + OFFSET)}" fill="none" stroke="{p["c"]}" stroke-width="{_f(p["w"])}" stroke-linecap="round"/>'
            )
        elif t == "q":
            x0, y0 = p["p0"]
            cx, cy = p["c1"]
            x1, y1 = p["p1"]
            body.append(
                f'<path d="M{_f(x0 + OFFSET)} {_f(y0 + OFFSET)} Q{_f(cx + OFFSET)} {_f(cy + OFFSET)} {_f(x1 + OFFSET)} {_f(y1 + OFFSET)}" fill="none" stroke="{p["c"]}" stroke-width="{_f(p["w"])}" stroke-linecap="round"/>'
            )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" '
        f'role="img" aria-label="{label}" class="{cls}" data-mascot="onyx-boss">'
        f'{extra_style}' + "".join(body) + "</svg>"
    )


def write_svg(path: Path, parts, label, extra_style=""):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(parts_to_svg(parts, label=label, extra_style=extra_style), encoding="utf-8")


def animated_svg(anim_id: str, pose: str, expr: str) -> str:
    parts = parts_for(pose, expr)
    style = "<style>"
    if anim_id == "idle":
        style += "@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}svg g{animation:bob 3.4s ease-in-out infinite}"
    elif anim_id == "blink":
        style += "@keyframes blink{0%,88%,100%{opacity:1}92%,96%{opacity:.15}}svg g{animation:blink 4.2s linear infinite}"
    elif anim_id == "interact":
        style += "@keyframes pop{0%{transform:scale(1)}40%{transform:scale(1.035) rotate(-1deg)}100%{transform:scale(1)}}svg g{animation:pop 1.2s ease-out infinite}"
    elif anim_id == "appear":
        style += "@keyframes appear{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:translateY(0)}}svg g{animation:appear 0.9s cubic-bezier(.2,.9,.3,1.1) both}"
    elif anim_id == "transition":
        style += "@keyframes morph{0%,100%{opacity:1}50%{opacity:.55}}svg g{animation:morph 1s ease-in-out infinite}"
    elif anim_id == "welcome":
        style += "@keyframes wave{0%,100%{transform:rotate(0)}50%{transform:rotate(3deg)}}svg g{transform-origin:150px 340px;animation:wave 1.6s ease-in-out infinite}"
    elif anim_id == "success":
        style += "@keyframes cheer{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}svg g{animation:cheer 1.1s ease-in-out infinite}"
    elif anim_id == "waiting":
        style += "@keyframes spin{to{transform:rotate(360deg)}}svg g{animation:spin 2.4s linear infinite;transform-origin:258px 210px}"
    style += "@media (prefers-reduced-motion:reduce){svg g{animation:none}}</style>"
    return parts_to_svg(parts, label=f"Mascotte Onyx — {anim_id}", extra_style=style, cls=f"mascot-anim-{anim_id}")


# --- Rendu PNG (Pillow) ------------------------------------------------------

def draw_parts(image: Image.Image, parts, scale: float, alpha: float = 1.0):
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    def X(v):
        return (v + OFFSET) * scale

    def Y(v):
        return (v + OFFSET) * scale

    def S(v):
        return v * scale

    for p in parts:
        t = p["t"]
        if t == "p":
            d.polygon([(X(x), Y(y)) for x, y in p["pts"]], fill=p["c"])
        elif t == "e":
            d.ellipse([X(p["cx"] - p["rx"]), Y(p["cy"] - p["ry"]), X(p["cx"] + p["rx"]), Y(p["cy"] + p["ry"])], fill=p["c"])
        elif t == "r":
            box = [X(p["x"]), Y(p["y"]), X(p["x"] + p["w"]), Y(p["y"] + p["h"])]
            if p["fill"]:
                d.rounded_rectangle(box, radius=S(p["r"]), fill=p["c"])
            else:
                d.rounded_rectangle(box, radius=S(p["r"]), outline=p["c"], width=max(1, int(round(S(p["sw"])))))
        elif t == "l":
            (x1, y1), (x2, y2) = p["a"], p["b"]
            w = max(1, int(round(S(p["w"]))))
            d.line([(X(x1), Y(y1)), (X(x2), Y(y2))], fill=p["c"], width=w)
            r = w / 2
            for x, y in (p["a"], p["b"]):
                d.ellipse([X(x) - r, Y(y) - r, X(x) + r, Y(y) + r], fill=p["c"])
        elif t == "q":
            (x0, y0), (cx, cy), (x1, y1) = p["p0"], p["c1"], p["p1"]
            pts = []
            for i in range(17):
                tt = i / 16
                bx = (1 - tt) ** 2 * x0 + 2 * (1 - tt) * tt * cx + tt ** 2 * x1
                by = (1 - tt) ** 2 * y0 + 2 * (1 - tt) * tt * cy + tt ** 2 * y1
                pts.append((X(bx), Y(by)))
            d.line(pts, fill=p["c"], width=max(1, int(round(S(p["w"])))), joint="curve")
    if alpha < 1:
        r, g, b, a = layer.split()
        a = a.point(lambda value: int(value * alpha))
        layer = Image.merge("RGBA", (r, g, b, a))
    image.alpha_composite(layer)


def render_cell(pose, expr, phase=0, eye_mode="open", scale_mul=1.0, dy=0.0, alpha=1.0) -> Image.Image:
    w, h = CELL_W * SS, CELL_H * SS
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    parts = parts_for(pose, expr, phase, eye_mode)
    scale = (w / ART_W) * scale_mul
    # recentre si scale_mul != 1
    dx = (w - ART_W * scale) / 2
    shifted = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw_parts(img, parts, scale, alpha)
    # Décalage vertical / échelle : composite avec transformation simple
    if dy or scale_mul != 1.0:
        scaled = img.resize((w, h), Image.Resampling.LANCZOS)
        shifted.alpha_composite(scaled, (int(round(dx)), int(round(dy * SS))))
        img = shifted
    return img.resize((CELL_W, CELL_H), Image.Resampling.LANCZOS)


def build_sheet(cells: list[Image.Image], cols: int) -> Image.Image:
    rows = math.ceil(len(cells) / cols)
    sheet = Image.new("RGBA", (cols * CELL_W, rows * CELL_H), (0, 0, 0, 0))
    for index, cell in enumerate(cells):
        x = (index % cols) * CELL_W
        y = (index // cols) * CELL_H
        sheet.alpha_composite(cell, (x, y))
    return sheet


def animation_frames(anim_id: str) -> list[Image.Image]:
    meta = ANIMATIONS[anim_id]
    pose, expr, n = meta["pose"], meta["expr"], meta["frames"]
    frames = []
    for i in range(n):
        phase = i % 4
        if anim_id == "idle":
            frames.append(render_cell(pose, expr, dy=[0, -2, -3.5, -3, -1.5, 0][i % 6]))
        elif anim_id == "blink":
            frames.append(render_cell(pose, expr, eye_mode=["open", "half", "closed", "half"][i % 4]))
        elif anim_id == "interact":
            frames.append(render_cell(pose, "content" if i % 2 else expr, phase=phase, dy=[0, -2, -3, -1][i % 4]))
        elif anim_id == "appear":
            frames.append(render_cell(pose, expr, dy=[16, 10, 4, 0][i % 4], alpha=[0.15, 0.45, 0.8, 1.0][i % 4]))
        elif anim_id == "transition":
            frames.append(render_cell(pose, ["neutral", "neutral", "content", "content"][i % 4],
                                      scale_mul=[1.0, 0.985, 1.02, 1.0][i % 4], eye_mode="half" if i == 1 else "open"))
        else:
            frames.append(render_cell(pose, expr, phase=phase, dy=[0, -3, -5, -3, -1, 0][i % 6] if anim_id == "success" else 0))
    return frames


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "name": "Mascotte Onyx — le Boss",
        "version": 1,
        "reference": "Silhouette noire fournie : costume, fedora, chemise blanche, cravate noire, pince grise.",
        "cell": {"width": CELL_W, "height": CELL_H},
        "expressions": {},
        "poses": {},
        "animations": {},
    }

    # Expressions (10) : silhouette debout neutre + traits du visage.
    sheet_cells = []
    for expr in EXPRESSIONS:
        parts = parts_for("standing", expr)
        write_svg(OUT / "svg" / "expressions" / f"{expr}.svg", parts, f"Mascotte Onyx — expression {expr}")
        manifest["expressions"][expr] = {"svg": f"svg/expressions/{expr}.svg"}
        sheet_cells.append(render_cell("standing", expr))
    (OUT / "sprites").mkdir(parents=True, exist_ok=True)
    build_sheet(sheet_cells, 5).save(OUT / "sprites" / "expressions.png", optimize=True)
    manifest["sheets"] = {"expressions": {"file": "sprites/expressions.png", "cols": 5, "rows": 2, "cellWidth": CELL_W, "cellHeight": CELL_H, "order": EXPRESSIONS}}

    # Poses (9).
    pose_cells = []
    for pose in POSE_IDS:
        parts = parts_for(pose, "neutral")
        write_svg(OUT / "svg" / "poses" / f"{pose}.svg", parts, f"Mascotte Onyx — pose {pose}")
        manifest["poses"][pose] = {"svg": f"svg/poses/{pose}.svg"}
        pose_cells.append(render_cell(pose, "neutral"))
    (OUT / "sprites").mkdir(parents=True, exist_ok=True)
    build_sheet(pose_cells, 3).save(OUT / "sprites" / "poses.png", optimize=True)
    manifest["sheets"]["poses"] = {"file": "sprites/poses.png", "cols": 3, "rows": 3, "cellWidth": CELL_W, "cellHeight": CELL_H, "order": POSE_IDS}

    # Animations (8) : spritesheet + SVG animé.
    for anim_id, meta in ANIMATIONS.items():
        frames = animation_frames(anim_id)
        sheet = build_sheet(frames, meta["frames"])
        sheet.save(OUT / "sprites" / f"{anim_id}.png", optimize=True)
        (OUT / "svg" / "animations").mkdir(parents=True, exist_ok=True)
        (OUT / "svg" / "animations" / f"{anim_id}.svg").write_text(
            animated_svg(anim_id, meta["pose"], meta["expr"]), encoding="utf-8"
        )
        manifest["animations"][anim_id] = {
            "sheet": f"sprites/{anim_id}.png",
            "poster": f"svg/animations/{anim_id}.svg",
            "frames": meta["frames"],
            "fps": meta["fps"],
            "loop": meta["loop"],
            "cellWidth": CELL_W,
            "cellHeight": CELL_H,
        }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    # Aperçu de contrôle (hors public) pour revue visuelle.
    preview = build_sheet([render_cell("standing", e) for e in ("neutral", "content", "confused", "thinking")], 4)
    preview.save(ROOT / "preview-mascot-expressions.png")
    sheet_preview = build_sheet([render_cell(p, "neutral") for p in ("standing", "sitting", "waving", "download", "presenting", "celebrate")], 3)
    sheet_preview.save(ROOT / "preview-mascot-poses.png")
    print("Mascotte Onyx générée :", len(EXPRESSIONS), "expressions,", len(POSE_IDS), "poses,", len(ANIMATIONS), "animations.")


if __name__ == "__main__":
    main()
