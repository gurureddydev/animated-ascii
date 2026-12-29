"""
Animated Love Proposal & 3D Digital Bouquet Garden Generator (1080x1920 Full HD)
---------------------------------------------------------------------------------
Generates 5 distinct vertical (9:16) coding-art love proposal Reels:
  1. Eternal Rose Garden       (Crimson & Cream Silk Roses - 3D particle assembly)
  2. Starlight Lavender        (Violet Lilies & Lavender - 3D bloom)
  3. Golden Watercolor Dahlias (Amber & Blush Dahlias - 3D particle assembly)
  4. Crystal Heart Pink Rose   (Rotating 3D Rose inside Crystal Heart)
  5. Cyber Terminal Love Hack  (Bioluminescent Teal & Violet Roses + Matrix Rain)

Requirements:
  pip install pygame numpy
  ffmpeg installed on PATH

Usage:
  python generate_proposal_videos.py --all
  python generate_proposal_videos.py --style 1 --brand gurus.technology
  python generate_proposal_videos.py --preview
"""
from __future__ import annotations

import argparse
import math
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")

import numpy as np
import pygame

BASE_DIR = Path(__file__).resolve().parent

SRC_LILIES_MP4 = str(BASE_DIR / "sending digital flowers that never wilt — built purely out of code.zoom in- the roses are made o.mp4")
SRC_HEART_MP4 = str(BASE_DIR / "a pink rose sealed inside a crystal heart — crafted purely with Python and math.tied with a shee.mp4")
SRC_EMBER_PNG = str(BASE_DIR / "ember_roses.png")
SRC_WATERCOLOR_PNG = str(BASE_DIR / "watercolor_blooms.png")

OUT_DIR = str(BASE_DIR / "proposal-hd-videos")
SCRATCH = str(BASE_DIR)
RAW_LILIES_1080 = str(Path(tempfile.gettempdir()) / "flowers_lilies_1080_art.bin")
RAW_HEART_1080 = str(Path(tempfile.gettempdir()) / "flowers_heart_1080_art.bin")
BRAND_HANDLE = "gurus.technology"


def _pick_font(candidates: list[str], fallback_names: str, bold: bool = False, italic: bool = False) -> str | None:
    for path in candidates:
        if Path(path).is_file():
            return path
    return pygame.font.match_font(fallback_names, bold=bold, italic=italic)


pygame.font.init()
FONT_MONO = _pick_font(
    [
        str(Path.home() / "Library/Fonts/JetBrainsMonoNerdFontMono-Regular.ttf"),
        "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf",
    ],
    "jetbrainsmono,consolas,menlo,dejavusansmono,couriernew,monospace",
)
FONT_MONO_BOLD = _pick_font(
    [
        str(Path.home() / "Library/Fonts/JetBrainsMonoNLNerdFont-SemiBold.ttf"),
        "/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Bold.ttf",
    ],
    "jetbrainsmono,consolas,menlo,dejavusansmono,couriernew,monospace",
    bold=True,
)
FONT_GEORGIA = _pick_font(["/System/Library/Fonts/Supplemental/Georgia.ttf"], "georgia,liberationserif,dejavuserif,serif")
FONT_GEORGIA_IT = _pick_font(["/System/Library/Fonts/Supplemental/Georgia Italic.ttf"], "georgia,liberationserif,dejavuserif,serif", italic=True)
FONT_PALATINO = _pick_font(["/System/Library/Fonts/Palatino.ttc"], "palatino,georgia,dejavuserif,serif")
FONT_DIDOT = _pick_font(["/System/Library/Fonts/Supplemental/Didot.ttc"], "didot,palatino,georgia,serif")

W, H = 1080, 1920
ART_H = 1178
FPS = 30
TOTAL_FRAMES = 450

def clamp(x, lo, hi):
    return max(lo, min(hi, x))

def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def ease_out_cubic(x):
    t = clamp(x, 0.0, 1.0)
    return 1.0 - (1.0 - t) ** 3

def ease_in_out(x):
    t = clamp(x, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def bezier2(p0, p1, p2, t):
    u = 1.0 - t
    return (
        u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
        u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    )

def bezier3(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (
        u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0],
        u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1],
    )

STYLES = [
    {
        "id": 1,
        "bouquet_type": "ember_roses",
        "filename": "01-eternal-rose-garden-proposal-1080p.mp4",
        "title": "Crimson Roses & Silk Wrap",
        "font": FONT_GEORGIA_IT,
        "font_big": FONT_GEORGIA,
        "header": "// compiled with love ♥",
        "lines": [
            ("Every line of my code", 4.10, 4.85, False, (248, 238, 244)),
            ("led me straight to you...", 4.90, 5.70, False, (248, 238, 244)),
            ("Will you be mine forever?", 5.80, 6.80, True, (255, 165, 198)),
        ],
        "btn_text": "Open Rose Bouquet",
        "btn_icon": "♥",
        "btn_mode": "single",
        "closing": "Forever Yours",
        "env_dark": (68, 18, 38),
        "env_mid": (195, 62, 104),
        "env_light": (255, 185, 210),
        "seal_col": (235, 35, 85),
        "card_bg": (22, 12, 24),
        "card_border": (245, 145, 180),
        "card_accent": (255, 205, 155),
        "btn_fill": (200, 46, 106),
        "bf_primary": (255, 145, 50),
        "bf_accent": (255, 228, 148),
        "garden_flowers": [(220, 42, 84), (255, 115, 150), (245, 185, 130), (195, 28, 72)],
        "garden_glow": (46, 12, 28),
        "grass_col": (34, 92, 58),
        "grass_hi": (72, 156, 98),
        "code_tag": 'bouquet = build_ember_roses(7, wrap="crimson_silk")',
    },
    {
        "id": 2,
        "bouquet_type": "lilies_violet",
        "filename": "02-starlight-lavender-proposal-1080p.mp4",
        "title": "Violet Lilies & Lavender",
        "font": FONT_DIDOT,
        "font_big": FONT_DIDOT,
        "header": "*  written in starlight",
        "lines": [
            ("Out of a billion universes,", 4.10, 4.85, False, (238, 234, 255)),
            ("my heart only compiles you.", 4.90, 5.70, False, (238, 234, 255)),
            ("Say yes to forever with me?", 5.80, 6.80, True, (205, 170, 255)),
        ],
        "btn_text": "Reveal Bouquet",
        "btn_icon": "*",
        "btn_mode": "single",
        "closing": "Written in the Stars",
        "env_dark": (42, 20, 74),
        "env_mid": (126, 68, 198),
        "env_light": (212, 182, 255),
        "seal_col": (165, 85, 245),
        "card_bg": (16, 12, 32),
        "card_border": (190, 150, 255),
        "card_accent": (125, 225, 255),
        "btn_fill": (122, 64, 205),
        "bf_primary": (55, 205, 255),
        "bf_accent": (200, 248, 255),
        "garden_flowers": [(150, 72, 235), (205, 155, 255), (120, 200, 255), (175, 95, 245)],
        "garden_glow": (26, 14, 52),
        "grass_col": (28, 86, 76),
        "grass_hi": (66, 158, 138),
        "bq_flower_h": (274.0, 0.32, 1.10, 0.05, 0.78),
        "bq_bfly_h": (190.0, 1.18),
        "code_tag": 'bouquet = build_violet_lilies(palette="amethyst")',
    },
    {
        "id": 3,
        "bouquet_type": "watercolor_dahlias",
        "filename": "03-golden-hour-watercolor-proposal-1080p.mp4",
        "title": "Golden Watercolor Dahlias",
        "font": FONT_PALATINO,
        "font_big": FONT_PALATINO,
        "header": "// git merge --forever",
        "lines": [
            ("Zero bugs since the day", 4.10, 4.85, False, (242, 246, 255)),
            ("our timelines collided.", 4.90, 5.70, False, (242, 246, 255)),
            ("Be my forever Player Two?", 5.80, 6.80, True, (255, 212, 118)),
        ],
        "btn_text": "Yes, Always",
        "btn_icon": "♥",
        "btn_mode": "dual",
        "btn2_text": "100% Yes",
        "closing": "You & Me, Always",
        "env_dark": (18, 38, 78),
        "env_mid": (46, 108, 210),
        "env_light": (165, 210, 255),
        "seal_col": (245, 165, 45),
        "card_bg": (12, 18, 34),
        "card_border": (130, 190, 255),
        "card_accent": (255, 205, 110),
        "btn_fill": (42, 108, 215),
        "bf_primary": (255, 160, 40),
        "bf_accent": (255, 238, 165),
        "garden_flowers": [(55, 130, 245), (120, 195, 255), (255, 190, 75), (85, 155, 240)],
        "garden_glow": (14, 28, 56),
        "grass_col": (30, 96, 62),
        "grass_hi": (82, 168, 110),
        "code_tag": 'bouquet = paint_watercolor_dahlias(rain=46)',
    },
    {
        "id": 4,
        "bouquet_type": "crystal_heart",
        "filename": "04-crystal-heart-rose-proposal-1080p.mp4",
        "title": "Crystal Heart Pink Rose",
        "font": FONT_GEORGIA_IT,
        "font_big": FONT_PALATINO,
        "header": "♥  sealed in crystal",
        "lines": [
            ("Digital petals never wilt,", 4.10, 4.85, False, (255, 242, 248)),
            ("and neither will my love.", 4.90, 5.70, False, (255, 242, 248)),
            ("Will you marry me?", 5.80, 6.80, True, (255, 182, 212)),
        ],
        "btn_text": "Open Crystal Heart",
        "btn_icon": "♥",
        "btn_mode": "single",
        "closing": "Always & Forever",
        "env_dark": (84, 34, 58),
        "env_mid": (225, 128, 168),
        "env_light": (255, 224, 238),
        "seal_col": (220, 48, 92),
        "card_bg": (28, 16, 24),
        "card_border": (255, 188, 218),
        "card_accent": (175, 235, 200),
        "btn_fill": (214, 84, 138),
        "bf_primary": (245, 52, 92),
        "bf_accent": (255, 195, 210),
        "garden_flowers": [(255, 168, 204), (255, 215, 232), (240, 115, 165), (255, 190, 215)],
        "garden_glow": (42, 18, 34),
        "grass_col": (38, 108, 72),
        "grass_hi": (92, 178, 126),
        "code_tag": 'bouquet = seal_rose_in_crystal_heart(ribbon=True)',
    },
    {
        "id": 5,
        "bouquet_type": "cyber_neon_roses",
        "filename": "05-terminal-love-hack-1080p.mp4",
        "title": "Cyber Teal & Violet Roses",
        "font": FONT_MONO,
        "font_big": FONT_MONO_BOLD,
        "header": "love.py — zsh (80x24)",
        "lines": [
            ('$ heart --target="ONLY YOU"', 4.10, 4.85, False, (150, 255, 228)),
            ("$ status: Uptime = FOREVER", 4.90, 5.70, False, (205, 240, 255)),
            (">>> Will you be mine?", 5.80, 6.80, True, (255, 135, 215)),
        ],
        "btn_text": "RUN: SEND_BOUQUET.sh",
        "btn_icon": "▶",
        "btn_mode": "terminal",
        "closing": "Status: Forever Connected",
        "env_dark": (14, 52, 54),
        "env_mid": (30, 168, 154),
        "env_light": (148, 255, 238),
        "seal_col": (195, 78, 255),
        "card_bg": (10, 18, 22),
        "card_border": (72, 235, 208),
        "card_accent": (195, 120, 255),
        "btn_fill": (22, 148, 136),
        "bf_primary": (188, 86, 255),
        "bf_accent": (160, 245, 255),
        "garden_flowers": [(45, 225, 198), (165, 105, 255), (105, 255, 225), (220, 95, 245)],
        "garden_glow": (10, 34, 36),
        "grass_col": (18, 98, 86),
        "grass_hi": (65, 200, 175),
        "code_tag": 'bouquet = synth_neon_roses(glow="cyan_violet")',
    },
]

