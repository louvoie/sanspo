"""Génère les icônes PNG de l'app (aucune bibliothèque à installer : Python seul).

Usage : python tools/make_icons.py
"""

import math
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "icons")

BG = (15, 118, 110)  # vert sarcelle
FG = (255, 255, 255)
# Tracé « pouls » (coordonnées de 0 à 1)
PULSE = [(0.16, 0.54), (0.36, 0.54), (0.44, 0.33), (0.55, 0.74), (0.63, 0.47), (0.69, 0.54), (0.84, 0.54)]


def png(w, h, pixels):
    raw = b"".join(b"\x00" + bytes(pixels[y * w * 4:(y + 1) * w * 4]) for y in range(h))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def rounded_rect_sd(px, py, size, radius):
    # distance signée au carré arrondi (négative à l'intérieur)
    c = size / 2
    qx = abs(px - c) - (c - radius)
    qy = abs(py - c) - (c - radius)
    outside = math.hypot(max(qx, 0), max(qy, 0))
    inside = min(max(qx, qy), 0)
    return outside + inside - radius


def render(size, maskable):
    scale = 0.78 if maskable else 1.0
    pts = [((0.5 + (x - 0.5) * scale) * size, (0.5 + (y - 0.5) * scale) * size) for x, y in PULSE]
    half = 0.075 * size * scale / 2 * 1.15
    radius = size * 0.22
    px = bytearray(size * size * 4)
    for y in range(size):
        cy = y + 0.5
        for x in range(size):
            cx = x + 0.5
            if maskable:
                bg_a = 1.0
            else:
                bg_a = max(0.0, min(1.0, 0.5 - rounded_rect_sd(cx, cy, size, radius)))
            d = min(seg_dist(cx, cy, *pts[i], *pts[i + 1]) for i in range(len(pts) - 1))
            fg_a = max(0.0, min(1.0, half + 0.5 - d))
            r = BG[0] * (1 - fg_a) + FG[0] * fg_a
            g = BG[1] * (1 - fg_a) + FG[1] * fg_a
            b = BG[2] * (1 - fg_a) + FG[2] * fg_a
            i = (y * size + x) * 4
            px[i:i + 4] = bytes((round(r), round(g), round(b), round(255 * bg_a)))
    return png(size, size, px)


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, size, maskable in [("icon-192.png", 192, False), ("icon-512.png", 512, False), ("icon-maskable-512.png", 512, True)]:
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(render(size, maskable))
        print("écrit", name)


if __name__ == "__main__":
    main()
