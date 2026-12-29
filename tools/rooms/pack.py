"""Pack the village's still interiors after rendering the original room designs.

Run from the project root with Python 3 and Pillow 13.0.0 with WebP support.
Use the renderer's 896-pixel PNGs in room-output and a fresh destination.

    python tools/rooms/pack.py tools/rooms/assets.json room-packed --crop-front --dense --eaves room-eaves

Use --eaves DIR to include cheek.png, east.png and west.png from the
orthographic attic renderer. The existing 64px cell at (960,320) holds
one RGB surface and two independent luminance strips in its alpha channel.

The game uses high.webp and low.webp under public/village/rooms. Inspect
atlas.json against src/village/roomPlates.ts before changing the layout.
The shader expects a cropped near layer and dense warp. The additional
sizes and straight-alpha modes are for offline comparisons only.

Optional backSize=64 rows are single-layer variants placed after regular pairs.
Set frontSize=64 to reclaim three quadrants of a regular 128px front slot.
For --dense, first scale the signed projection by frontScale (1 for backs), then
warp each component q to 3*q/(1+2*abs(q)) before converting to [0,1] tile UV.
"""

import argparse
import json
import math
from collections import deque
from pathlib import Path

from PIL import Image, ImageMath


K, NEAR = 0.74, 0.45
WIDTH, HEIGHT, PAD = 1024, 512, 4
# Surface origin (inward depth for the cheek, x for the rear walls), top,
# width and height in sash coordinates. The PNGs have a common upright Y.
EAVES = {"cheek": (.260, .417, .720, .720), "east": (-.640, .720, 1.120, .780),
         "west": (-.790, .720, 1.120, .780)}
ALPHA = [i / 255 for i in range(256)]
LINEAR = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in ALPHA]


def srgb(v):
    v = min(1.0, max(0.0, v))
    return round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))


def layout(rows, no_front):
    """One 8×4 grid of 128px cells. Return High pixel coordinates for all tiers."""
    if isinstance(rows, list) and any(row.get("backSize") == 64 for row in rows):
        return with_variants(rows, no_front)
    if not isinstance(rows, list) or not 1 <= len(rows) <= 12:
        raise ValueError("Expected a list of 1–12 rooms")
    rooms = {}
    heroes, backs, fronts = [], [], []
    small_fronts = set()
    for i, row in enumerate(rows):
        key = str(row["id"])
        size = row.get("backSize", 256 if i < 3 else 128)
        if not key or key in rooms or size not in (128, 256):
            raise ValueError(f"Room {i} needs a unique ID and a 128 or 256 backSize")
        rooms[key] = {"back": None, "front": None}
        (heroes if size == 256 else backs).append(key)
        if not no_front and row.get("front"):
            fronts.append(key)
            if row.get("frontSize") == 64:
                small_fronts.add(key)
            elif row.get("frontSize", 128) != 128:
                raise ValueError(f"{key} requires a 64 or 128 frontSize")

    if len(heroes) > 3:
        raise ValueError("At most three 256px backs fit the hero shelf")
    for i, key in enumerate(heroes):
        rooms[key]["back"] = (i * 256, 0, 256)
    free = [(x * 128, y * 128, 128) for y in range(4) for x in range(8)
            if y >= 2 or x >= 2 * len(heroes)]
    for key in backs:
        rooms[key]["back"] = free.pop(0)
    # Use the bottom row first, then the right half of the row above.
    free.sort(key=lambda p: 0 if p[1] == 384 else 1 if p[1] == 256 and p[0] >= 512 else 2)
    if len(fronts) > len(free):
        # Only needed for three heroes and twelve complete pairs.
        x, y, _ = free.pop()
        free.extend([(x, y, 64), (x + 64, y, 64)])
    for key in fronts:
        x, y, side = free.pop(0)
        rooms[key]["front"] = (x, y, 64 if key in small_fronts else side)
    return rooms