def build_fast_code_lines(style):
    """62 lines of rich syntax-highlighted Python for fast 10x scrolling & typing."""
    base = [
        ("import math, numpy as np", "#82aaff"),
        ("from dataclasses import dataclass", "#c792ea"),
        ("", "#d6deeb"),
        ("WIDTH, HEIGHT = 1080, 1920", "#f78c6c"),
        (f'BRAND = "{BRAND_HANDLE}"  # {style["title"]}', "#ecc48d"),
        (style["code_tag"], "#ecc48d"),
        ("", "#d6deeb"),
        ("def bezier3(p0, p1, p2, p3, t):", "#c792ea"),
        ("    u = 1.0 - t", "#d6deeb"),
        ("    return (u**3*p0 + 3*u*u*t*p1 + 3*u*t*t*p2 + t**3*p3)", "#d6deeb"),
        ("", "#d6deeb"),
        ("def smoothstep(e0, e1, x):", "#c792ea"),
        ("    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)", "#82aaff"),
        ("    return t * t * (3.0 - 2.0 * t)", "#d6deeb"),
        ("", "#d6deeb"),
        ("def render_living_garden(canvas, stems=62, blooms=18, t=0.0):", "#c792ea"),
        ("    for i in range(stems):", "#d6deeb"),
        ("        sway = math.sin(t * 1.45 + phase[i] + x[i] * 0.007)", "#82aaff"),
        ("        curve = [bezier2(root, mid + sway, tip) for s in steps]", "#d6deeb"),
        ("        draw_ascii_stem(canvas, curve, leaf_tint, wind=sway)", "#d6deeb"),
        ("    for bloom in garden_flowers:", "#d6deeb"),
        ("        canvas.blit(rotozoom(bloom.sprite, -sway * 0.65))", "#82aaff"),
        ("", "#d6deeb"),
        ("def open_love_letter(butterfly, envelope, t):", "#c792ea"),
        ("    wing_flap = 0.24 + 0.76 * abs(math.cos(t * 15.0))", "#f78c6c"),
        ("    pos = bezier3(origin, sky_arc, seal_anchor, ease(t))", "#82aaff"),
        ("    theta = smoothstep(1.80, 3.15, t) * math.pi", "#d6deeb"),
        ("    if t >= 1.85:", "#c792ea"),
        ("        emit_seal_sparks(envelope.wax_heart, count=32)", "#ff7eb6"),
        ("    flap_y = envelope.top + math.cos(theta) * (eh * 0.54)", "#d6deeb"),
        ("    return flap_y, wing_flap, pos", "#c792ea"),
        ("", "#d6deeb"),
        ("def emerge_and_unfold(letter, envelope, t):", "#c792ea"),
        ("    slide = ease_out_cubic((t - 2.85) / 1.25)", "#82aaff"),
        ("    unfold = ease_in_out((t - 3.90) / 0.95)", "#82aaff"),
        ("    size = lerp((556, 328), (780, 645), unfold)", "#f78c6c"),
        ("    clip_pocket(letter, max_y=envelope.bottom - 14)", "#d6deeb"),
        ("    lines = [", "#d6deeb"),
        (f'        "{style["lines"][0][0]}",', "#ecc48d"),
        (f'        "{style["lines"][1][0]}",', "#ecc48d"),
        (f'        "{style["lines"][2][0]}",', "#ff7eb6"),
        ("    ]", "#d6deeb"),
        ("    typewriter_reveal(letter, lines, speed=165)", "#82aaff"),
        ("", "#d6deeb"),
        ("def handle_proposal_button(butterfly, btn, t):", "#c792ea"),
        (f'    label = "{style["btn_text"]}"', "#ecc48d"),
        ("    if butterfly.swoop_tap(btn, trigger_at=8.35):", "#c792ea"),
        ("        ring_radius = 35 + 500 * ease_out_cubic(t - 8.25)", "#f78c6c"),
        ("        spawn_particle_burst(btn.center, count=60)", "#ff7eb6"),
        ("        return True", "#ff5874"),
        ("    return False", "#ff5874"),
        ("", "#d6deeb"),
        ("def shade_3d_petals(grid, normal, light=(-0.3, -0.8, 0.5)):", "#c792ea"),
        ("    spec = np.clip(np.dot(normal, light), 0.0, 1.0) ** 3.2", "#82aaff"),
        ("    rim = np.power(1.0 - np.abs(normal[..., 2]), 2.4)", "#82aaff"),
        ("    lum = 0.24 + 0.62 * spec + 0.34 * rim", "#f78c6c"),
        ("    chars = ASCII_RAMP[(lum * (len(ASCII_RAMP) - 1)).astype(int)]", "#d6deeb"),
        ("    return compose_bloom(chars, glow_bloom(lum, radius=9))", "#82aaff"),
        ("", "#d6deeb"),
        ("def main():", "#c792ea"),
        ("    for frame in range(450):  # 1080x1920 @ 30fps HD", "#637777"),
        ("        encode_frame(render_scene(frame / 30.0))", "#82aaff"),
    ]
    out = []
    for idx, (text, hexcol) in enumerate(base):
        out.append((str(301 + idx), text, hexcol))
    return out

def make_word_stipple_sprite(w, h, pts, base_rgb, highlight_rgb, words, font_tiny, seed=1, step=9):
    surf = pygame.Surface((w, h), pygame.SRCALPHA)
    fill_col = (int(base_rgb[0] * 0.48), int(base_rgb[1] * 0.48), int(base_rgb[2] * 0.48), 238)
    pygame.draw.polygon(surf, fill_col, pts)
    rng = np.random.default_rng(seed)
    word_str = "".join(words)
    wi = 0
    mask = pygame.mask.from_surface(surf)
    cx_mid, cy_mid = w * 0.5, h * 0.45
    max_d = max(1.0, math.hypot(w * 0.5, h * 0.5))
    for ly in range(2, h - 6, step + 1):
        for lx in range(2, w - 6, step):
            if not mask.get_at((lx, ly)):
                continue
            ch = word_str[wi % len(word_str)]
            wi += 1
            if ch == " ":
                continue
            grad = 1.0 - clamp(math.hypot(lx - cx_mid * 0.85, ly - cy_mid * 0.7) / max_d, 0.0, 1.0)
            tc = clamp(0.25 + 0.65 * grad + rng.uniform(-0.12, 0.12), 0.0, 1.0)
            cr = int(base_rgb[0] * (1 - tc) + highlight_rgb[0] * tc)
            cg = int(base_rgb[1] * (1 - tc) + highlight_rgb[1] * tc)
            cb = int(base_rgb[2] * (1 - tc) + highlight_rgb[2] * tc)
            gs = font_tiny.render(ch, True, (cr, cg, cb))
            gs.set_alpha(int(clamp(165 + 90 * grad, 0, 255)))
            surf.blit(gs, (lx, ly))
    rim = (min(255, int(highlight_rgb[0])), min(255, int(highlight_rgb[1])), min(255, int(highlight_rgb[2])), 235)
    pygame.draw.polygon(surf, rim, pts, 3)
    return surf

