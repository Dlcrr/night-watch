"""Generate all original 2D textures used by the Cocos prototype.

Everything here is procedurally generated with Pillow + NumPy so the project
ships with no third-party art beyond the CC0 Quaternius models and OFL fonts.
"""
from __future__ import annotations

import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "resources", "textures")
FONTS = os.path.join(ROOT, "assets", "resources", "fonts")
F_BOLD = os.path.join(FONTS, "Rajdhani-Bold.ttf")
F_SEMI = os.path.join(FONTS, "Rajdhani-SemiBold.ttf")
F_MED = os.path.join(FONTS, "Rajdhani-Medium.ttf")
F_CN = os.path.join(FONTS, "ZCOOLQingKeHuangYou-Regular.ttf")

os.makedirs(OUT, exist_ok=True)
rng = random.Random(20261226)


def save_rgba(arr, name):
    arr = np.clip(arr, 0.0, 1.0)
    img = Image.fromarray((arr * 255.0 + 0.5).astype(np.uint8), "RGBA")
    img.save(os.path.join(OUT, name), optimize=True)
    print("wrote", name, img.size)


def fbm(width, height, cells=(6, 12, 24, 48), seed=1, stretch_x=1.0):
    """Cheap value noise in [0,1] built from random low-res images."""
    r = np.random.default_rng(seed)
    acc = np.zeros((height, width), dtype=np.float32)
    total = 0.0
    for i, c in enumerate(cells):
        gw = max(2, int(c * stretch_x))
        gh = max(2, int(c * (height / width)))
        base = r.random((gh, gw)).astype(np.float32) * 255
        layer = np.asarray(
            Image.fromarray(base.astype(np.uint8), "L").resize((width, height), Image.BICUBIC),
            dtype=np.float32,
        ) / 255.0
        amp = 0.55 ** i
        acc += layer * amp
        total += amp
    return acc / total


# ---------------------------------------------------------------------------
# 1. Generic radial glow / soft dot / blob shadow
# ---------------------------------------------------------------------------
def make_radials():
    s = 256
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    nx = (x + 0.5) / s * 2 - 1
    ny = (y + 0.5) / s * 2 - 1
    r = np.sqrt(nx * nx + ny * ny)
    a = np.clip(1.0 - r, 0, 1) ** 2.3
    arr = np.ones((s, s, 4), dtype=np.float32)
    arr[..., 3] = a
    save_rgba(arr, "glow.png")

    s = 64
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    r = np.sqrt(((x + 0.5) / s * 2 - 1) ** 2 + ((y + 0.5) / s * 2 - 1) ** 2)
    arr = np.ones((s, s, 4), dtype=np.float32)
    arr[..., 3] = np.clip(1.0 - r, 0, 1) ** 2.4
    save_rgba(arr, "dot.png")

    s = 256
    y, x = np.mgrid[0:s, 0:s].astype(np.float32)
    r = np.sqrt(((x + 0.5) / s * 2 - 1) ** 2 + ((y + 0.5) / s * 2 - 1) ** 2)
    arr = np.zeros((s, s, 4), dtype=np.float32)
    arr[..., 0:3] = 0.02
    arr[..., 3] = np.clip(1.0 - r, 0, 1) ** 1.45 * 0.62
    save_rgba(arr, "shadow.png")


# ---------------------------------------------------------------------------
# 2. Screen vignette + film grain
# ---------------------------------------------------------------------------
def make_vignette():
    w, h = 540, 960
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (x + 0.5) / w * 2 - 1
    ny = (y + 0.5) / h * 2 - 1
    r = np.sqrt(nx * nx * 0.82 + ny * ny * 0.66)
    edge = np.clip((r - 0.42) / 0.72, 0, 1) ** 1.6
    top = np.clip(1.0 - (y / h) / 0.16, 0, 1) ** 1.8 * 0.55
    bottom = np.clip(((y / h) - 0.80) / 0.20, 0, 1) ** 1.7 * 0.66
    alpha = np.clip(edge * 0.62 + top + bottom, 0, 0.86)
    arr = np.zeros((h, w, 4), dtype=np.float32)
    arr[..., 0] = 0.012
    arr[..., 1] = 0.035
    arr[..., 2] = 0.050
    arr[..., 3] = alpha
    save_rgba(arr, "vignette.png")

    # Subtle tiled grain (RGB noise, alpha low) for menu / overlays
    g = np.random.default_rng(7).normal(0.5, 0.22, (128, 128)).astype(np.float32)
    g = np.clip(g, 0, 1)
    arr = np.zeros((128, 128, 4), dtype=np.float32)
    arr[..., 0:3] = g[..., None]
    arr[..., 3] = 0.09
    save_rgba(arr, "grain.png")


