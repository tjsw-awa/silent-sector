#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成验证管线用的假素材（透明底色块），输出到 assets/art-placeholders/，不会被游戏直接加载。
只用 Python 标准库。用法：python3 tools/make-placeholders.py
"""
import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = json.loads((Path(__file__).resolve().parent / "art-catalog.json").read_text(encoding="utf-8"))
OUT = ROOT / "assets" / "art-placeholders"


def write_png(path, w, h, pixels):
    """pixels: bytearray RGBA, length w*h*4."""
    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw.extend(pixels[y * stride:(y + 1) * stride])

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


class Canvas:
    def __init__(self, w, h):
        self.w = w
        self.h = h
        self.px = bytearray(w * h * 4)

    def set(self, x, y, rgba):
        if 0 <= x < self.w and 0 <= y < self.h:
            i = (y * self.w + x) * 4
            self.px[i:i + 4] = bytes(rgba)

    def rect(self, x0, y0, x1, y1, rgba):
        for y in range(max(0, int(y0)), min(self.h, int(y1))):
            for x in range(max(0, int(x0)), min(self.w, int(x1))):
                self.set(x, y, rgba)

    def frame(self, x, y, x1, y1, rgba, t=2):
        self.rect(x, y, x1, y + t, rgba)
        self.rect(x, y1 - t, x1, y1, rgba)
        self.rect(x, y, x + t, y1, rgba)
        self.rect(x1 - t, y, x1, y1, rgba)

    def circle(self, cx, cy, r, rgba):
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r:
                    self.set(x, y, rgba)

    def diamond(self, cx, cy, r, rgba):
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                if abs(x - cx) + abs(y - cy) <= r:
                    self.set(x, y, rgba)


def hex_rgba(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


CHAR_COLORS = {
    "char_player_walk": ("#18ff4c", "#ffffff"),
    "char_enemy_walk": ("#ff6a00", "#ffe14a"),
    "char_elite_walk": ("#ff2bd6", "#ffe14a"),
}
PROP_COLORS = {
    "prop_crate": "#00e5ff",
    "prop_cabinet": "#ff4fd8",
    "prop_locker": "#a6ff00",
    "prop_safe": "#ff8a00",
    "prop_corpse": "#ff2040",
}
TILE_COLORS = {
    "tile_floor": ("#165dff", "#2b78ff"),
    "tile_wall": ("#6a2cff", "#9a6cff"),
    "tile_cover": ("#e0a000", "#ffd23f"),
}
ITEM_COLORS = [
    "#ff3b7a", "#00d5ff", "#ffe14a", "#7dff4a", "#ff8a00", "#b066ff",
    "#00ffb3", "#ff5c5c", "#5c9dff", "#f7d154", "#d9ff5a", "#ff66e0",
    "#40e0d0", "#ffa07a", "#9cff7a", "#ffd700", "#c0c0ff",
]


def make_char(item):
    w, h = item["w"], item["h"]
    c = Canvas(w, h)
    color, accent = CHAR_COLORS[item["id"]]
    body = hex_rgba(color)
    acc = hex_rgba(accent)
    dark = hex_rgba("#1a1a1a")
    for i in range(item["frames"]):
        ox = i * item["fw"]
        stride = [0, 4, 0, -4][i % 4]
        c.rect(ox + 18, 18 + stride, ox + 46, 48 + stride, body)
        c.rect(ox + 18, 18 + stride, ox + 46, 23 + stride, acc)
        c.circle(ox + 34, 30, 8, dark)
        c.rect(ox + 44, 30, ox + 60, 36, dark)
        c.rect(ox + 20, 48 + stride, ox + 28, 58 + stride, dark)
        c.rect(ox + 36, 48 - stride, ox + 44, 58 - stride, dark)
        c.frame(ox + 18, 18 + stride, ox + 46, 48 + stride, dark, 1)
    return c


def make_prop(item):
    w, h = item["w"], item["h"]
    c = Canvas(w, h)
    base = hex_rgba(PROP_COLORS[item["id"]])
    dark = hex_rgba("#151515")
    empty = hex_rgba("#303030")
    for i in range(item["frames"]):
        ox = i * item["fw"]
        if i == 0:
            c.rect(ox + 10, 12, ox + 54, 54, base)
            c.frame(ox + 10, 12, ox + 54, 54, dark, 3)
            c.rect(ox + 24, 24, ox + 40, 42, dark)
            c.rect(ox + 28, 28, ox + 36, 38, hex_rgba("#ffffff"))
        else:
            c.rect(ox + 10, 12, ox + 54, 54, empty)
            c.frame(ox + 10, 12, ox + 54, 54, dark, 3)
            c.rect(ox + 18, 20, ox + 46, 46, hex_rgba("#e9e1c8"))
            c.frame(ox + 18, 20, ox + 46, 46, dark, 2)
    return c


def make_tile(item):
    c = Canvas(item["w"], item["h"])
    a, b = TILE_COLORS[item["id"]]
    ca, cb = hex_rgba(a), hex_rgba(b)
    c.rect(0, 0, 64, 64, ca)
    if item["id"] == "tile_floor":
        for y in range(0, 64, 16):
            for x in range(0, 64, 16):
                if (x // 16 + y // 16) % 2 == 0:
                    c.rect(x, y, x + 16, y + 16, cb)
        c.rect(0, 0, 64, 3, hex_rgba("#ffffff"))
        c.rect(0, 0, 3, 64, hex_rgba("#ffffff"))
    elif item["id"] == "tile_wall":
        c.rect(0, 0, 64, 64, ca)
        for y in range(0, 64, 16):
            c.rect(0, y, 64, y + 3, hex_rgba("#2a0f6a"))
            off = 0 if (y // 16) % 2 == 0 else 16
            for x in range(off, 64, 32):
                c.rect(x, y, x + 3, y + 16, hex_rgba("#2a0f6a"))
        c.frame(0, 0, 64, 64, hex_rgba("#d7c4ff"), 2)
    else:
        c.rect(0, 0, 64, 64, ca)
        for y in range(4, 64, 16):
            c.rect(2, y, 62, y + 8, cb)
        c.frame(0, 0, 64, 64, hex_rgba("#5a3a00"), 3)
    return c


def make_touch(item):
    w, h = item["w"], item["h"]
    c = Canvas(w, h)
    ink = hex_rgba("#111111")
    accent = hex_rgba("#e63946")
    cx, cy = w // 2, h // 2
    bid = item["id"]
    if bid == "touch_btn_reload":
        c.circle(cx, cy, 42, accent)
        c.circle(cx, cy, 32, ink)
        c.circle(cx, cy, 20, (255, 255, 255, 0))
        c.rect(cx - 4, cy - 44, cx + 4, cy - 20, ink)
    elif bid == "touch_btn_switch":
        c.rect(cx - 38, cy - 26, cx + 38, cy - 12, ink)
        c.rect(cx - 38, cy + 12, cx + 38, cy + 26, ink)
        c.circle(cx + 26, cy - 19, 10, accent)
        c.circle(cx - 26, cy + 19, 10, accent)
    elif bid == "touch_btn_med":
        c.rect(cx - 12, cy - 36, cx + 12, cy + 36, ink)
        c.rect(cx - 36, cy - 12, cx + 36, cy + 12, ink)
        c.rect(cx - 5, cy - 22, cx + 5, cy + 22, accent)
        c.rect(cx - 22, cy - 5, cx + 22, cy + 5, accent)
    elif bid == "touch_btn_bag":
        c.frame(cx - 32, cy - 24, cx + 32, cy + 36, ink, 8)
        c.frame(cx - 16, cy - 40, cx + 16, cy - 14, ink, 8)
        c.rect(cx - 20, cy - 4, cx + 20, cy + 12, accent)
    elif bid == "touch_btn_pause":
        c.rect(cx - 28, cy - 32, cx - 10, cy + 32, ink)
        c.rect(cx + 10, cy - 32, cx + 28, cy + 32, ink)
        c.rect(cx - 5, cy - 10, cx + 5, cy + 10, accent)
    return c


def make_item(item, idx):
    c = Canvas(64, 64)
    col = hex_rgba(ITEM_COLORS[idx % len(ITEM_COLORS)])
    dark = hex_rgba("#141414")
    light = hex_rgba("#ffffff")
    # distinct silhouette by category prefix
    typ = item["id"].split("_")[1]
    if typ == "w":
        c.rect(12, 24, 52, 38, col)
        c.frame(12, 24, 52, 38, dark, 2)
        c.rect(18, 38, 28, 52, dark)
        c.rect(40, 38, 46, 46, dark)
        c.rect(46, 28, 54, 32, light)
    elif typ == "a":
        for i, x in enumerate((18, 30, 42)):
            c.rect(x, 12, x + 8, 52, col)
            c.rect(x, 12, x + 8, 18, light)
            c.rect(x, 46, x + 8, 52, dark)
    elif typ in ("armor", "helmet"):
        if typ == "helmet":
            c.circle(32, 32, 20, col)
            c.rect(14, 32, 50, 46, col)
            c.rect(22, 26, 42, 34, dark)
        else:
            c.rect(16, 12, 48, 52, col)
            c.rect(16, 12, 24, 28, dark)
            c.rect(40, 12, 48, 28, dark)
            c.frame(16, 12, 48, 52, dark, 2)
            c.rect(28, 26, 36, 44, light)
    elif typ == "med":
        c.rect(14, 14, 50, 50, col)
        c.frame(14, 14, 50, 50, dark, 2)
        c.rect(28, 20, 36, 44, light)
        c.rect(20, 28, 44, 36, light)
    elif typ == "val":
        c.diamond(32, 32, 22, col)
        c.diamond(32, 32, 11, light)
        c.diamond(32, 32, 5, dark)
    else:
        c.circle(32, 32, 22, col)
        c.circle(32, 32, 16, dark)
        c.rect(26, 26, 38, 38, light)
    return c


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    count = 0
    item_idx = 0
    for item in CATALOG["items"]:
        g = item["group"]
        if g == "P0":
            pass
        elif g == "P1" and item.get("wired"):
            pass
        else:
            continue
        iid = item["id"]
        if iid.startswith("char_"):
            c = make_char(item)
        elif iid.startswith("prop_"):
            c = make_prop(item)
        elif iid.startswith("tile_"):
            c = make_tile(item)
        elif iid.startswith("touch_btn_"):
            c = make_touch(item)
        elif iid.startswith("item_"):
            c = make_item(item, item_idx)
            item_idx += 1
        else:
            continue
        write_png(OUT / item["file"], item["w"], item["h"], c.px)
        count += 1
    print(f"已生成 {count} 张验证占位图 → {OUT}")
    print("这些图只是测试管线用，不会被游戏直接读取；要试用请复制到 assets/art/ 后运行 tools/check-art.py。")


if __name__ == "__main__":
    main()