def make_garden_flower_sprite(size, col_rgb, font_tiny, seed=1, kind=0):
    s = pygame.Surface((size, size), pygame.SRCALPHA)
    cx = cy = size // 2
    r_outer = size * 0.44
    hi = (min(255, int(col_rgb[0] * 0.55 + 125)), min(255, int(col_rgb[1] * 0.55 + 125)), min(255, int(col_rgb[2] * 0.55 + 125)))
    pygame.draw.circle(s, (*col_rgb, 34), (cx, cy), int(r_outer * 1.08))
    n_petals = 5 if kind == 0 else (6 if kind == 1 else 3)
    for k in range(n_petals):
        ang = (k / n_petals) * math.tau - math.pi * 0.5
        if kind == 2:
            ang = -math.pi * 0.5 + (k - 1) * 0.42
        px = cx + math.cos(ang) * (r_outer * 0.46)
        py = cy + math.sin(ang) * (r_outer * 0.46)
        pr = r_outer * (0.48 if kind != 2 else 0.58)
        pts = []
        for i in range(12):
            a = (i / 12.0) * math.tau
            rx = pr * (0.85 if kind != 2 else 0.65)
            ry = pr * 1.08
            lx, ly = math.cos(a) * rx, math.sin(a) * ry
            ca, sa = math.cos(ang), math.sin(ang)
            pts.append((px + lx * ca - ly * sa, py + lx * sa + ly * ca))
        pygame.draw.polygon(s, (*col_rgb, 185), pts)
        pygame.draw.polygon(s, (*hi, 220), pts, 2)
    chars = "rose*bloom"
    rng = np.random.default_rng(seed)
    for _ in range(18):
        rr = rng.uniform(0, r_outer * 0.72)
        aa = rng.uniform(0, math.tau)
        gx, gy = int(cx + math.cos(aa) * rr), int(cy + math.sin(aa) * rr)
        ch = chars[int(rng.integers(0, len(chars)))]
        gs = font_tiny.render(ch, True, hi)
        gs.set_alpha(200)
        s.blit(gs, (gx - 4, gy - 6))
    pygame.draw.circle(s, (255, 220, 115, 240), (cx, cy), max(4, int(size * 0.10)))
    pygame.draw.circle(s, (255, 248, 210, 255), (cx, cy), max(2, int(size * 0.05)))
    return s

def make_butterfly_wings(primary, accent, font_tiny):
    ww, wh = 120, 130
    cy = 62
    upper_r = [(2, -6), (24, -36), (54, -51), (66, -27), (51, 0), (21, 6)]
    lower_r = [(4, 3), (36, 9), (45, 33), (24, 48), (6, 27)]
    wings = {}
    for side in (-1, 1):
        ox = 12 if side == 1 else ww - 12
        u_pts = [(ox + side * x, cy + y) for (x, y) in upper_r]
        l_pts = [(ox + side * x, cy + y) for (x, y) in lower_r]
        surf = pygame.Surface((ww, wh), pygame.SRCALPHA)
        l_sp = make_word_stipple_sprite(ww, wh, l_pts, (int(primary[0]*0.72), int(primary[1]*0.72), int(primary[2]*0.72)), accent, ["fly", "morpho"], font_tiny, seed=11+side, step=8)
        u_sp = make_word_stipple_sprite(ww, wh, u_pts, primary, accent, ["morpho", "love", "fly"], font_tiny, seed=21+side, step=8)
        surf.blit(l_sp, (0, 0))
        surf.blit(u_sp, (0, 0))
        wings[side] = surf
    return wings

def draw_butterfly_fast(surface, wings, cx, cy, scale, angle_deg, flap_t, accent, alpha=255):
    if alpha <= 2:
        return
    flap = 0.24 + 0.76 * abs(math.cos(flap_t))
    rad = math.radians(angle_deg)
    ca, sa = math.cos(rad), math.sin(rad)
    for side in (-1, 1):
        ws = wings[side]
        nw = max(4, int(ws.get_width() * scale * flap))
        nh = max(4, int(ws.get_height() * scale))
        scaled = pygame.transform.smoothscale(ws, (nw, nh))
        rot = pygame.transform.rotozoom(scaled, -angle_deg, 1.0)
        rot.set_alpha(alpha)
        anchor_dx = side * (nw * 0.40)
        rect = rot.get_rect(center=(cx + anchor_dx * ca, cy + anchor_dx * sa))
        surface.blit(rot, rect)
    tmp = pygame.Surface((120, 120), pygame.SRCALPHA)
    bc = 60
    pygame.draw.line(tmp, (255, 240, 232, alpha), (bc, bc - 22), (bc, bc + 26), max(3, int(4 * scale)))
    pygame.draw.line(tmp, (*accent, alpha), (bc, bc - 20), (bc - 12, bc - 40), 2)
    pygame.draw.line(tmp, (*accent, alpha), (bc, bc - 20), (bc + 12, bc - 40), 2)
    brot = pygame.transform.rotozoom(tmp, -angle_deg, scale)
    surface.blit(brot, brot.get_rect(center=(cx, cy)))

def draw_heart(surface, cx, cy, size, color, alpha=255):
    if alpha <= 2:
        return
    pts = []
    for i in range(40):
        t = (i / 40.0) * math.tau
        hx = 16 * (math.sin(t) ** 3)
        hy = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + hx * size / 16.0, cy + hy * size / 16.0))
    tmp = pygame.Surface((int(size * 3), int(size * 3)), pygame.SRCALPHA)
    oc = int(size * 1.5)
    lpts = [(x - cx + oc, y - cy + oc) for (x, y) in pts]
    pygame.draw.polygon(tmp, (*color, alpha), lpts)
    pygame.draw.polygon(tmp, (255, 230, 235, alpha), lpts, 3)
    surface.blit(tmp, (int(cx - oc), int(cy - oc)))