# ---------------------------------------------------------------------------
# 3. Battlefield ground texture  (1024 x 2048, top = far / -Z)
# ---------------------------------------------------------------------------
def make_ground():
    W, H = 1024, 2048
    XMIN, XMAX, ZMIN, ZMAX = -9.0, 9.0, -33.5, 14.5
    pxm = W / (XMAX - XMIN)          # pixels per meter in X
    pzm = H / (ZMAX - ZMIN)          # pixels per meter in Z

    def x2p(x):
        return (x - XMIN) * pxm

    def z2p(z):
        return (z - ZMIN) * pzm

    xs = XMIN + (np.arange(W, dtype=np.float32) + 0.5) / W * (XMAX - XMIN)
    zs = ZMIN + (np.arange(H, dtype=np.float32) + 0.5) / H * (ZMAX - ZMIN)
    X, Z = np.meshgrid(xs, zs)

    n_big = fbm(W, H, (5, 10, 20), seed=11)
    n_mid = fbm(W, H, (18, 36, 72), seed=12)
    n_fine = np.random.default_rng(13).normal(0.0, 1.0, (H, W)).astype(np.float32)

    # dirt shoulders
    base = np.zeros((H, W, 3), dtype=np.float32)
    dirt = np.array([0.032, 0.058, 0.070], dtype=np.float32)
    mud = np.array([0.050, 0.070, 0.066], dtype=np.float32)
    t = np.clip(n_big * 0.9 + (n_mid - 0.5) * 0.35, 0, 1)[..., None]
    base[:] = dirt * (1 - t) + mud * t
    base += (n_fine[..., None] * 0.012 + (n_mid[..., None] - 0.5) * 0.025)

    # asphalt road (slightly lighter, bluish)
    road_mask = np.clip((6.34 - np.abs(X)) / 0.22, 0, 1)  # soft edge
    asphalt = np.zeros_like(base)
    a1 = np.array([0.058, 0.088, 0.102], dtype=np.float32)
    a2 = np.array([0.080, 0.115, 0.128], dtype=np.float32)
    at = np.clip(n_big * 1.2 - 0.05, 0, 1)[..., None]
    asphalt[:] = a1 * (1 - at) + a2 * at
    asphalt += (n_fine[..., None] * 0.012) + (n_mid[..., None] - 0.5) * 0.03
    # worn lighter tyre tracks
    tracks = np.exp(-((np.abs(X) - 3.8) ** 2) / 0.06) + np.exp(-((np.abs(X) - 0.4) ** 2) / 0.05)
    asphalt += tracks[..., None] * 0.016 * (0.6 + n_mid[..., None])
    base = base * (1 - road_mask[..., None]) + asphalt * road_mask[..., None]

    # slight blue-green ambient pools
    pool = np.exp(-((X - 2.2) ** 2 + (Z + 9) ** 2) / 55.0) + np.exp(-((X + 3.0) ** 2 + (Z + 24) ** 2) / 45.0)
    base += pool[..., None] * np.array([0.006, 0.022, 0.022], dtype=np.float32)

    img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8), "RGB")
    over = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(over)

    # --- painted road details ---
    # shoulder concrete seams
    for sx in (-6.36, 6.36):
        d.line([(x2p(sx), 0), (x2p(sx), H)], fill=(70, 98, 104, 90), width=3)

    # worn orange edge lines
    for sx in (-6.0, 6.0):
        z = ZMIN
        while z < ZMAX:
            seg = rng.uniform(2.0, 4.2)
            gap = rng.choice([0.0, 0.0, 0.15, 0.35, 0.8])
            if rng.random() > 0.13:
                d.line([(x2p(sx), z2p(z)), (x2p(sx), z2p(z + seg))],
                       fill=(196, 104, 44, rng.randint(110, 175)), width=8)
            z += seg + gap
        # inner thin line
        d.line([(x2p(sx - np.sign(sx) * 0.16), 0), (x2p(sx - np.sign(sx) * 0.16), H)],
               fill=(196, 104, 44, 55), width=2)

    # dashed lane dividers at x = +-2.0
    for lx in (-2.0, 2.0):
        z = ZMIN - 1.0
        while z < ZMAX:
            if rng.random() > 0.07:
                d.line([(x2p(lx), z2p(z)), (x2p(lx), z2p(z + 2.2))],
                       fill=(128, 158, 160, rng.randint(85, 140)), width=6)
            z += 4.2

    # faded direction arrows (pointing toward the defense line, +Z)
    def arrow(cx, cz, alpha, scale=1.0):
        pts = [
            (cx, cz + 2.3 * scale), (cx + 1.05 * scale, cz + 0.55 * scale),
            (cx + 0.38 * scale, cz + 0.55 * scale), (cx + 0.38 * scale, cz - 1.8 * scale),
            (cx - 0.38 * scale, cz - 1.8 * scale), (cx - 0.38 * scale, cz + 0.55 * scale),
            (cx - 1.05 * scale, cz + 0.55 * scale),
        ]
        d.polygon([(x2p(px), z2p(pz)) for px, pz in pts], fill=(190, 118, 56, alpha))

    for lx in (-4.0, 0.0, 4.0):
        arrow(lx, -24.0, 54)
        arrow(lx, -8.0, 68)
        arrow(lx, 1.2, 42)

    # --- big ground stencil "07" + small caption ---
    def stencil_text(text, font_path, size, center_x, center_z, fill, spacing=0):
        fnt = ImageFont.truetype(font_path, size)
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        if spacing:
            widths = [ld.textlength(ch, font=fnt) for ch in text]
            total = sum(widths) + spacing * (len(text) - 1)
            cx = x2p(center_x) - total / 2
            for ch, wch in zip(text, widths):
                ld.text((cx, z2p(center_z)), ch, font=fnt, fill=fill, anchor="lm")
                cx += wch + spacing
        else:
            ld.text((x2p(center_x), z2p(center_z)), text, font=fnt, fill=fill, anchor="mm")
        return layer

    layer = stencil_text("07", F_BOLD, 420, 0.0, -12.8, (150, 176, 178, 30))
    over = Image.alpha_composite(over, layer)
    d = ImageDraw.Draw(over)
    layer = stencil_text("SECTOR 07  //  HOLD THE LINE", F_SEMI, 62, 0.0, -6.9, (190, 128, 70, 46), spacing=5)
    over = Image.alpha_composite(over, layer)
    d = ImageDraw.Draw(over)

    # --- hazard band in front of defense line (z 5.15 .. 6.05) ---
    band = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(band)
    z0, z1 = 5.05, 6.05
    step = 0.82
    k = -8.0
    i = 0
    while k < 8.0:
        col = (212, 94, 40, 185) if i % 2 == 0 else (6, 10, 13, 200)
        pts = [(k, z0), (k + step * 0.5, z0), (k + step * 0.5 + (z1 - z0), z1), (k + (z1 - z0), z1)]
        bd.polygon([(x2p(px), z2p(pz)) for px, pz in pts], fill=col)
        k += step * 0.5
        i += 1
    # clip band to road area and rough rectangular extent
    band_np = np.asarray(band, dtype=np.float32).copy()
    yy, xx = np.mgrid[0:H, 0:W]
    in_band = (yy >= z2p(z0)) & (yy <= z2p(z1)) & (xx >= x2p(-6.0)) & (xx <= x2p(6.0))
    # erode with noise
    erode = (n_mid > 0.28) & (n_big > 0.2)
    band_np[..., 3] *= (in_band & erode).astype(np.float32)
    # darken band and add top/bottom border
    band = Image.fromarray(np.clip(band_np, 0, 255).astype(np.uint8), "RGBA")
    over = Image.alpha_composite(over, band)
    d = ImageDraw.Draw(over)
    d.line([(x2p(-6.0), z2p(z0)), (x2p(6.0), z2p(z0))], fill=(238, 150, 78, 150), width=5)
    d.line([(x2p(-6.0), z2p(z1)), (x2p(6.0), z2p(z1))], fill=(238, 150, 78, 130), width=5)

    # thinner hazard strip near far spawn
    for k in np.arange(-6.2, 6.2, 0.9):
        col = (170, 86, 42, 70) if int((k + 6.2) / 0.9) % 2 == 0 else (5, 9, 12, 90)
        pts = [(k, -29.4), (k + 0.45, -29.4), (k + 0.45 + 0.55, -28.85), (k + 0.55, -28.85)]
        d.polygon([(x2p(px), z2p(pz)) for px, pz in pts], fill=col)

    # --- cracks ---
    def crack(x, z, length, alpha, width):
        pts = [(x, z)]
        ang = rng.uniform(0, math.tau)
        for _ in range(int(length / 0.35)):
            ang += rng.uniform(-0.8, 0.8)
            x += math.cos(ang) * 0.35
            z += math.sin(ang) * 0.35
            pts.append((x, z))
            if rng.random() < 0.08:
                bx, bz = x, z
                bang = ang + rng.uniform(0.7, 1.4) * rng.choice([-1, 1])
                bp = [(bx, bz)]
                for _ in range(rng.randint(2, 5)):
                    bx += math.cos(bang) * 0.28
                    bz += math.sin(bang) * 0.28
                    bp.append((bx, bz))
                d.line([(x2p(px), z2p(pz)) for px, pz in bp], fill=(2, 6, 9, alpha), width=max(1, width - 1))
        d.line([(x2p(px), z2p(pz)) for px, pz in pts], fill=(2, 6, 9, alpha), width=width)

    for _ in range(26):
        side = rng.choice([-1, 1])
        crack(side * rng.uniform(4.8, 7.8), rng.uniform(-31, 12), rng.uniform(2, 6), rng.randint(110, 185), rng.randint(2, 4))
    for _ in range(10):
        crack(rng.uniform(-5.5, 5.5), rng.uniform(-26, 9), rng.uniform(1.5, 4.5), rng.randint(80, 140), 2)

    # --- puddles / oil sheen ---
    for cx, cz, rx, rz, col in [
        (-7.2, -18.0, 1.1, 1.8, (10, 26, 32, 150)),
        (7.0, -8.5, 1.3, 1.4, (10, 27, 33, 135)),
        (-6.9, 2.0, 0.9, 1.5, (8, 22, 28, 140)),
        (6.7, -25.0, 1.0, 1.6, (9, 24, 30, 130)),
        (-2.4, -15.5, 0.7, 1.0, (6, 16, 20, 85)),
    ]:
        box = [x2p(cx - rx), z2p(cz - rz), x2p(cx + rx), z2p(cz + rz)]
        d.ellipse(box, fill=col)
        d.arc(box, 205, 330, fill=(70, 120, 126, 70), width=3)

    # --- debris / papers / shell casings ---
    palette = [(214, 118, 58), (162, 182, 180), (42, 122, 126), (196, 160, 96), (92, 104, 102)]
    for _ in range(170):
        cx = rng.uniform(-8.2, 8.2)
        cz = rng.uniform(-32.0, 13.0)
        if abs(cx) < 6.1 and rng.random() < 0.55:
            cz = rng.choice([rng.uniform(-20, -10), rng.uniform(2, 7)])
        w = rng.uniform(0.04, 0.14)
        h = rng.uniform(0.04, 0.11)
        col = rng.choice(palette)
        a = rng.randint(45, 125)
        d.rectangle([x2p(cx - w), z2p(cz - h), x2p(cx + w), z2p(cz + h)], fill=(col[0], col[1], col[2], a))

    # scratches on road
    for _ in range(28):
        cx = rng.uniform(-5.5, 5.5)
        cz = rng.uniform(-30, 10)
        ang = rng.uniform(-0.4, 0.4) + rng.choice([0, math.pi])
        ln = rng.uniform(0.6, 2.2)
        d.line([(x2p(cx), z2p(cz)), (x2p(cx + math.cos(ang) * ln), z2p(cz + math.sin(ang) * ln))],
               fill=(170, 190, 195, rng.randint(14, 34)), width=rng.randint(1, 3))

    img = Image.alpha_composite(img.convert("RGBA"), over).convert("RGB")

    # subtle vertical brightness gradient (darker near camera bottom to help HUD)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    grad = np.ones((H, 1, 1), dtype=np.float32)
    yy = np.linspace(0, 1, H, dtype=np.float32)
    grad[:, 0, 0] = 1.0 - 0.26 * np.clip((yy - 0.76) / 0.24, 0, 1) ** 1.4
    # edge darkening in X
    edge_x = 1.0 - 0.25 * np.clip((np.abs(xs) - 6.8) / 2.2, 0, 1) ** 1.3
    arr *= grad * edge_x[None, :, None]
    # film grain
    arr += np.random.default_rng(99).normal(0, 0.009, (H, W, 1)).astype(np.float32)
    # lift exposure so the asphalt reads on phone screens (keeps the night mood)
    arr = np.clip(arr, 0, 1) * 2.05 + 0.035
    arr[..., 0] += 0.008
    arr[..., 1] += 0.020
    arr[..., 2] += 0.028
    out = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGB")
    # the ground quad is rotated -90 deg around X; flip vertically so far end (z=-33.5) is at texture top
    out = out.transpose(Image.FLIP_TOP_BOTTOM)
    out.save(os.path.join(OUT, "ground.png"), optimize=True)
    print("wrote ground.png", out.size)


