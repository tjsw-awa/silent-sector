#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""缄默地带 | Silent Sector — 美术文件检查 + 生成 assets/art/manifest.json
用法：python3 tools/check-art.py [--all]
只用 Python 标准库，不需要安装任何东西。
"""
import json
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ART_DIR = ROOT / "assets" / "art"
GAME_ICON_DIR = ROOT / "game" / "icons"
CATALOG_PATH = Path(__file__).resolve().parent / "art-catalog.json"
MANIFEST_PATH = ART_DIR / "manifest.json"


def inspect_png(path):
    """Read PNG header + (when simple) alpha samples. Returns dict or raises ValueError."""
    try:
        data = path.read_bytes()
    except OSError as e:
        raise ValueError(str(e))
    if len(data) < 33 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("不是 PNG 文件")
    pos = 8
    ihdr = None
    plte = None
    trns = None
    idat = bytearray()
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            if len(chunk) < 13:
                raise ValueError("文件头损坏")
            ihdr = struct.unpack(">IIBBBBB", chunk[:13])
        elif ctype == b"PLTE":
            plte = chunk
        elif ctype == b"tRNS":
            trns = chunk
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    if ihdr is None:
        raise ValueError("缺少文件头")
    w, h, bit_depth, color_type, _comp, _filt, interlace = ihdr
    if w <= 0 or h <= 0:
        raise ValueError("宽高无效")
    info = {
        "width": w, "height": h, "bit_depth": bit_depth, "color_type": color_type,
        "interlaced": interlace != 0, "has_alpha": False, "alpha_checked": False,
        "transparent_ratio": 0.0, "corners": None, "alpha_note": ""
    }

    if interlace != 0:
        info["has_alpha"] = color_type in (4, 6) or (color_type == 3 and trns is not None)
        info["alpha_note"] = "这张 PNG 是隔行扫描格式，透明底没法自动检查"
        return info

    channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color_type)
    if channels is None:
        info["alpha_note"] = "不认识的 PNG 颜色类型"
        return info
    has_alpha_channel = color_type in (4, 6) or (color_type == 3 and trns is not None)
    info["has_alpha"] = has_alpha_channel
    if color_type in (0, 2) and trns is not None:
        info["has_alpha"] = True
        info["alpha_note"] = "这种透明格式（颜色键）暂不自动检查"
        return info
    if not has_alpha_channel:
        info["alpha_checked"] = True
        info["corners"] = [255, 255, 255, 255]
        return info

    if bit_depth not in (1, 2, 4, 8, 16):
        info["alpha_note"] = "不支持的位深，没法自动检查透明底"
        return info
    if color_type in (4, 6) and bit_depth not in (8, 16):
        info["alpha_note"] = "不支持的位深，没法自动检查透明底"
        return info
    if not idat:
        info["alpha_note"] = "没有像素数据，没法自动检查透明底"
        return info
    try:
        raw = zlib.decompress(bytes(idat))
    except zlib.error:
        info["alpha_note"] = "图片数据解压失败，可能文件损坏"
        return info
    bpp = max(1, (channels * bit_depth + 7) // 8)
    stride = (w * channels * bit_depth + 7) // 8
    if len(raw) < (stride + 1) * h:
        info["alpha_note"] = "像素数据不完整，可能文件损坏"
        return info

    rows = []
    prev = bytearray(stride)
    p = 0
    for _ in range(h):
        ft = raw[p]
        p += 1
        cur = bytearray(raw[p:p + stride])
        p += stride
        if ft == 1:
            for i in range(bpp, stride):
                cur[i] = (cur[i] + cur[i - bpp]) & 255
        elif ft == 2:
            for i in range(stride):
                cur[i] = (cur[i] + prev[i]) & 255
        elif ft == 3:
            for i in range(stride):
                a = cur[i - bpp] if i >= bpp else 0
                cur[i] = (cur[i] + ((a + prev[i]) >> 1)) & 255
        elif ft == 4:
            for i in range(stride):
                a = cur[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa = abs(b - c)
                pb = abs(a - c)
                pc = abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[i] = (cur[i] + pr) & 255
        elif ft != 0:
            info["alpha_note"] = "PNG 过滤格式异常，没法自动检查透明底"
            return info
        rows.append(cur)
        prev = cur

    sample_size = bit_depth // 8 if bit_depth >= 8 else 1

    def alpha_at(row, x):
        if color_type == 3:
            if bit_depth == 8:
                idx = row[x]
            else:
                bit_pos = x * bit_depth
                byte = row[bit_pos >> 3]
                shift = 8 - bit_depth - (bit_pos & 7)
                idx = (byte >> shift) & ((1 << bit_depth) - 1)
            if trns is None:
                return 255
            return trns[idx] if idx < len(trns) else 255
        if color_type == 4:
            off = x * bpp + sample_size
        else:
            off = x * bpp + 3 * sample_size
        return 255 if any(row[off:off + sample_size]) else 0

    corners = [
        alpha_at(rows[0], 0), alpha_at(rows[0], w - 1),
        alpha_at(rows[h - 1], 0), alpha_at(rows[h - 1], w - 1)
    ]
    total_pixels = w * h
    step = 1
    while (total_pixels // (step * step)) > 250000:
        step += 1
    samples = 0
    transparent = 0
    for y in range(0, h, step):
        row = rows[y]
        for x in range(0, w, step):
            samples += 1
            if alpha_at(row, x) == 0:
                transparent += 1
    info["alpha_checked"] = True
    info["corners"] = corners
    info["transparent_ratio"] = transparent / samples if samples else 0.0
    return info


def frame_desc(item):
    if item["frames"] > 1:
        return f"横排 {item['frames']} 帧（每帧 {item['fw']}×{item['fh']}）"
    return f"1 帧（{item['w']}×{item['h']}）"


def main():
    show_all = "--all" in sys.argv
    if not ART_DIR.exists():
        ART_DIR.mkdir(parents=True, exist_ok=True)
    ART_DIR.mkdir(parents=True, exist_ok=True)
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    items = catalog["items"]

    art_files = {p.name for p in ART_DIR.iterdir() if p.is_file()}
    art_pngs = sorted(p.name for p in ART_DIR.iterdir() if p.is_file() and p.suffix.lower() == ".png")
    lower_map = {name.lower(): name for name in art_files}
    game_icons = {p.name for p in GAME_ICON_DIR.iterdir() if p.is_file()} if GAME_ICON_DIR.exists() else set()

    results = []
    matched = set()
    manifest_files = {}
    bad_count = 0
    for item in items:
        group = item["group"]
        in_art = group != "existing"
        file = item["file"]
        expected_path = (ART_DIR if in_art else GAME_ICON_DIR) / file
        r = {"item": item, "status": "missing", "actual": None, "issue": "", "actual_path": expected_path}
        target_names = art_files if in_art else game_icons
        if file in target_names:
            matched.add(file)
            info = None
            try:
                info = inspect_png(expected_path)
            except Exception as e:
                r["status"] = "bad"
                r["issue"] = f"打不开：{e}；请确认是完好的 PNG 文件"
            if info is not None:
                r["actual"] = info
                w, h = info["width"], info["height"]
                if w != item["w"] or h != item["h"]:
                    r["status"] = "bad"
                    r["issue"] = (
                        f"尺寸不对：现在是 {w}×{h}，应该是 {item['w']}×{item['h']}"
                        f"（{frame_desc(item)}）"
                    )
                else:
                    warn = ""
                    if item.get("transparent") and info.get("alpha_checked"):
                        corners = info.get("corners") or []
                        if not info.get("has_alpha") or info.get("transparent_ratio", 0) <= 0:
                            warn = "看不到透明底：整张图是不透明的，请删掉背景再导出透明底 PNG"
                        elif corners and all(a > 0 for a in corners):
                            warn = "四角是不透明的，检查一下背景是不是没抠干净"
                    elif item.get("transparent") and not info.get("alpha_checked"):
                        warn = info.get("alpha_note") or "透明底没能自动检查，请自己确认一下"
                    if warn:
                        r["status"] = "warn"
                        r["issue"] = warn
                    else:
                        r["status"] = "ok"
        elif in_art and file.lower() in lower_map:
            actual_name = lower_map[file.lower()]
            matched.add(actual_name)
            r["status"] = "bad"
            r["issue"] = f"文件名不对：找到的是 {actual_name}，请改成完全一样的 {file}（大小写也要一致）"
        results.append(r)
        if r["status"] in ("bad", "warn"):
            if group != "existing":
                bad_count += 1 if r["status"] == "bad" else 0
        if in_art and r["status"] in ("ok", "warn"):
            manifest_files[item["id"]] = file

    def line_for(r):
        item = r["item"]
        head = f"{item['label']}  {item['file']}"
        st = r["status"]
        if st == "ok":
            info = r["actual"]
            extra = "" if not item.get("wired", True) else ""
            if item["frames"] > 1:
                spec = f"{info['width']}×{info['height']}，{item['frames']} 帧横排，每帧 {item['fw']}×{item['fh']}"
            else:
                spec = f"{info['width']}×{info['height']}，1 张"
            trans = "，透明底正常" if item.get("transparent") else ""
            return f"  ✅ {head} —— {spec}{trans}{extra}"
        if st == "warn":
            return f"  ⚠️ {head} —— 尺寸没问题，但{r['issue']}（游戏仍会先用这张图）"
        if st == "bad":
            return f"  ❌ {head} —— {r['issue']}"
        return f"  ⬜ {head} —— 还没画（游戏会先用程序绘制的样子）"

    out = []
    out.append("=== 缄默地带 | Silent Sector 美术检查 ===")
    out.append(f"检查文件夹：{ART_DIR.relative_to(ROOT)}（每个素材一张 PNG，文件名照清单）")
    out.append("标记：✅ 合格 / ⚠️ 能识别但建议修正 / ❌ 用不了 / ⬜ 还没画（不影响游戏运行）")
    out.append("")

    group_order = ["P0", "P1", "P2", "existing"]
    by_group = {g: [r for r in results if r["item"]["group"] == g] for g in group_order}

    # P0: always list every item.
    p0 = by_group["P0"]
    p0_ok = sum(1 for r in p0 if r["status"] == "ok")
    p0_warn = sum(1 for r in p0 if r["status"] == "warn")
    p0_bad = sum(1 for r in p0 if r["status"] == "bad")
    out.append(f"【P0 必须画】已画好 {p0_ok + p0_warn}/{len(p0)}（其中 {p0_ok} 张完全合格，{p0_warn} 张有小提醒，{p0_bad} 张要改）")
    for r in p0:
        out.append(line_for(r))
    out.append("")

    # P1: show what exists / has issues; summarize missing.
    p1 = by_group["P1"]
    p1_present = [r for r in p1 if r["status"] != "missing"]
    p1_wired = sum(1 for r in p1 if r["item"].get("wired"))
    p1_missing = len(p1) - len(p1_present)
    out.append(f"【P1 加分项】已放 {len(p1_present)}/{len(p1)} 张（其中 {p1_wired} 张物品图标已接入画面，其余先保管，后续再接）")
    if p1_present:
        for r in p1_present:
            out.append(line_for(r))
    if p1_missing and show_all:
        for r in p1:
            if r["status"] == "missing":
                out.append(line_for(r))
    elif p1_missing:
        out.append(f"  （还有 {p1_missing} 张没画；不影响游玩，想全部列出可加 --all）")
    out.append("")

    # P2: only show present files.
    p2 = by_group["P2"]
    p2_present = [r for r in p2 if r["status"] != "missing"]
    out.append(f"【P2 想画再画】已放 {len(p2_present)}/{len(p2)} 张（本版本暂未接入画面，放进去只会先检查规格）")
    for r in p2_present:
        out.append(line_for(r))
    if not p2_present:
        out.append("  （还没放，正常；P2 是锦上添花）")
    out.append("")

    existing = by_group["existing"]
    out.append("【已有，不用画】")
    for r in existing:
        if r["status"] == "missing":
            out.append(f"  ❌ {r['item']['label']}  {r['item']['file']} —— 找不到游戏自带图标，请检查 game/icons/")
        else:
            out.append(line_for(r).replace("  ✅", "  ✅").rstrip())
    out.append("")

    extras = [n for n in art_pngs if n not in matched]
    if extras:
        out.append("【多出来的图】下面这些文件名不在清单里，游戏不会用到（检查一下是不是名字写错了）：")
        for n in extras:
            out.append(f"  ❓ {n}")
        out.append("")

    # Update manifest with valid files only.
    manifest = {
        "version": 1,
        "note": "由 tools/check-art.py 自动生成，请不要手改。把 PNG 放进 assets/art/ 后运行 python3 tools/check-art.py 即可。",
        "files": dict(sorted(manifest_files.items())),
    }
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    out.append("=== 结果 ===")
    if bad_count:
        out.append(f"有 {bad_count} 张图用不了（标 ❌），请按上面的提示改好，再运行一次本脚本。")
    else:
        out.append("没有用不了的图，放心。未画的素材会自动用程序绘制，不会让游戏出错。")
    if manifest_files:
        out.append(f"已自动更新清单：assets/art/manifest.json（收录 {len(manifest_files)} 张可用素材）。刷新游戏页面就能看到新图。")
    else:
        out.append("已自动更新清单：assets/art/manifest.json（目前没有可用外部素材，游戏继续用程序绘制）。")

    print("\n".join(out))
    return 1 if bad_count else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n已取消")
        sys.exit(130)