def recolor_hsv_selective(art_uint8, fh_base, fh_slope, fs_mul, fv_boost, p_stam, bh_base, bs_mul, recolor_all_warm=False):
    art = art_uint8.astype(np.float32) / 255.0
    r, g, b = art[:, :, 0], art[:, :, 1], art[:, :, 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    diff = mx - mn
    sat = np.where(mx > 1e-5, diff / (mx + 1e-8), 0.0)
    val = mx

    h = np.zeros_like(mx)
    mask = diff > 1e-5
    rm = mask & (mx == r)
    gm = mask & (mx == g)
    bm = mask & (mx == b)
    h[rm] = (60.0 * ((g[rm] - b[rm]) / diff[rm])) % 360.0
    h[gm] = (60.0 * ((b[gm] - r[gm]) / diff[gm]) + 120.0) % 360.0
    h[bm] = (60.0 * ((r[bm] - g[bm]) / diff[bm]) + 240.0) % 360.0

    def sm(e0, e1, x):
        t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
        return t * t * (3.0 - 2.0 * t)

    h_signed = ((h + 180.0) % 360.0) - 180.0
    w_hue_f = sm(-95.0, -60.0, h_signed) * (1.0 - sm(38.0, 58.0, h_signed))
    if recolor_all_warm:
        w_f = w_hue_f * sm(0.03, 0.10, sat)
    else:
        stamen_mask = sm(0.55, 0.78, sat) * sm(14.0, 22.0, h_signed) * (1.0 - sm(36.0, 48.0, h_signed))
        w_f = w_hue_f * (1.0 - p_stam * stamen_mask) * sm(0.03, 0.10, sat)
    w_b = sm(172.0, 192.0, h) * (1.0 - sm(245.0, 265.0, h)) * sm(0.08, 0.18, sat)

    def hsv2rgb(hd, s, v):
        hd = hd % 360.0
        c = v * s
        hp = hd / 60.0
        x = c * (1.0 - np.abs((hp % 2.0) - 1.0))
        m = v - c
        z = np.zeros_like(c)
        s0, s1, s2, s3, s4, s5 = (hp>=0)&(hp<1), (hp>=1)&(hp<2), (hp>=2)&(hp<3), (hp>=3)&(hp<4), (hp>=4)&(hp<5), (hp>=5)&(hp<6)
        rr = np.select([s0,s1,s2,s3,s4,s5], [c,x,z,z,x,c]) + m
        gg = np.select([s0,s1,s2,s3,s4,s5], [x,c,c,x,z,z]) + m
        bb = np.select([s0,s1,s2,s3,s4,s5], [z,z,x,c,c,x]) + m
        return rr, gg, bb

    fr, fg, fb = hsv2rgb(fh_base + fh_slope * np.clip(h_signed, -35.0, 40.0), np.clip(sat * fs_mul, 0, 0.94), np.clip(val * (1.0 + fv_boost * w_f * (1.0 - val)), 0, 1))
    br, bg_c, bb = hsv2rgb(bh_base + 0.42 * (h - 215.0), np.clip(sat * bs_mul, 0, 0.98), np.clip(val * 1.07, 0, 1))

    wt = np.clip(w_f + w_b, 0.0, 1.0)
    art[:, :, 0] = r * (1.0 - wt) + fr * w_f + br * w_b
    art[:, :, 1] = g * (1.0 - wt) + fg * w_f + bg_c * w_b
    art[:, :, 2] = b * (1.0 - wt) + fb * w_f + bb * w_b
    res = np.clip(art * 255.0, 0, 255).astype(np.uint8)
    res[res.max(axis=2) < 16] = 0
    return res

def load_cropped_png_bouquet(path, y0, y1, cyber_recolor=False):
    s = pygame.image.load(path)
    arr = np.transpose(pygame.surfarray.array3d(s), (1, 0, 2))[y0:y1, :, :]
    if cyber_recolor:
        # Turn crimson/amber ember roses into Bioluminescent Cyber-Teal & Ultraviolet Roses!
        art = arr.astype(np.float32) / 255.0
        r, g, b = art[:,:,0], art[:,:,1], art[:,:,2]
        mx = np.maximum(np.maximum(r, g), b)
        mn = np.minimum(np.minimum(r, g), b)
        diff = mx - mn
        sat = np.where(mx > 1e-5, diff / (mx + 1e-8), 0.0)
        val = mx
        h = np.zeros_like(mx)
        mask = diff > 1e-5
        rm, gm, bm = mask&(mx==r), mask&(mx==g), mask&(mx==b)
        h[rm] = (60.0 * ((g[rm] - b[rm]) / diff[rm])) % 360.0
        h[gm] = (60.0 * ((b[gm] - r[gm]) / diff[gm]) + 120.0) % 360.0
        h[bm] = (60.0 * ((r[bm] - g[bm]) / diff[bm]) + 240.0) % 360.0
        hs = ((h + 180.0) % 360.0) - 180.0
        # Map deep crimson (-20..15) -> Neon Cyber Teal (172 deg); warm gold/cream (18..48) -> Electric Violet-Cyan (276..195)
        is_red = np.clip(1.0 - np.abs(hs) / 22.0, 0.0, 1.0)
        th = 278.0 * (1.0 - is_red) + 174.0 * is_red
        ts = np.clip(sat * 1.25 + 0.12 * is_red, 0.0, 0.96)
        tv = np.clip(val * 1.12, 0.0, 1.0)
        c = tv * ts
        hp = (th % 360.0) / 60.0
        x = c * (1.0 - np.abs((hp % 2.0) - 1.0))
        m = tv - c
        z = np.zeros_like(c)
        s0, s1, s2, s3, s4, s5 = (hp>=0)&(hp<1), (hp>=1)&(hp<2), (hp>=2)&(hp<3), (hp>=3)&(hp<4), (hp>=4)&(hp<5), (hp>=5)&(hp<6)
        rr = np.select([s0,s1,s2,s3,s4,s5], [c,x,z,z,x,c]) + m
        gg = np.select([s0,s1,s2,s3,s4,s5], [x,c,c,x,z,z]) + m
        bb = np.select([s0,s1,s2,s3,s4,s5], [z,z,x,c,c,x]) + m
        w = np.clip((sat - 0.04) / 0.08, 0.0, 1.0) * (1.0 - np.clip((hs - 68.0)/15.0, 0.0, 1.0) * np.clip((155.0 - hs)/15.0, 0.0, 1.0))
        art[:,:,0] = r * (1-w) + rr * w
        art[:,:,1] = g * (1-w) + gg * w
        art[:,:,2] = b * (1-w) + bb * w
        arr = np.clip(art * 255.0, 0, 255).astype(np.uint8)
    arr[arr.max(axis=2) < 16] = 0
    surf = pygame.surfarray.make_surface(np.transpose(arr, (1, 0, 2)))
    # Fit inside (W=1080, target_h=1110) preserving aspect ratio
    sh, sw = arr.shape[0], arr.shape[1]
    scale = min(1000.0 / sw, 1020.0 / sh)
    nw, nh = int(sw * scale), int(sh * scale)
    scaled = pygame.transform.smoothscale(surf, (nw, nh))
    canvas = pygame.Surface((W, ART_H))
    canvas.fill((0, 0, 0))
    canvas.blit(scaled, ((W - nw) // 2, (ART_H - nh) // 2 + 44))
    canvas.set_colorkey((0, 0, 0))
    return canvas


def build_3d_bouquet_model(canvas_surf, seed=1):
    """Precompute 3D depth map, surface normals, and ~8500 spiral assembly particles for 1080p bouquets."""
    arr = np.transpose(pygame.surfarray.array3d(canvas_surf), (1, 0, 2)) # (ART_H, W, 3)
    h, w, _ = arr.shape
    lum = (0.2126 * arr[:,:,0] + 0.7152 * arr[:,:,1] + 0.0722 * arr[:,:,2]) / 255.0
    mask = arr.max(axis=2) >= 18

    # Smooth 3D dome depth from bounding box & luminance relief
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return arr, np.zeros((h, w), np.float32), np.zeros((h, w), np.float32), np.zeros((h, w), np.float32), []
    cx, cy = float(xs.mean()), float(ys.mean() - 40)
    rx = max(120.0, float(xs.max() - xs.min()) * 0.52)
    ry = max(120.0, float(ys.max() - ys.min()) * 0.52)

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rad = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    dome = np.sqrt(np.maximum(0.0, 1.0 - np.minimum(1.0, rad * 0.82) ** 2))
    z_map = np.where(mask, np.clip(dome * 0.78 + lum * 0.28, 0.0, 1.0), 0.0).astype(np.float32)

    # Surface gradients for volumetric 3D specular sweep
    gx = np.zeros_like(z_map)
    gy = np.zeros_like(z_map)
    gx[:, 1:-1] = (z_map[:, 2:] - z_map[:, :-2]) * 18.0
    gy[1:-1, :] = (z_map[2:, :] - z_map[:-2, :]) * 18.0
    nz = np.ones_like(z_map) * 0.45
    nlen = np.sqrt(gx*gx + gy*gy + nz*nz) + 1e-6
    nx_map = (-gx / nlen).astype(np.float32)
    ny_map = (-gy / nlen).astype(np.float32)

    # Sample ~8000 particle beads on a 7px grid for rapid spiral assembly
    rng = np.random.default_rng(seed)
    step = 7
    sub_y = np.arange(8, h - 8, step)
    sub_x = np.arange(8, w - 8, step)
    gy_idx, gx_idx = np.meshgrid(sub_y, sub_x, indexing="ij")
    valid = mask[gy_idx, gx_idx]
    px = gx_idx[valid].astype(np.float32)
    py = gy_idx[valid].astype(np.float32)
    pz = z_map[gy_idx[valid], gx_idx[valid]]
    pcol = arr[gy_idx[valid], gx_idx[valid]]

    # Subsample to max 8500 for crisp speed
    if len(px) > 8500:
        keep = rng.choice(len(px), size=8500, replace=False)
        px, py, pz, pcol = px[keep], py[keep], pz[keep], pcol[keep]

    # Arrival time: bottom-up & center-outward wave over 0.0 .. 1.65s
    norm_y = np.clip((h - py) / max(1.0, float(h)), 0.0, 1.0)
    dist_c = np.sqrt(((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2)
    arrive = np.clip(norm_y * 0.75 + dist_c * 0.45 + rng.uniform(0.0, 0.45, len(px)), 0.0, 1.65)
    spiral_ang = rng.uniform(0.0, math.tau, len(px))
    spiral_rad = rng.uniform(140.0, 420.0, len(px))
    psize = np.where(lum[py.astype(int), px.astype(int)] > 0.65, 4, 3)

    particles = (px, py, pz, pcol, arrive, spiral_ang, spiral_rad, psize, cx, cy)
    return arr, z_map, nx_map, ny_map, particles

def render_3d_animated_bouquet(model, t_rel, btn_cx, btn_cy, total_dur=6.5):
    """Render 3D spiral particle assembly (0..2.1s) + 3D perspective depth-warped rotation + specular sweep."""
    arr, z_map, nx_map, ny_map, particles = model
    h, w, _ = arr.shape
    out_arr = np.zeros((h, w, 3), dtype=np.uint8)

    # Smooth 3D yaw/pitch/breathing
    yaw = 0.24 * math.sin(t_rel * 1.15)
    pitch = 0.09 * math.sin(t_rel * 0.85 + 0.6)
    z_curve = math.sin(math.pi * smoothstep(0.18, 0.96, clamp(t_rel / total_dur, 0.0, 1.0)))
    zoom = (0.90 + 0.10 * ease_out_cubic(t_rel / 1.5)) * (1.0 + 0.11 * z_curve)

    # 1. Full-res 3D perspective warp + volumetric specular sweep (fades in smoothly as particles lock in 0.9s..2.2s)
    mesh_alpha = smoothstep(0.85, 2.15, t_rel)
    if mesh_alpha > 0.01:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        cx, cy = w * 0.5, h * 0.52
        # Inverse map from target (xx, yy) back to source pixel using 3D depth parallax
        dx = (xx - cx) / max(zoom, 0.2)
        dy = (yy - cy) / max(zoom, 0.2)
        sx = np.clip((cx + dx - z_map * math.sin(yaw) * 72.0).astype(np.int32), 0, w - 1)
        sy = np.clip((cy + dy - z_map * math.sin(pitch) * 44.0).astype(np.int32), 0, h - 1)

        warped = arr[sy, sx].astype(np.float32)
        # Moving volumetric light sheen across petals
        lx = math.sin(t_rel * 1.4) * 0.65
        ly = -0.55 + 0.25 * math.cos(t_rel * 1.1)
        spec = np.clip(nx_map[sy, sx] * lx + ny_map[sy, sx] * ly + 0.45, 0.0, 1.0)
        sheen = 1.0 + 0.28 * (spec ** 3)
        warped = np.clip(warped * sheen[:, :, None] * mesh_alpha, 0, 255).astype(np.uint8)
        out_arr = warped

    surf = pygame.surfarray.make_surface(np.transpose(out_arr, (1, 0, 2)))

    # 2. 3D Spiral Particle Assembly (active 0.0s .. 2.35s, with trailing sparkle dust after)
    if len(particles) > 0 and t_rel < 2.55:
        px, py, pz, pcol, arrive, sang, srad, psize, cx, cy = particles
        # Per-particle progress in [0..1]
        u = np.clip((t_rel - arrive * 0.65) / 0.95, 0.0, 1.0)
        eu = 1.0 - (1.0 - u) ** 3
        curl = (1.0 - eu)
        # Rotate target slightly to match current 3D yaw
        tx = cx + (px - cx) * zoom + pz * math.sin(yaw) * 72.0
        ty = cy + (py - cy) * zoom + pz * math.sin(pitch) * 44.0

        # Origin swirls outward from button center before flying into bouquet!
        cur_ang = sang + curl * 3.8
        cur_x = btn_cx * (curl ** 1.4) + (tx + np.cos(cur_ang) * srad * curl) * (1.0 - curl ** 1.4)
        cur_y = btn_cy * (curl ** 1.4) + (ty + np.sin(cur_ang) * srad * curl * 0.7) * (1.0 - curl ** 1.4)

        vis = (t_rel > arrive * 0.35) & (cur_x >= 0) & (cur_x < w) & (cur_y >= 0) & (cur_y < h)
        # Fade out particles cleanly once high-res mesh is locked in
        p_fade = 1.0 - smoothstep(1.45, 2.50, t_rel)
        if p_fade > 0.02:
            vx = cur_x[vis].astype(np.int32)
            vy = cur_y[vis].astype(np.int32)
            vc = np.clip(pcol[vis].astype(np.float32) * (1.15 + 0.55 * curl[vis, None]) * p_fade, 0, 255).astype(np.uint8)
            vs = psize[vis]
            for i in range(0, len(vx), 1):
                col_i = (int(vc[i, 0]), int(vc[i, 1]), int(vc[i, 2]))
                pygame.draw.circle(surf, col_i, (int(vx[i]), int(vy[i])), int(vs[i]))

    surf.set_colorkey((0, 0, 0))
    return surf

def build_garden_assets(style, f_tiny):
    rng = np.random.default_rng(100 + style["id"] * 17)
    grass = []
    for _ in range(62):
        grass.append((rng.uniform(10, W - 10), rng.uniform(95, 290), rng.uniform(-38, 38), rng.uniform(0, 6.28), int(rng.choice([2, 3, 4])), rng.random() > 0.45))
    flower_specs = [
        (68, 295, 86, 0), (145, 235, 76, 1), (225, 175, 68, 2), (105, 195, 64, 0),
        (1012, 290, 86, 1), (935, 230, 74, 0), (855, 170, 66, 2), (975, 190, 64, 1),
        (295, 145, 62, 0), (385, 125, 58, 2), (475, 138, 60, 1), (595, 135, 60, 0),
        (695, 128, 58, 2), (780, 148, 62, 1),
        (170, 118, 56, 2), (540, 108, 54, 0), (905, 116, 56, 1), (40, 165, 60, 1),
    ]
    sprites = []
    for idx, (fx, fh, fsz, kind) in enumerate(flower_specs):
        col = style["garden_flowers"][idx % len(style["garden_flowers"])]
        sp = make_garden_flower_sprite(fsz, col, f_tiny, seed=300 + idx, kind=kind)
        sprites.append((fx, fh, fsz, rng.uniform(0, 6.28), rng.uniform(-16, 16), sp))
    return grass, sprites

def render_garden(surf, style, grass, flower_sprites, t, fg_only=False, alpha_mul=1.0):
    if alpha_mul <= 0.02:
        return
    gsurf = pygame.Surface((W, ART_H), pygame.SRCALPHA)
    if not fg_only:
        gc = style["garden_glow"]
        for band in range(5):
            bh = 340 - band * 52
            ba = int((28 + band * 14) * alpha_mul)
            pygame.draw.rect(gsurf, (*gc, ba), (0, ART_H - bh, W, bh))
    for gx, gh, lean, phase, thick, is_hi in grass:
        if fg_only and (260 < gx < 820 and gh > 165):
            continue
        sway = math.sin(t * 1.45 + phase + gx * 0.007) * (14.0 * (gh / 240.0))
        p0 = (gx, ART_H + 4)
        p1 = (gx + lean * 0.4 + sway * 0.4, ART_H - gh * 0.55)
        p2 = (gx + lean + sway, ART_H - gh)
        col = style["grass_hi"] if is_hi else style["grass_col"]
        pts = [bezier2(p0, p1, p2, s / 6.0) for s in range(7)]
        pygame.draw.lines(gsurf, (*col, int(205 * alpha_mul)), False, pts, thick)
    for fx, fh, fsz, phase, lean, sp in flower_sprites:
        if fg_only and (280 < fx < 800):
            continue
        sway = math.sin(t * 1.35 + phase + fx * 0.006) * 14.0
        p0 = (fx, ART_H + 6)
        p1 = (fx + lean * 0.5 + sway * 0.4, ART_H - fh * 0.55)
        p2 = (fx + lean + sway, ART_H - fh)
        pts = [bezier2(p0, p1, p2, s / 7.0) for s in range(8)]
        pygame.draw.lines(gsurf, (*style["grass_hi"], int(225 * alpha_mul)), False, pts, 3)
        lm = bezier2(p0, p1, p2, 0.48)
        side = 1 if lean >= 0 else -1
        pygame.draw.polygon(gsurf, (*style["grass_col"], int(215 * alpha_mul)), [lm, (lm[0] + side * 24, lm[1] - 14), (lm[0] + side * 32, lm[1] - 2), (lm[0] + side * 12, lm[1] + 5)])
        rot_sp = pygame.transform.rotozoom(sp, -sway * 0.65, 1.0)
        rot_sp.set_alpha(int(245 * alpha_mul))
        gsurf.blit(rot_sp, rot_sp.get_rect(center=(int(p2[0]), int(p2[1]))))
    surf.blit(gsurf, (0, 0))

def build_envelope_sprites(style, f_tiny):
    ew, eh = 620, 370
    pad = 20
    sw, sh = ew + pad * 2, eh + pad * 2
    cx, cy = sw * 0.5, sh * 0.5
    tl, tr = (pad, pad), (pad + ew, pad)
    bl, br = (pad, pad + eh), (pad + ew, pad + eh)
    mid = (cx, cy + eh * 0.08)
    back = make_word_stipple_sprite(sw, sh, [tl, tr, br, bl], style["env_dark"], style["env_mid"], ["love", "you"], f_tiny, seed=1, step=10)
    front = pygame.Surface((sw, sh), pygame.SRCALPHA)
    front.blit(make_word_stipple_sprite(sw, sh, [tl, mid, bl], style["env_mid"], style["env_light"], ["rose", "love"], f_tiny, seed=3, step=10), (0, 0))
    front.blit(make_word_stipple_sprite(sw, sh, [tr, br, mid], (int(style["env_mid"][0]*0.92), int(style["env_mid"][1]*0.92), int(style["env_mid"][2]*0.92)), style["env_light"], ["rose", "love"], f_tiny, seed=4, step=10), (0, 0))
    front.blit(make_word_stipple_sprite(sw, sh, [bl, mid, br], (min(255, int(style["env_mid"][0]*1.08)), min(255, int(style["env_mid"][1]*1.08)), min(255, int(style["env_mid"][2]*1.08))), style["env_light"], ["forever", "love"], f_tiny, seed=5, step=10), (0, 0))
    fh = int(eh * 0.55)
    flap_closed = make_word_stipple_sprite(sw, fh + pad * 2, [(pad, pad), (pad + ew, pad), (cx, pad + fh)], style["env_mid"], style["env_light"], ["love", "seal"], f_tiny, seed=6, step=10)
    flap_open = make_word_stipple_sprite(sw, fh + pad * 2, [(pad, fh + pad), (pad + ew, fh + pad), (cx, pad)], style["env_dark"], style["env_light"], ["letter", "love"], f_tiny, seed=2, step=10)
    return ew, eh, pad, back, front, flap_closed, flap_open

def load_style_assets(style):
    pygame.font.init()
    f_tiny = pygame.font.Font(FONT_MONO, 14)
    f_brand = pygame.font.Font(FONT_MONO, 27)
    f_code = pygame.font.Font(FONT_MONO, 19)
    f_header = pygame.font.Font(FONT_MONO, 23)
    is_mono = style["font"] == FONT_MONO
    f_prop = pygame.font.Font(style["font"], 35 if is_mono else 45)
    f_prop_big = pygame.font.Font(style["font_big"], 40 if is_mono else 50)
    f_btn = pygame.font.Font(FONT_MONO_BOLD, 27)
    f_sym = pygame.font.Font(FONT_MONO_BOLD, 30)

    wings = make_butterfly_wings(style["bf_primary"], style["bf_accent"], f_tiny)
    mini_wings = make_butterfly_wings(style["garden_flowers"][0], style["bf_accent"], f_tiny)
    grass, flower_sprites = build_garden_assets(style, f_tiny)
    env_sprites = build_envelope_sprites(style, f_tiny)

    model_3d = None
    if style["bouquet_type"] == "ember_roses":
        sb = load_cropped_png_bouquet(SRC_EMBER_PNG, 340, 1695, cyber_recolor=False)
        model_3d = build_3d_bouquet_model(sb, seed=101)
    elif style["bouquet_type"] == "watercolor_dahlias":
        sb = load_cropped_png_bouquet(SRC_WATERCOLOR_PNG, 50, 1715, cyber_recolor=False)
        model_3d = build_3d_bouquet_model(sb, seed=202)
    elif style["bouquet_type"] == "cyber_neon_roses":
        sb = load_cropped_png_bouquet(SRC_EMBER_PNG, 340, 1695, cyber_recolor=True)
        model_3d = build_3d_bouquet_model(sb, seed=303)

    rng = np.random.default_rng(42 + style["id"])
    stars = [
        (rng.uniform(30, W - 30), rng.uniform(30, ART_H - 30), rng.uniform(1.0, 3.8),
         rng.uniform(0, 6.28), rng.uniform(1.2, 3.2), rng.random() > 0.55)
        for _ in range(78)
    ]
    seal_sparks = [
        (rng.uniform(0, math.tau), rng.uniform(50, 195), rng.choice([style["btn_icon"], "*", "·"]),
         rng.choice([style["seal_col"], style["bf_accent"], style["env_light"]]))
        for _ in range(32)
    ]
    burst_p = [
        (rng.uniform(0, math.tau), rng.uniform(85, 420), rng.choice([style["btn_icon"], "*", "·", "+"]),
         rng.choice([style["card_border"], style["bf_accent"], style["card_accent"]]))
        for _ in range(60)
    ]
    bq_fx = [
        (rng.uniform(80, W - 80), rng.uniform(80, ART_H - 80), rng.uniform(0.3, 1.0), rng.uniform(0, 6.28), rng.uniform(35, 95))
        for _ in range(44)
    ]
    code_lines = build_fast_code_lines(style)
    return (f_tiny, f_brand, f_code, f_header, f_prop, f_prop_big, f_btn, f_sym,
            wings, mini_wings, grass, flower_sprites, env_sprites, model_3d,
            stars, seal_sparks, burst_p, bq_fx, code_lines)

def render_style_frame(fi, style, src_vid_frames, assets):
    (f_tiny, f_brand, f_code, f_header, f_prop, f_prop_big, f_btn, f_sym,
     wings, mini_wings, grass, flower_sprites, env_sprites, model_3d,
     stars, seal_sparks, burst_p, bq_fx, code_lines) = assets
    ew, eh, pad, env_back, env_front, flap_closed, flap_open = env_sprites
    t = fi / float(FPS)

    surf = pygame.Surface((W, H))
    surf.fill((5, 5, 9))

    # 1. Starry sky & fireflies
    for sx, sy, sr, sp, spd, is_ff in stars:
        tw = 0.25 + 0.75 * (0.5 + 0.5 * math.sin(t * spd + sp))
        dy = math.sin(t * 0.8 + sp) * (14.0 if is_ff else 5.0)
        dx = math.cos(t * 0.6 + sp) * (10.0 if is_ff else 0.0)
        col = (int(style["bf_accent"][0] * tw), int(style["bf_accent"][1] * tw), int(style["bf_accent"][2] * tw)) if is_ff else (int(190 * tw), int(165 * tw), int(215 * tw))
        pygame.draw.circle(surf, col, (int(sx + dx), int(sy + dy)), max(1, int(sr)))

    # 2. Living Flower Garden
    garden_bg_a = 1.0 - 0.35 * smoothstep(8.5, 9.5, t)
    render_garden(surf, style, grass, flower_sprites, t, fg_only=False, alpha_mul=garden_bg_a)

    if t < 9.2:
        mb_a = int(215 * smoothstep(0.3, 1.0, t) * (1.0 - smoothstep(8.3, 9.1, t)))
        if mb_a > 2:
            draw_butterfly_fast(surf, mini_wings, 135 + 36 * math.sin(t * 1.1), 835 + 24 * math.cos(t * 1.5), 0.42, -18 + 14 * math.sin(t * 1.2), t * 9.5, style["bf_accent"], alpha=mb_a)
            draw_butterfly_fast(surf, mini_wings, 945 + 34 * math.cos(t * 0.95), 820 + 26 * math.sin(t * 1.35), 0.40, 16 + 14 * math.cos(t * 1.1), t * 10.2 + 1.4, style["bf_accent"], alpha=mb_a)

    # 3. Envelope & Rising/Unfolding Letter
    env_drop = 220.0 * smoothstep(3.85, 5.15, t)
    env_cx, env_cy = W * 0.5, 695.0 + env_drop
    env_top = env_cy - eh * 0.5
    env_bottom = env_cy + eh * 0.5
    env_alpha = int(255 * smoothstep(0.0, 0.65, t) * (1.0 - smoothstep(3.95, 5.05, t)))

    theta = smoothstep(1.80, 3.15, t) * math.pi
    cos_th = math.cos(theta)
    flap_tip_y = env_top + cos_th * (eh * 0.54)

    slide = ease_out_cubic((t - 2.85) / 1.25)
    unfold = ease_in_out((t - 3.90) / 0.95)
    letter_alpha = int(255 * smoothstep(2.85, 3.20, t) * (1.0 - smoothstep(8.95, 9.65, t)))

    lw = int(556 + (780 - 556) * unfold)
    lh = int(328 + (645 - 328) * unfold)
    lx = int((W - lw) * 0.5)
    ly_slide = (env_top + 20) - slide * (lh + 36)
    ly = int(ly_slide * (1.0 - unfold) + (245 + 10 * math.sin(t * 1.4)) * unfold)

    btn_cx = lx + lw // 2
    btn_cy = ly + 550

    def blit_env_back():
        if env_alpha <= 2:
            return
        eb = env_back.copy()
        eb.set_alpha(env_alpha)
        surf.blit(eb, (int(env_cx - ew * 0.5 - pad), int(env_top - pad)))
        if theta >= math.pi * 0.5:
            fh_cur = max(4, int(abs(cos_th) * (eh * 0.55 + pad * 2)))
            f_sc = pygame.transform.smoothscale(flap_open, (ew + pad * 2, fh_cur))
            f_sc.set_alpha(env_alpha)
            surf.blit(f_sc, (int(env_cx - ew * 0.5 - pad), int(env_top - fh_cur + pad)))

    def blit_env_front():
        if env_alpha <= 2:
            return
        ef = env_front.copy()
        ef.set_alpha(env_alpha)
        surf.blit(ef, (int(env_cx - ew * 0.5 - pad), int(env_top - pad)))
        if theta < math.pi * 0.5:
            fh_cur = max(4, int(abs(cos_th) * (eh * 0.55 + pad * 2)))
            f_sc = pygame.transform.smoothscale(flap_closed, (ew + pad * 2, fh_cur))
            f_sc.set_alpha(env_alpha)
            surf.blit(f_sc, (int(env_cx - ew * 0.5 - pad), int(env_top - pad)))
        seal_alpha = int(env_alpha * (1.0 - smoothstep(1.82, 2.25, t)))
        if seal_alpha > 2:
            draw_heart(surf, env_cx, flap_tip_y - 6, 36, style["seal_col"], alpha=seal_alpha)

    blit_env_back()
    if t >= 4.05:
        blit_env_front()

    if letter_alpha > 2:
        card = pygame.Surface((lw + 60, lh + 60), pygame.SRCALPHA)
        glow_a = int(letter_alpha * 0.16 * smoothstep(3.4, 4.4, t))
        pygame.draw.rect(card, (*style["card_border"], glow_a), (12, 12, lw + 36, lh + 36), border_radius=32)
        pygame.draw.rect(card, (*style["card_bg"], int(letter_alpha * 0.97)), (30, 30, lw, lh), border_radius=22)
        pygame.draw.rect(card, (*style["card_border"], int(letter_alpha * 0.88)), (30, 30, lw, lh), width=3, border_radius=22)
        pygame.draw.rect(card, (*style["card_accent"], int(letter_alpha * 0.30)), (48, 48, lw - 36, lh - 36), width=2, border_radius=14)

        if style["btn_mode"] == "terminal":
            for di, dc in enumerate([(255, 95, 86), (255, 189, 46), (39, 201, 63)]):
                pygame.draw.circle(card, (*dc, letter_alpha), (74 + di * 26, 74), 8)
            pygame.draw.line(card, (*style["card_border"], int(letter_alpha * 0.35)), (48, 102), (30 + lw - 18, 102), 2)

        fold_a = int(letter_alpha * 0.35 * smoothstep(3.1, 3.8, t) * (1.0 - smoothstep(4.3, 4.95, t)))
        if fold_a > 2:
            pygame.draw.line(card, (255, 215, 230, fold_a), (36, 30 + lh // 2), (30 + lw - 6, 30 + lh // 2), 3)

        hdr_a = int(letter_alpha * smoothstep(3.75, 4.35, t))
        if hdr_a > 2:
            hdr = f_header.render(style["header"], True, style["card_border"])
            hdr.set_alpha(hdr_a)
            card.blit(hdr, (30 + (lw - hdr.get_width()) // 2, 74 if style["btn_mode"] != "terminal" else 62))

        y_cursor = 172
        for text_str, t_s, t_e, is_big, col in style["lines"]:
            prog = clamp((t - t_s) / (t_e - t_s), 0.0, 1.0)
            if prog > 0 and lh > 380:
                shown = text_str[: max(1, int(len(text_str) * prog))]
                fnt = f_prop_big if is_big else f_prop
                ts = fnt.render(shown, True, col)
                ts.set_alpha(letter_alpha)
                card.blit(ts, (30 + (lw - ts.get_width()) // 2, y_cursor))
            y_cursor += 92 if is_big else 84

        if t > 6.45 and lh > 500:
            hp = smoothstep(6.45, 7.0, t)
            hs = f_sym.render(style["btn_icon"], True, style["seal_col"])
            hs.set_alpha(int(letter_alpha * hp))
            card.blit(hs, (30 + lw // 2 - hs.get_width() // 2, 438))

        btn_prog = smoothstep(6.65, 7.35, t)
        if btn_prog > 0.01 and lh > 580:
            click_t = smoothstep(8.25, 8.42, t) * (1.0 - smoothstep(8.42, 8.65, t))
            btn_scale = 1.0 - 0.08 * click_t + 0.03 * smoothstep(8.45, 8.75, t)
            glow_boost = smoothstep(8.15, 8.45, t)
            if style["btn_mode"] == "dual":
                bw, bh = int(260 * btn_scale), int(78 * btn_scale)
                bx1 = 30 + lw // 2 - bw - 14
                bx2 = 30 + lw // 2 + 14
                by = 510 + (78 - bh) // 2
                btn_cx = lx + (bx1 - 30) + bw // 2
                btn_cy = ly + (by - 30) + bh // 2
                for bx_i, lbl_i, active_i in [(bx1, f"{style['btn_icon']}  {style['btn_text']}", True), (bx2, style["btn2_text"], False)]:
                    fc = style["btn_fill"] if active_i else (38, 52, 84)
                    b_col = (min(255, int(fc[0] + 75 * (glow_boost if active_i else 0))),
                             min(255, int(fc[1] + 90 * (glow_boost if active_i else 0))),
                             min(255, int(fc[2] + 60 * (glow_boost if active_i else 0))),
                             int(letter_alpha * btn_prog))
                    if active_i:
                        pygame.draw.rect(card, (*style["card_border"], int(letter_alpha * btn_prog * (0.30 + 0.45 * glow_boost))), (bx_i - 8, by - 8, bw + 16, bh + 16), border_radius=44)
                    pygame.draw.rect(card, b_col, (bx_i, by, bw, bh), border_radius=39)
                    pygame.draw.rect(card, (*style["card_accent"], int(letter_alpha * btn_prog)), (bx_i, by, bw, bh), width=3, border_radius=39)
                    bt = f_btn.render(lbl_i, True, (255, 250, 252))
                    bt.set_alpha(int(letter_alpha * btn_prog))
                    card.blit(bt, (bx_i + (bw - bt.get_width()) // 2, by + (bh - bt.get_height()) // 2))
            else:
                bw, bh = int(500 * btn_scale), int(82 * btn_scale)
                bx = 30 + (lw - bw) // 2
                by = 510 + (82 - bh) // 2
                b_col = (
                    min(255, int(style["btn_fill"][0] + 70 * glow_boost)),
                    min(255, int(style["btn_fill"][1] + 90 * glow_boost)),
                    min(255, int(style["btn_fill"][2] + 70 * glow_boost)),
                    int(letter_alpha * btn_prog),
                )
                pygame.draw.rect(card, (*style["card_border"], int(letter_alpha * btn_prog * (0.28 + 0.48 * glow_boost))), (bx - 9, by - 9, bw + 18, bh + 18), border_radius=46)
                pygame.draw.rect(card, b_col, (bx, by, bw, bh), border_radius=41)
                pygame.draw.rect(card, (*style["card_accent"], int(letter_alpha * btn_prog)), (bx, by, bw, bh), width=3, border_radius=41)
                bt = f_btn.render(f"{style['btn_icon']}  {style['btn_text']}  →", True, (255, 252, 254))
                bt.set_alpha(int(letter_alpha * btn_prog))
                card.blit(bt, (bx + (bw - bt.get_width()) // 2, by + (bh - bt.get_height()) // 2))

        if t < 4.05:
            clip_rect = pygame.Rect(int(env_cx - ew * 0.46), 0, int(ew * 0.92), int(env_bottom - 14))
            surf.set_clip(clip_rect)
        surf.blit(card, (lx - 30, ly - 30))
        surf.set_clip(None)

    if t < 4.05:
        blit_env_front()

    # 4. Wax seal sparks
    if 1.85 <= t <= 2.80:
        sp_p = (t - 1.85) / 0.95
        sx0, sy0 = env_cx, env_top + eh * 0.54
        for ang, spd, ch, col in seal_sparks:
            px = sx0 + math.cos(ang) * spd * ease_out_cubic(sp_p)
            py = sy0 + math.sin(ang) * spd * ease_out_cubic(sp_p) - 36 * sp_p
            pa = int(255 * (1.0 - smoothstep(0.2, 1.0, sp_p)))
            if pa > 5:
                ps = f_header.render(ch, True, col)
                ps.set_alpha(pa)
                surf.blit(ps, (int(px), int(py)))

    # 5. Button click ripple & burst
    if 8.25 <= t <= 9.9:
        bt_p = (t - 8.25) / 1.45
        ring_r = 35 + 500 * ease_out_cubic(bt_p)
        ring_a = int(235 * (1.0 - smoothstep(0.0, 0.9, bt_p)))
        if ring_a > 2:
            rtmp = pygame.Surface((W, ART_H), pygame.SRCALPHA)
            pygame.draw.circle(rtmp, (*style["card_border"], ring_a), (int(btn_cx), int(btn_cy)), int(ring_r), 4)
            surf.blit(rtmp, (0, 0))
        for ang, spd, ch, col in burst_p:
            px = btn_cx + math.cos(ang) * spd * ease_out_cubic(bt_p)
            py = btn_cy + math.sin(ang) * spd * ease_out_cubic(bt_p) - 60 * bt_p
            pa = int(255 * (1.0 - smoothstep(0.25, 1.0, bt_p)))
            if pa > 5 and 0 <= px < W and 0 <= py < ART_H:
                ps = f_header.render(ch, True, col)
                ps.set_alpha(pa)
                surf.blit(ps, (int(px), int(py)))

    # 6. Distinct Bouquet Finale per Style (8.50s -> 15.0s)
    if t >= 8.50:
        bq_alpha = smoothstep(8.50, 9.35, t)
        u_bq = clamp((t - 8.50) / (15.0 - 8.50), 0.0, 1.0)
        btype = style["bouquet_type"]

        if btype == "lilies_violet":
            src_t = 0.4 + u_bq * 5.8
            src_idx = clamp(int(src_t * 30), 0, src_vid_frames.shape[0] - 1)
            fh_b, fh_s, fs_m, fv_b, p_st = style["bq_flower_h"]
            bh_b, bs_m = style["bq_bfly_h"]
            bq_art = recolor_hsv_selective(src_vid_frames[src_idx], fh_b, fh_s, fs_m, fv_b, p_st, bh_b, bs_m)
            bq_surf = pygame.surfarray.make_surface(np.transpose(bq_art, (1, 0, 2)))
            bq_surf.set_colorkey((0, 0, 0))
        elif btype == "crystal_heart":
            # Rotating 3D pink rose inside crystal heart (source 1.6s -> 14.6s)
            src_t = 1.6 + u_bq * 13.0
            src_idx = clamp(int(src_t * 30), 0, src_vid_frames.shape[0] - 1)
            arr = src_vid_frames[src_idx].copy()
            arr[arr.max(axis=2) < 16] = 0
            bq_surf = pygame.surfarray.make_surface(np.transpose(arr, (1, 0, 2)))
            bq_surf.set_colorkey((0, 0, 0))
        else:
            # True 3D spiral particle assembly -> 3D depth-warped rotation + volumetric sheen!
            bq_surf = render_3d_animated_bouquet(model_3d, t - 8.50, btn_cx, btn_cy)

        if btype in ("lilies_violet", "crystal_heart"):
            bloom_in = 0.86 + 0.14 * ease_out_cubic(u_bq / 0.25) if u_bq < 0.25 else 1.0
            z_curve = math.sin(math.pi * smoothstep(0.18, 0.96, u_bq))
            zoom = bloom_in * (1.0 + 0.14 * z_curve)
            if abs(zoom - 1.0) > 0.002:
                zsurf = pygame.transform.rotozoom(bq_surf, 0.0, zoom)
                zw, zh = zsurf.get_size()
                crop_x = max(0, (zw - W) // 2)
                crop_y = max(0, int((zh - ART_H) * 0.42))
                cw, ch = min(W, zw - crop_x), min(ART_H, zh - crop_y)
                out_s = pygame.Surface((W, ART_H))
                out_s.fill((0, 0, 0))
                out_s.blit(zsurf, ((W - cw) // 2, (ART_H - ch) // 2), (crop_x, crop_y, cw, ch))
                out_s.set_colorkey((0, 0, 0))
                bq_surf = out_s

        bq_surf.set_alpha(int(255 * bq_alpha))
        y_nudge = int(76 * smoothstep(12.2, 13.4, t))
        surf.blit(bq_surf, (0, y_nudge), (0, 0, W, ART_H - y_nudge))

        # Extra live particle animations over the native 1080p bouquets!
        if btype == "ember_roses":
            for fx, fy, fz, fp, fspd in bq_fx:
                py = (fy - ((t - 8.5) * fspd * 1.2)) % ART_H
                px = fx + 18 * math.sin(t * 1.5 + fp)
                pa = int(220 * bq_alpha * (0.4 + 0.6 * math.sin(t * 4.0 + fp)))
                pygame.draw.circle(surf, (255, 200, 110), (int(px), int(py)), max(1, int(3 * fz)))
        elif btype == "watercolor_dahlias":
            for fx, fy, fz, fp, fspd in bq_fx:
                py = (fy + ((t - 8.5) * fspd * 1.6)) % ART_H
                pa = int(190 * bq_alpha)
                pygame.draw.line(surf, (255, 215, 135), (int(fx), int(py)), (int(fx), int(py + 14 * fz)), 2)
        elif btype == "cyber_neon_roses":
            for fx, fy, fz, fp, fspd in bq_fx:
                py = (fy + ((t - 8.5) * fspd * 1.9)) % ART_H
                ch = "01*♥"[int(fp * 10) % 4]
                gs = f_tiny.render(ch, True, (90, 255, 225) if int(fp * 3) % 2 == 0 else (200, 115, 255))
                gs.set_alpha(int(210 * bq_alpha))
                surf.blit(gs, (int(fx), int(py)))

        # Foreground garden rim around bouquet
        render_garden(surf, style, grass, flower_sprites, t, fg_only=True, alpha_mul=bq_alpha)

        # Hero butterfly flies smoothly from the button up to perch on the blooming bouquet!
        if btype in ("ember_roses", "watercolor_dahlias", "crystal_heart", "cyber_neon_roses"):
            u_land = ease_in_out((t - 8.50) / 2.3)
            fx_b, fy_b = bezier3((btn_cx + 165, btn_cy - 10), (960, 420), (880, 180), (775 + 18 * math.sin(t * 1.1), 265 + 16 * math.cos(t * 1.4)), u_land)
            b_ang_f = -35 * (1.0 - u_land) + (-18 + 8 * math.sin(t * 2.0)) * u_land
            flap_f = 15.0 if u_land < 0.9 else 6.5
            draw_butterfly_fast(surf, wings, fx_b, fy_b, 0.94, b_ang_f, t * flap_f, style["bf_accent"], alpha=255)

        if t >= 12.5:
            end_a = int(250 * smoothstep(12.5, 13.4, t))
            txt_s = f_prop.render(style["closing"], True, (255, 232, 244))
            hrt_s = f_sym.render(f" {style['btn_icon']}", True, style["seal_col"])
            tot_w = txt_s.get_width() + hrt_s.get_width()
            x_cap = (W - tot_w) // 2
            txt_s.set_alpha(end_a)
            hrt_s.set_alpha(end_a)
            surf.blit(txt_s, (x_cap, 16))
            surf.blit(hrt_s, (x_cap + txt_s.get_width(), 22))

    # 7. Hero Butterfly (0.0s -> 9.05s)
    bf_alpha = int(255 * smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(8.48, 8.65, t) if style["bouquet_type"] != "lilies_violet" else 1.0 - smoothstep(8.55, 9.05, t)))
    if bf_alpha > 2:
        if t < 1.85:
            u = ease_in_out(t / 1.85)
            bx, by = bezier3((120, 180), (390, 120), (750, 405), (env_cx, env_top + eh * 0.50), u)
            b_ang, b_scale = -20 + 35 * u, 0.85 + 0.25 * u
        elif t < 3.25:
            u = ease_in_out((t - 1.85) / 1.40)
            bx, by = bezier2((env_cx, env_top + eh * 0.50), (env_cx + 52, env_top - 68), (env_cx + 12, flap_tip_y - 12), u)
            b_ang, b_scale = 15 - 25 * u, 1.10
        elif t < 7.5:
            u = ease_in_out((t - 3.25) / 1.35)
            bx, by = bezier2((env_cx + 12, flap_tip_y - 12), (840, 210), (908, 285 + 15 * math.sin(t * 2.0)), u)
            b_ang, b_scale = -15 + 6 * math.sin(t * 2.5), 1.05
        else:
            u = ease_in_out((t - 7.5) / 0.85)
            bx, by = bezier2((908, 285), (915, 620), (btn_cx + 165, btn_cy - 10), u)
            b_ang, b_scale = -35 + 15 * u, 1.05 - 0.15 * smoothstep(8.2, 8.6, t)
        flap_speed = 15.0 if t < 3.4 or t > 7.4 else 5.5
        draw_butterfly_fast(surf, wings, bx, by, b_scale, b_ang, t * flap_speed, style["bf_accent"], alpha=bf_alpha)

    # 8. Fast 10x Live-Scrolling & Live-Typing Code Footer + gurus.technology
    pygame.draw.rect(surf, (5, 5, 8), (0, ART_H, W, H - ART_H))
    brand_s = f_brand.render(BRAND_HANDLE, True, (226, 226, 234))
    surf.blit(brand_s, (56, 1194))

    code_top = 1258
    line_h = 28
    visible_rows = 22
    # Fast 10x live typing: ~190 chars/sec across 62 lines!
    total_chars = sum(len(text) + 1 for _, text, _ in code_lines)
    chars_per_sec = max(165.0, (total_chars * 0.96) / 14.8)
    budget = min(total_chars, int(t * chars_per_sec))

    active_line = 0
    active_chars = 0
    rem = budget
    for li, (_, text, _) in enumerate(code_lines):
        llen = len(text) + 1
        if rem <= llen:
            active_line = li
            active_chars = min(len(text), rem)
            break
        rem -= llen
        active_line = li
        active_chars = len(text)

    scroll_lines = max(0.0, active_line - visible_rows * 0.72)
    surf.set_clip(pygame.Rect(0, code_top, W, H - code_top))
    for li in range(max(0, int(scroll_lines) - 1), min(len(code_lines), active_line + 1)):
        lnum, text, hexcol = code_lines[li]
        y = int(code_top + (li - scroll_lines) * line_h)
        if y < code_top - line_h or y > H - 10:
            continue
        ns = f_code.render(lnum, True, (85, 88, 98))
        surf.blit(ns, (22, y))
        shown = text if li < active_line else text[:active_chars]
        if shown:
            col = tuple(int(hexcol[i:i+2], 16) for i in (1, 3, 5))
            ts = f_code.render(shown, True, col)
            surf.blit(ts, (82, y))
            cx_end = 82 + ts.get_width()
        else:
            cx_end = 82
        if li == active_line:
            blink = int(120 + 135 * abs(math.sin(t * 12.0)))
            pygame.draw.rect(surf, (*style["card_border"], blink), (cx_end + 3, y + 2, 11, 22))
    surf.set_clip(None)

    return surf


def ensure_bouquet_assets(style_ids: list[int]) -> None:
    needed_types = {s["bouquet_type"] for s in STYLES if s["id"] in style_ids}
    if needed_types & {"ember_roses", "cyber_neon_roses"} and not Path(SRC_EMBER_PNG).is_file():
        print("Rendering ember_roses.png via ember_roses.py...", flush=True)
        import ember_roses
        img = ember_roses.Painter(W, H).draw()
        pygame.image.save(img, SRC_EMBER_PNG)
    if "watercolor_dahlias" in needed_types and not Path(SRC_WATERCOLOR_PNG).is_file():
        print("Rendering watercolor_blooms.png via watercolor_blooms.py...", flush=True)
        import watercolor_blooms
        img = watercolor_blooms.Painter(W, H).draw()
        pygame.image.save(img, SRC_WATERCOLOR_PNG)

def make_preview_grid():
    pygame.init()
    sample_ts = [8.9, 9.7, 10.7, 13.8]
    raw_lilies = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", SRC_LILIES_MP4,
        "-vf", f"scale=1080:1920:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,crop=1080:{ART_H}:0:0",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
    ])
    lilies_frames = np.frombuffer(raw_lilies, dtype=np.uint8).reshape(-1, ART_H, W, 3)

    raw_heart = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", SRC_HEART_MP4,
        "-vf", f"scale=1080:1920:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,crop=1080:{ART_H}:0:0",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"
    ])
    heart_frames = np.frombuffer(raw_heart, dtype=np.uint8).reshape(-1, ART_H, W, 3)

    tw, th = 270, 480
    sheet = pygame.Surface((tw * 4, th * 5))
    f_lbl = pygame.font.Font(FONT_MONO_BOLD, 14)

    for r_i, style in enumerate(STYLES):
        assets = load_style_assets(style)
        vframes = lilies_frames if style["bouquet_type"] == "lilies_violet" else (heart_frames if style["bouquet_type"] == "crystal_heart" else None)
        for c_i, st in enumerate(sample_ts):
            s = render_style_frame(int(st * FPS), style, vframes, assets)
            sc = pygame.transform.smoothscale(s, (tw, th))
            sheet.blit(sc, (c_i * tw, r_i * th))
            lbl = f_lbl.render(f"#{style['id']} {style['title']} ({st}s)", True, (255, 255, 255), (0, 0, 0))
            sheet.blit(lbl, (c_i * tw + 6, r_i * th + 6))

    out_p = os.path.join(SCRATCH, "hd_3d_assembly_preview.png")
    pygame.image.save(sheet, out_p)
    print("Saved preview:", out_p)

def render_one_style(style, n_lilies, n_heart):
    t0 = time.time()
    pygame.init()
    assets = load_style_assets(style)
    vframes = None
    if style["bouquet_type"] == "lilies_violet":
        vframes = np.memmap(RAW_LILIES_1080, dtype=np.uint8, mode="r", shape=(n_lilies, ART_H, W, 3))
    elif style["bouquet_type"] == "crystal_heart":
        vframes = np.memmap(RAW_HEART_1080, dtype=np.uint8, mode="r", shape=(n_heart, ART_H, W, 3))

    out_path = os.path.join(OUT_DIR, style["filename"])
    enc = subprocess.Popen(
        [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
            "-an",
            "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-threads", "4",
            "-pix_fmt", "yuv420p",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
            "-movflags", "+faststart",
            out_path,
        ],
        stdin=subprocess.PIPE,
    )
    for fi in range(TOTAL_FRAMES):
        s = render_style_frame(fi, style, vframes, assets)
        arr = np.transpose(pygame.surfarray.array3d(s), (1, 0, 2))
        enc.stdin.write(arr.tobytes())
    enc.stdin.close()
    rc = enc.wait()
    assert rc == 0, f"ffmpeg failed for {style['filename']}: {rc}"
    return style["filename"], time.time() - t0, os.path.getsize(out_path)

def render_selected(style_ids: list[int]) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    ensure_bouquet_assets(style_ids)
    selected = [s for s in STYLES if s["id"] in style_ids]
    needed_types = {s["bouquet_type"] for s in selected}
    t0 = time.time()

    n_lilies = n_heart = 0
    if "lilies_violet" in needed_types:
        print("Decoding & upscaling lilies bouquet source to 1080p...", flush=True)
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error", "-i", SRC_LILIES_MP4,
            "-vf", f"scale=1080:1920:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,crop=1080:{ART_H}:0:0",
            "-f", "rawvideo", "-pix_fmt", "rgb24", RAW_LILIES_1080,
        ])
        n_lilies = os.path.getsize(RAW_LILIES_1080) // (W * ART_H * 3)
    if "crystal_heart" in needed_types:
        print("Decoding & upscaling crystal heart rose source to 1080p...", flush=True)
        subprocess.check_call([
            "ffmpeg", "-y", "-v", "error", "-i", SRC_HEART_MP4,
            "-vf", f"scale=1080:1920:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,crop=1080:{ART_H}:0:0",
            "-f", "rawvideo", "-pix_fmt", "rgb24", RAW_HEART_1080,
        ])
        n_heart = os.path.getsize(RAW_HEART_1080) // (W * ART_H * 3)

    try:
        workers = min(2, len(selected))
        with ProcessPoolExecutor(max_workers=workers) as ex:
            futs = [ex.submit(render_one_style, st, n_lilies, n_heart) for st in selected]
            for fut in as_completed(futs):
                fname, dt, sz = fut.result()
                print(f"Done: {fname} ({dt:.1f}s, {sz / 1e6:.1f} MB)", flush=True)
    finally:
        for p in (RAW_LILIES_1080, RAW_HEART_1080):
            if os.path.exists(p):
                os.remove(p)
    print(f"Finished {len(selected)} video(s) in {time.time() - t0:.1f}s!", flush=True)


def main() -> None:
    global BRAND_HANDLE, OUT_DIR
    parser = argparse.ArgumentParser(description="Generate 1080x1920 animated love-proposal flower garden videos.")
    parser.add_argument("--style", type=int, nargs="+", choices=[1, 2, 3, 4, 5], help="Style ID(s) 1-5 to render.")
    parser.add_argument("--all", action="store_true", help="Render all 5 proposal styles.")
    parser.add_argument("--preview", action="store_true", help="Generate a 5x4 contact-sheet preview PNG instead of MP4s.")
    parser.add_argument("--brand", default=BRAND_HANDLE, help="Watermark handle shown above the scrolling code panel.")
    parser.add_argument("--out-dir", default=OUT_DIR, help="Output directory for generated MP4 videos.")
    args = parser.parse_args()

    BRAND_HANDLE = args.brand
    OUT_DIR = args.out_dir

    if args.preview:
        ensure_bouquet_assets([1, 2, 3, 4, 5])
        make_preview_grid()
    elif args.style:
        render_selected(args.style)
    else:
        render_selected([1, 2, 3, 4, 5])


if __name__ == "__main__":
    main()