# ---------------------------------------------------------------------------
# 4. Sky backdrop (dusk eclipse over a ruined city)
# ---------------------------------------------------------------------------
def make_backdrop():
    W, H = 1024, 640
    r = np.random.default_rng(77)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    uy = (yy + 0.5) / H

    stops_y = np.array([0.0, 0.22, 0.42, 0.56, 0.66, 0.73, 0.80, 0.90, 1.0], dtype=np.float32)
    stops_c = np.array([
        [0.008, 0.018, 0.035],
        [0.018, 0.050, 0.078],
        [0.045, 0.100, 0.122],
        [0.128, 0.110, 0.102],
        [0.330, 0.130, 0.075],
        [0.560, 0.205, 0.090],
        [0.180, 0.070, 0.050],
        [0.040, 0.038, 0.045],
        [0.018, 0.026, 0.032],
    ], dtype=np.float32)
    sky = np.stack([np.interp(uy, stops_y, stops_c[:, c]) for c in range(3)], axis=-1).astype(np.float32)

    # stars
    for _ in range(260):
        sx = r.integers(0, W)
        sy = int(r.random() ** 1.6 * H * 0.48)
        b = r.uniform(0.15, 0.7) * (1 - sy / (H * 0.55))
        b += np.exp(-((sx - W * 0.64) ** 2) / 160000.0)  # keep a little space around the sun
        sky[sy, sx] += np.array([0.6, 0.7, 0.85]) * b * 0.5

    # clouds: stretched fbm, dark with warm undersides near the sun
    clouds = fbm(W, H, (5, 11, 22), seed=5, stretch_x=0.3)
    cloud_mask = np.clip((clouds - 0.50) * 2.6, 0, 1) * np.clip((uy - 0.18) / 0.2, 0, 1) * np.clip((0.80 - uy) / 0.2, 0, 1)
    sky = sky * (1 - cloud_mask[..., None] * 0.55) + np.array([0.030, 0.034, 0.046]) * cloud_mask[..., None] * 0.85

    # sun position
    sun_x, sun_y, sun_r = W * 0.63, H * 0.52, 82.0
    dx = xx - sun_x
    dy = yy - sun_y
    dist = np.sqrt(dx * dx + dy * dy)
    # big atmospheric glow
    glow = np.clip(1 - dist / 420.0, 0, 1) ** 2.6
    sky += np.array([0.72, 0.25, 0.085]) * glow[..., None] * 0.80
    # wider horizon band glow
    horizon = np.exp(-((uy - 0.70) ** 2) / 0.006) * np.clip(1 - np.abs(xx - sun_x) / 760.0, 0.15, 1)
    sky += np.array([0.28, 0.085, 0.03]) * horizon[..., None] * 0.65

    img = Image.fromarray((np.clip(sky, 0, 1) * 255).astype(np.uint8), "RGB")
    d = ImageDraw.Draw(img, "RGBA")

    # sun disc (hazy orange)
    for rr, col in [(sun_r + 14, (255, 150, 70, 34)), (sun_r + 6, (255, 168, 86, 56)), (sun_r, (255, 196, 122, 255)),
                    (sun_r - 4, (255, 219, 156, 255)), (sun_r - 30, (255, 232, 190, 255))]:
        d.ellipse([sun_x - rr, sun_y - rr, sun_x + rr, sun_y + rr], fill=col)

    # cloud bars crossing the sun
    for cy, th, ox, col in [(sun_y - 24, 16, -130, (38, 26, 32, 150)), (sun_y + 2, 24, -80, (28, 22, 30, 175)),
                            (sun_y + 34, 18, -150, (34, 24, 30, 160)), (sun_y + 52, 12, -40, (40, 26, 28, 130))]:
        d.rounded_rectangle([sun_x + ox, cy, sun_x + ox + 360, cy + th], radius=th // 2, fill=col)

    # --- ruined skyline, far layer ---
    horizon_y = int(H * 0.755)

    def draw_building(base_y, x, w, h, body, broken=False, windows=0.0, antenna=False, seed=0):
        rr = random.Random(seed)
        top = base_y - h
        if broken:
            # jagged collapsed roof
            pts = [(x, base_y), (x, top + rr.randint(10, 38))]
            px = x
            while px < x + w:
                step = rr.randint(8, 18)
                px = min(x + w, px + step)
                pts.append((px, top + rr.randint(0, 42)))
            pts += [(x + w, base_y)]
            d.polygon(pts, fill=body)
        else:
            d.rectangle([x, top, x + w, base_y], fill=body)
            # roof lip / setback
            if rr.random() < 0.65:
                sw = rr.randint(4, max(5, w // 5))
                sh = rr.randint(3, 10)
                d.rectangle([x + sw, top - sh, x + w - sw, top], fill=body)
            if rr.random() < 0.35:
                tx = x + rr.randint(6, max(7, w - 14))
                tw = rr.randint(10, 18)
                d.rectangle([tx, top - 14, tx + tw, top], fill=body)  # rooftop box
                d.line([(tx + 3, top - 14), (tx + 3, top - 34)], fill=body, width=2)
        if antenna:
            ax = x + w * rr.uniform(0.25, 0.75)
            ah = rr.randint(22, 54)
            d.line([(ax, top), (ax, top - ah)], fill=body, width=2)
            d.line([(ax - 7, top - ah + 12), (ax + 7, top - ah + 12)], fill=body, width=2)
            d.ellipse([ax - 3, top - ah - 2, ax + 3, top - ah + 4], fill=(255, 92, 48, 160))
        # windows
        if windows > 0:
            cols = max(1, int((w - 10) // 11))
            rows = max(1, int((h - 14) // 14))
            for row in range(rows):
                for col in range(cols):
                    if rr.random() < windows:
                        wx = x + 6 + col * 11 + rr.randint(-1, 1)
                        wy = top + 10 + row * 14
                        if wy + 5 < base_y - 3:
                            warm = rr.random() < 0.82
                            if warm:
                                colr = (rr.randint(210, 255), rr.randint(110, 168), rr.randint(48, 86), rr.randint(80, 185))
                            else:
                                colr = (rr.randint(50, 90), rr.randint(160, 210), rr.randint(170, 210), rr.randint(65, 150))
                            d.rectangle([wx, wy, wx + 4, wy + 5], fill=colr)

    # far silhouettes
    x = -10
    i = 0
    while x < W + 10:
        w = rng.randint(26, 62)
        h = rng.randint(55, 150) * (0.75 + 0.45 * math.sin(x / 170.0 + 0.8) ** 2)
        if 380 < x < 650:
            h *= 0.72
        body = (11 + i % 3 * 2, 24 + i % 2 * 3, 31 + i % 3 * 2, 255)
        draw_building(horizon_y, x, w, int(h), body, broken=(rng.random() < 0.25), windows=0.045, antenna=(rng.random() < 0.2), seed=100 + i)
        x += w + rng.randint(2, 12)
        i += 1

    # ground haze / distant glow before near layer
    haze = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    hd = ImageDraw.Draw(haze)
    for gy in range(horizon_y - 26, horizon_y + 60, 3):
        a = int(70 * (1 - abs(gy - (horizon_y + 8)) / 52.0))
        if a > 0:
            hd.line([(0, gy), (W, gy)], fill=(210, 94, 40, max(0, a)))
    img = Image.alpha_composite(img.convert("RGBA"), haze).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")

    # near skyline
    base2 = H + 4
    x = -24
    i = 0
    while x < W + 24:
        w = rng.randint(36, 86)
        h = rng.randint(72, 190)
        # taller framing towers at sides, lower center
        if x < 170 or x > 840:
            h = int(h * 1.48)
        elif 330 < x < 690:
            h = int(h * 0.68)
        if i in (2, 9):
            h = int(h * 1.45)
        body = (4 + i % 2 * 2, 9 + i % 2 * 2, 13 + i % 3 * 2, 255)
        draw_building(base2, x, w, h, body, broken=(rng.random() < 0.42), windows=0.085, antenna=(rng.random() < 0.35), seed=300 + i)
        x += w + rng.randint(4, 20)
        i += 1

    # landmark leaning broken spire on the left
    d.polygon([(92, H), (92, 170), (108, 132), (122, 166), (138, 206), (156, H)], fill=(4, 8, 12, 255))
    d.line([(108, 132), (104, 74)], fill=(4, 8, 12, 255), width=3)
    d.ellipse([101, 67, 107, 73], fill=(255, 86, 44, 190))
    d.rectangle([98, 250, 104, 256], fill=(255, 150, 74, 110))
    d.rectangle([98, 300, 104, 306], fill=(255, 150, 74, 80))

    # smoke columns
    smoke = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(smoke)
    for base_x, base_y, hgt, dirx, al in [(250, 470, 300, 70, 55), (760, 450, 360, -100, 45)]:
        for k in range(16):
            t = k / 15.0
            cx = base_x + dirx * t + math.sin(t * 7) * 16
            cy = base_y - hgt * t
            rw = 14 + t * 60
            rh = 10 + t * 32
            sd.ellipse([cx - rw, cy - rh, cx + rw, cy + rh], fill=(10, 14, 20, int(al * (1 - t * 0.55))))
    smoke = smoke.filter(ImageFilter.GaussianBlur(9))
    img = Image.alpha_composite(img.convert("RGBA"), smoke).convert("RGB")

    # subtle grain
    arr = np.asarray(img, dtype=np.float32) / 255.0
    arr += np.random.default_rng(6).normal(0, 0.012, (H, W, 1)).astype(np.float32)
    arr = np.clip(arr, 0, 1) * 1.5 + 0.02
    Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), "RGB").save(os.path.join(OUT, "backdrop.png"), optimize=True)
    print("wrote backdrop.png", (W, H))


# ---------------------------------------------------------------------------
# 5. Portal vortex (additive quad)
# ---------------------------------------------------------------------------
def make_portal():
    W, H = 512, 768
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    px = (xx + 0.5) / W * 2 - 1
    py = (yy + 0.5) / H * 2 - 1
    r = np.sqrt((px / 0.80) ** 2 + (py / 0.94) ** 2)
    ang = np.arctan2(py, px)

    core = np.clip(1.0 - r, 0, 1) ** 1.9
    spiral = 0.60 + 0.40 * np.sin(5.0 * ang + 10.5 * r + 1.4 * np.sin(3.0 * ang - 5.0 * r))
    arms = 0.5 + 0.5 * np.sin(3.0 * ang - 15.0 * r)
    ring = np.exp(-((r - 0.71) / 0.05) ** 2)
    outer = np.clip((1.0 - r) / 0.05, 0, 1)
    alpha = core * (0.45 + 0.55 * spiral * (0.65 + 0.35 * arms)) + ring * 0.55 * outer
    # vertical velocity streaks
    streak = (0.5 + 0.5 * np.sin(px * 42.0 + np.sin(py * 5.0) * 2.5)) ** 6 * core * 0.35
    alpha = np.clip(alpha + streak, 0, 1) * np.clip(1.08 - r * 0.12, 0, 1)

    t = np.clip(r, 0, 1)
    c0 = np.array([0.94, 1.0, 0.84], dtype=np.float32)
    c1 = np.array([0.42, 1.0, 0.52], dtype=np.float32)
    c2 = np.array([0.06, 0.60, 0.35], dtype=np.float32)
    col = np.zeros((H, W, 3), dtype=np.float32)
    m1 = t < 0.42
    k1 = np.clip(t / 0.42, 0, 1)
    k2 = np.clip((t - 0.42) / 0.58, 0, 1)
    for c in range(3):
        col[..., c] = np.where(m1, c0[c] * (1 - k1) + c1[c] * k1, c1[c] * (1 - k2) + c2[c] * k2)
    arr = np.zeros((H, W, 4), dtype=np.float32)
    arr[..., :3] = col
    arr[..., 3] = alpha
    save_rgba(arr, "portal.png")


# ---------------------------------------------------------------------------
# 6. UI button textures
# ---------------------------------------------------------------------------
def chamfer_polygon(w, h, cut):
    return [(cut, 0), (w, 0), (w, h - cut), (w - cut, h), (0, h), (0, cut)]


def make_button():
    S = 2
    W, H = 840, 168
    w, h = W * S, H * S
    cut = 30 * S
    poly = chamfer_polygon(w, h, cut)

    # gradient base
    gx = np.linspace(0, 1, w, dtype=np.float32)[None, :]
    gy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    c_a = np.array([1.0, 0.57, 0.25], dtype=np.float32)
    c_b = np.array([0.93, 0.30, 0.10], dtype=np.float32)
    rgb = c_a[None, None, :] * (1 - gx[..., None]) + c_b[None, None, :] * gx[..., None]
    rgb = rgb * (1.04 - gy[..., None] * 0.22)
    alpha = np.ones((h, w), dtype=np.float32) * 255
    base = np.dstack([np.clip(rgb, 0, 1) * 255, alpha]).astype(np.uint8)
    img = Image.fromarray(base, "RGBA")

    # hatch pattern on right part & near left
    hatch = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hatch)
    for k in range(-h, w + h, 34 * S):
        if k > w * 0.55:
            hd.line([(k, h), (k + h * 0.6, 0)], fill=(60, 12, 4, 36), width=11 * S)
    img = Image.alpha_composite(img, hatch)

    # gloss
    gloss = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.polygon([(0, 0), (w, 0), (w, int(h * 0.42)), (0, int(h * 0.56))], fill=(255, 235, 205, 30))
    img = Image.alpha_composite(img, gloss)

    # border + accents
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.polygon(poly, fill=255)
    arr = np.asarray(img, dtype=np.uint8).copy()
    arr[..., 3] = np.asarray(mask, dtype=np.uint8)
    img = Image.fromarray(arr, "RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    d.line(poly + [poly[0]], fill=(255, 208, 162, 235), width=4 * S)
    inner = [(cut + 5 * S, 5 * S), (w - 6 * S, 5 * S), (w - 6 * S, h - cut - 4 * S), (w - cut - 4 * S, h - 5 * S), (6 * S, h - 5 * S), (6 * S, cut + 5 * S)]
    d.line(inner + [inner[0]], fill=(255, 174, 104, 115), width=2 * S)
    # left bolt bar
    d.polygon([(20 * S, 30 * S), (30 * S, 30 * S), (30 * S, h - 30 * S), (20 * S, h - 30 * S)], fill=(255, 244, 226, 220))
    # right chevrons
    for off in (0, 22, 44):
        cx = w - (74 + off) * S
        cy = h / 2
        pts = [(cx - 10 * S, cy - 22 * S), (cx + 4 * S, cy), (cx - 10 * S, cy + 22 * S)]
        d.line(pts, fill=(50, 10, 2, 95), width=8 * S, joint="curve")
        d.line([(p[0] - 8 * S, p[1]) for p in pts], fill=(255, 204, 150, 80), width=4 * S, joint="curve")

    img = img.resize((W, H), Image.LANCZOS)
    img.save(os.path.join(OUT, "btn_primary.png"), optimize=True)
    print("wrote btn_primary.png", img.size)


def make_emblem():
    S = 3
    size = 128
    w = size * S
    img = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    cx = cy = w / 2
    R = w * 0.46

    def hexpts(radius):
        return [(cx + radius * math.cos(math.radians(60 * i - 90)), cy + radius * math.sin(math.radians(60 * i - 90))) for i in range(6)]

    outer = hexpts(R)
    d.polygon(outer, fill=(7, 20, 27, 236))
    d.line(outer + [outer[0]], fill=(255, 122, 47, 255), width=7 * S, joint="curve")
    inner = hexpts(R * 0.83)
    d.line(inner + [inner[0]], fill=(42, 76, 86, 235), width=2 * S, joint="curve")
    # corner ticks
    for i in range(6):
        a = math.radians(60 * i - 60)
        x0, y0 = cx + R * 0.88 * math.cos(a), cy + R * 0.88 * math.sin(a)
        x1, y1 = cx + R * 0.985 * math.cos(a), cy + R * 0.985 * math.sin(a)
        d.line([(x0, y0), (x1, y1)], fill=(255, 170, 96, 255), width=5 * S)
    f = ImageFont.truetype(F_BOLD, int(47 * S))
    d.text((cx, cy - 4 * S), "07", font=f, fill=(255, 226, 190, 255), anchor="mm")
    f2 = ImageFont.truetype(F_SEMI, int(11 * S))
    d.text((cx, cy + 27 * S), "OUTPOST", font=f2, fill=(255, 128, 62, 255), anchor="mm")
    # small top notch
    d.polygon([(cx - 7 * S, cy - 35 * S), (cx + 7 * S, cy - 35 * S), (cx, cy - 27 * S)], fill=(255, 133, 64, 255))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, "emblem.png"), optimize=True)
    print("wrote emblem.png", img.size)


# ---------------------------------------------------------------------------
# 7. Small 3D-facing decal helpers: defense line glow strip
# ---------------------------------------------------------------------------
def make_extra():
    # Horizontal soft beam (additive, stretched in 3D)
    W, H = 512, 64
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx + 0.5) / W * 2 - 1
    ny = (yy + 0.5) / H * 2 - 1
    a = np.exp(-(ny * 2.6) ** 2) * (0.55 + 0.45 * np.cos(nx * math.pi / 2) ** 2)
    arr = np.ones((H, W, 4), dtype=np.float32)
    arr[..., 3] = a
    save_rgba(arr, "beam.png")

    # vertical light shaft / portal spill (soft cone) used under crystals
    W, H = 256, 512
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = (xx + 0.5) / W * 2 - 1
    ny = (yy + 0.5) / H
    width = 0.18 + ny * 0.58
    a = np.exp(-(nx / width) ** 2 * 2.2) * np.clip(1 - ny, 0, 1) ** 1.2 * np.clip(ny * 7, 0, 1)
    arr = np.ones((H, W, 4), dtype=np.float32)
    arr[..., 3] = a * 0.85
    save_rgba(arr, "shaft.png")


if __name__ == "__main__":
    make_radials()
    make_vignette()
    make_ground()
    make_backdrop()
    make_portal()
    make_button()
    make_emblem()
    make_extra()