def with_variants(rows, no_front):
    regular = [row for row in rows if row.get("backSize") != 64]
    extra = [row for row in rows if row.get("backSize") == 64]
    rooms = layout(regular, no_front)
    occupied = set()
    for pair in rooms.values():
        for rect in pair.values():
            if rect is not None:
                x, y, side = rect
                occupied.update((u, v) for v in range(y, y + side, 64)
                                for u in range(x, x + side, 64))
    # Complete a 128px cell before touching the next. Existing pairs never move.
    free = [(x + u, y + v) for y in range(0, HEIGHT, 128) for x in range(0, WIDTH, 128)
            for v in (0, 64) for u in (0, 64) if (x + u, y + v) not in occupied]
    # Keep old variant coordinates stable. Reclaimed quadrants are consumed last.
    reduced = [rooms[str(row["id"])]["front"] for row in regular if row.get("frontSize") == 64]
    reclaimed = {(r[0] // 128, r[1] // 128) for r in reduced if r is not None}
    if reclaimed:
        free.sort(key=lambda p: (p[0] // 128, p[1] // 128) in reclaimed)
    if len(extra) > min(15, len(free)):
        raise ValueError(f"At most {min(15, len(free))} extra 64px variants fit this layout")
    for row, (x, y) in zip(extra, free):
        key = str(row["id"])
        if not key or key in rooms or (row.get("front") and not no_front):
            raise ValueError("64px variants need a unique ID and no front")
        rooms[key] = {"back": (x, y, 64), "front": None}
    return {str(row["id"]): rooms[str(row["id"])] for row in rows}


def uv(rect):
    if rect is None:
        return None
    x, y, side = rect
    n = side - 2 * PAD
    return [(x + PAD) / WIDTH, (y + PAD) / HEIGHT, n / WIDTH, n / HEIGHT]


def bleed(buf, n):
    """Straight comparison only. Copy adjacent opaque RGB into transparent pixels."""
    seen = buf[3::4]
    queue = deque(i for i, a in enumerate(seen) if a)
    while queue:
        i = queue.popleft()
        for j in (i - n, i + n, i - 1 if i % n else -1, i + 1 if (i + 1) % n else -1):
            if 0 <= j < len(seen) and not seen[j]:
                seen[j] = 1
                buf[4*j:4*j+3] = buf[4*i:4*i+3]
                queue.append(j)


def dense_edges(width, n, crop):
    # Invert the shader on pixel boundaries. Undo the optional crop last, so the
    # warp sees the entire signed interval of the cropped near plane.
    q = (2 * i / n - 1 for i in range(n + 1))
    return [0.5 * width * (1 + x / ((3 - 2 * abs(x)) * crop)) for x in q]


def dense_resize(plane, edges, kernel):
    """Separable, variable-width float filtering with a single n × sourceHeight scratch."""
    n, h = len(edges) - 1, plane.height
    columns = Image.new("F", (n, h))
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        columns.paste(plane.resize((1, h), kernel, box=(a, 0, b, h)), (i, 0))
    tile = Image.new("F", (n, n))
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        tile.paste(columns.resize((n, 1), kernel, box=(0, a, n, b)), (0, i))
    return tile


def reduce_plate(src, n, front, crop, straight, dense=False):
    """Keep one source channel in float linear light. Resample each tier from source."""
    b = 0.5 * src.width * (1 - 1 / crop)
    box = (b, b, src.width - b, src.height - b)
    # The positive Hamming kernel avoids negative alpha lobes on high contrast props.
    kernel = Image.Resampling.HAMMING if front else Image.Resampling.LANCZOS
    if dense:
        edges = dense_edges(src.width, n, crop)

    def down(plane):
        if dense:
            return memoryview(dense_resize(plane, edges, kernel).tobytes()).cast("f")
        return memoryview(plane.resize((n, n), kernel, box=box).tobytes()).cast("f")

    buf = bytearray(4 * n * n)
    if front:
        alpha = src.getchannel("A").point(ALPHA, "F")
        coverage = down(alpha)
        buf[3::4] = bytes(round(min(1.0, max(0.0, a)) * 255) for a in coverage)
    else:
        buf[3::4] = b"\xff" * (n*n)
    for i, name in enumerate("RGB"):
        plane = src.getchannel(name).point(LINEAR, "F")
        if front:
            plane = ImageMath.lambda_eval(lambda m: m["value"] * m["alpha"], value=plane, alpha=alpha)
        values = down(plane)
        del plane
        if not front:
            buf[i::4] = bytes(map(srgb, values))
        elif straight:
            buf[i::4] = bytes(srgb(v / a) if aa else 0 for v, a, aa in zip(values, coverage, buf[3::4]))
        else:
            buf[i::4] = bytes(srgb(min(v, ALPHA[a])) for v, a in zip(values, buf[3::4]))
    if front and straight:
        bleed(buf, n)
    return Image.frombytes("RGBA", (n, n), bytes(buf))


def extrude(atlas, tile, x, y, pad):
    """Extend all four sides including corners, without resampling interior texels."""
    n, h = tile.size
    atlas.paste(tile, (x + pad, y + pad))
    for src, dst in ((0, 0), (n - 1, pad + n)):
        edge = tile.crop((src, 0, src + 1, h))
        atlas.paste(edge.resize((pad, h), Image.Resampling.NEAREST), (x + dst, y + pad))
    for src, dst in ((0, 0), (h - 1, pad + h)):
        sy = y + pad + src
        edge = atlas.crop((x, sy, x + n + pad*2, sy + 1))
        atlas.paste(edge.resize((n + pad*2, pad), Image.Resampling.NEAREST), (x, y + dst))


def eaves(atlas, root, scale, pad):
    """Pack the three visible wall crops. Only RGB undergoes sRGB conversion."""
    side = int(64 * scale)
    cell = Image.new("RGB", (side, side))
    walls = Image.new("L", cell.size)
    for name, (left, top, w, h) in EAVES.items():
        cheek = name == "cheek"
        u, v, span = (.134, .417, .846) if cheek else (-.790, .789, 1.580)
        size = (side - 2*pad, (side if cheek else side//2) - 2*pad)
        with Image.open(root / (name + ".png"), formats=["PNG"]) as src:
            if src.width != src.height or not 128 <= src.width <= 1024 or src.is_animated:
                raise ValueError(f"{name} requires a single square PNG, 128–1024px")
            if src.mode != "RGB" and (src.mode != "RGBA" or src.getchannel("A").getextrema() != (255, 255)):
                raise ValueError(f"{name} requires opaque RGB pixels")
            box = tuple(src.width * min(1., t/span) for t in (left-u, v-top, left+w-u, v-top+h))
            channels = []
            for c in "RGB":
                plane = src.getchannel(c).point(LINEAR, "F").resize(size, Image.Resampling.LANCZOS, box=box)
                channels.append(memoryview(plane.tobytes()).cast("f"))
        if cheek:
            rgb = [Image.frombytes("L", size, bytes(map(srgb, p))) for p in channels]
            extrude(cell, Image.merge("RGB", rgb), 0, 0, pad)
        else:
            # Keep at least half alpha to retain cheek color precision in browser decoders.
            y = (.2126*r + .7152*g + .0722*b for r, g, b in zip(*channels))
            data = bytes(128 + round(127 * min(1., max(0., a))) for a in y)
            extrude(walls, Image.frombytes("L", size, data), 0, side//2 if name == "west" else 0, pad)
    cell.putalpha(walls)
    atlas.paste(cell, (int(960*scale), int(320*scale)))


def measure(tile, front, straight, dense=False):
    """Decode final texels. Include a rear-weighted gain reference and energy distribution."""
    n = tile.width
    rear = [abs((i + 0.5) / n - 0.5) <= 0.5 / (1 + K) for i in range(n)]
    if dense and not front:
        # Keep the gain reference in source area even though central texels are denser.
        edges = dense_edges(n, n, 1.0)
        spans = [b - a for a, b in zip(edges, edges[1:])]
        rear = [abs((a + b) / n - 1) <= 1 / (1 + K) for a, b in zip(edges, edges[1:])]
    total = [0.0] * 3
    weighted = [0.0] * 3
    weight = coverage = 0.0
    energy = []
    hidden = 0
    for i, (r, g, b, a) in enumerate(tile.get_flattened_data()):
        opacity = ALPHA[a]
        coverage += opacity
        if not a:
            hidden = max(hidden, r, g, b)
            energy.append(0.0)
            continue
        factor = opacity if straight else 1.0
        rgb = (LINEAR[r] * factor, LINEAR[g] * factor, LINEAR[b] * factor)
        w = 4 if rear[i % n] and rear[i // n] else 1
        if dense and not front:
            w *= spans[i % n] * spans[i // n]
        weight += w
        for c in range(3):
            total[c] += rgb[c]
            weighted[c] += w * rgb[c]
        energy.append(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2])
    energy.sort()
    count = len(energy)
    stats = dict(meanRGB=[round(v / coverage, 6) if coverage else 0 for v in total],
                 meanY=round(sum(energy) / count, 6),
                 p50Y=round(energy[count // 2], 6), p95Y=round(energy[count * 95 // 100], 6))
    if front:
        stats.update(coverage=round(coverage / count, 6), hiddenMaxByte=hidden)
    else:
        stats.update(rearWeightedRGB=[round(v / weight, 6) for v in weighted])
    return stats


def bake(args, rows, rooms, tier, scale, crop):
    w, h, pad = (int(v * scale) for v in (WIDTH, HEIGHT, PAD))
    atlas = Image.new("RGBA", (w, h))
    interiors = {}
    for row in rows:
        key = str(row["id"])
        interiors[key] = {}
        for layer, rect in rooms[key].items():
            if rect is None:
                continue
            x, y, side = (int(v * scale) for v in rect)
            n = side - pad * 2
            front = layer == "front"
            path = args.mapping.parent / row[layer]
            with Image.open(path, formats=["PNG"]) as src:
                if src.width != src.height or not n <= src.width <= 4096 or src.is_animated:
                    raise ValueError(f"{key} {layer} requires a single square PNG, {n}–4096px")
                if src.mode not in ("RGB", "RGBA") or (front and src.mode != "RGBA"):
                    raise ValueError(f"{key} {layer} has unexpected mode {src.mode}")
                if not front and src.mode == "RGBA" and src.getchannel("A").getextrema() != (255, 255):
                    raise ValueError(f"{key} back must be opaque")
                tile = reduce_plate(src, n, front, crop if front else 1.0, args.straight, args.dense)
            extrude(atlas, tile, x, y, pad)
            interiors[key][layer] = (x + pad, y + pad, x + side - pad, y + side - pad)

    if args.eaves:
        eaves(atlas, args.eaves, scale, pad)
    png = args.png or tier == "reference"
    path = args.out / (tier + (".png" if png else ".webp"))
    with path.open("xb") as f:
        if png:
            atlas.save(f, "PNG")
        else:
            atlas.save(f, "WEBP", quality=args.quality, method=5, alpha_quality=100, exact=True)
    with Image.open(path) as image:
        decoded = image.convert("RGBA")
    if decoded.size != atlas.size or decoded.getchannel("A").tobytes() != atlas.getchannel("A").tobytes():
        raise ValueError(f"{tier} size or alpha changed on round trip")
    del atlas
    stats = {}
    for key, layers in interiors.items():
        stats[key] = {k: measure(decoded.crop(box), k == "front", args.straight, args.dense)
                      for k, box in layers.items()}
    levels = w.bit_length()
    mip_bytes = sum(4 * max(1, w >> i) * max(1, h >> i) for i in range(levels))
    print(f"{path.name} {w}x{h}, {path.stat().st_size} bytes, {levels} mips, RGBA8 {mip_bytes} bytes")
    report = dict(file=path.name, size=list(decoded.size), encodedBytes=path.stat().st_size,
                  mipLevels=levels, rgba8MipBytes=mip_bytes, pad=pad,
                  safeEdgeLod=int(math.log2(2*pad)), rooms=stats)
    if args.eaves:
        report["eaves"] = {}
        for name in EAVES:
            y = 356 if name == "west" else 324
            h0 = 56 if name == "cheek" else 24
            tile = decoded.crop(tuple(int(q*scale) for q in (964, y, 1020, y+h0)))
            values = [(.2126*LINEAR[r]+.7152*LINEAR[g]+.0722*LINEAR[b]) if name == "cheek"
                      else (a-128)/127 for r, g, b, a in tile.get_flattened_data()]
            report["eaves"][name] = dict(size=list(tile.size), meanY=round(sum(values)/len(values), 6),
                                         rangeY=[round(min(values), 6), round(max(values), 6)])
    if args.sizes:
        report["roundTripAlphaExact"] = True
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mapping", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--eaves", type=Path, help="Directory of orthographic attic surfaces")
    parser.add_argument("--crop-front", action="store_true")
    parser.add_argument("--dense", action="store_true",
                        help="Warp signed cropped coordinates to 3*q/(1+2*abs(q)) on both layers")
    parser.add_argument("--straight", action="store_true")
    parser.add_argument("--no-front", action="store_true")
    parser.add_argument("--reference", action="store_true")
    parser.add_argument("--sizes", action="store_true",
                        help="Also bake middle 1536x768, compact 768x384 and very 2048x1024")
    parser.add_argument("--png", action="store_true")
    parser.add_argument("--quality", type=int, choices=range(95, 99), default=97)
    args = parser.parse_args()
    if args.mapping.stat().st_size > 65536:
        parser.error("Room mapping exceeds 64 KiB")
    rows = json.loads(args.mapping.read_text(encoding="utf-8-sig"))
    rooms = layout(rows, args.no_front)
    if args.eaves:
        for pair in rooms.values():
            for rect in pair.values():
                if rect and rect[0]+rect[2] > 960 and rect[1] < 384 and rect[1]+rect[2] > 320:
                    parser.error("Attic cell (960,320) overlaps an existing room")
    crop = 1 + K * NEAR if args.crop_front else 1.0
    args.out.mkdir(parents=True, exist_ok=True)
    tiers = {"high": 1, "low": 0.5}
    if args.sizes:
        tiers.update(middle=1.5, compact=0.75, very=2)
    if args.reference:
        tiers["reference"] = 2
    stats = {tier: bake(args, rows, rooms, tier, scale, crop) for tier, scale in tiers.items()}
    manifest = dict(flipY=False, colorSpace="srgb", linearPremultiplied=not args.straight,
                    k=K, nearZ=NEAR, frontScale=crop, files={t: s["file"] for t, s in stats.items()},
                    rooms={key: {layer: uv(rect) for layer, rect in pair.items()} for key, pair in rooms.items()})
    if args.dense:
        manifest.update(dense=True, centerScale=3, warpOrder="crop-then-warp")
    if args.eaves:
        manifest["eaves"] = dict(surface=EAVES, rgb=[964, 324, 56, 56], eastA=[964, 324, 56, 24],
                                 westA=[964, 356, 56, 24], coordinates="high pixels", alphaY="(255*a-128)/127")
    for name, data in (("stats.json", stats), ("atlas.json", manifest)):
        with (args.out / name).open("x", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
            f.write("\n")


if __name__ == "__main__":
    main()
