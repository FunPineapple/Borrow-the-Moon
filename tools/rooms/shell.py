"""The occupied harbour houses seen through Borrow the Moon's windows.

Keep the old lime wall luminous behind each trade, with the change of house
felt mostly at its edges. Original metric carpentry, plaster and tile layouts
drawn here for this village, using only the project’s procedural primitives.
"""

from math import pi
from random import Random
from typing import NamedTuple

from shapes import box, mesh, rod


class _House(NamedTuple):
    seed: int
    lime: str
    oak: str
    lining: str
    soffit: str
    joists: tuple


# Each joist is (centre, breadth, drop).
_HOUSES = {
    "weigh":  _House(41, "#e2cba1", "#755034", "paint:#606142", "plaster:#c5aa81",
                     ((.53, .104, .112), (1.13, .092, .108))),
    "thread": _House(13, "#e0d5b9", "#927355", "paint:#647c7a", "paint:#bcaf92",
                     ((-.54, .067, .075), (.18, .072, .078), (.83, .065, .073))),
    "cord":   _House(62, "#d7b993", "#68452f", "endwood:#846044", "oak:#937354",
                     ((.38, .102, .116), (1.02, .114, .129))),
    "supper": _House(25, "#e3c7a4", "#805336", "tile:#77948a", "plaster:#ceb796",
                     ((.76, .121, .116),)),
    "reader": _House(74, "#d9c6a3", "#603e2c", "endwood:#785239", "plaster:#c8b18e",
                     ((.31, .083, .069), (.98, .083, .069))),
    "loft":   _House(86, "#d2b59a", "#6e4933", "oak:#836046", "oak:#997758",
                     ((-.71, .068, .083), (-.09, .139, .137), (.62, .074, .085))),
    "botany": _House(57, "#d3cfac", "#8a6d4e", "tile:#94a58d", "plaster:#c3c1a5",
                     ((.52, .059, .086), (.93, .063, .082), (1.35, .062, .084))),
}

# Rear, left and right runs, each measured from the near end of its local
# x axis. The negative local y axis always points into the room.
_RUNS = ((-.90, 1.50, 1, 0, 1.80, 0),
         (-1., 0., 0, 1, 1.40, pi / 2),
         (1., 1.40, 0, -1, 1.40, -pi / 2))


def _section(p, turn, length, outline, mat):
    """Run a moulding with a CCW section defined by inward reach and height."""
    n = len(outline)
    verts = [(u, -v, z) for u in (-length / 2, length / 2) for v, z in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, n + i, n + j, j))
    obj = mesh(verts, faces, mat)
    obj.location = p
    obj.rotation_euler.z = turn


def _post(sign, house, braced):
    # Stopped chamfer. Leave the full square at the rail and mortise.
    x = sign * .95
    rings = ((-1., .001), (-.358, .001), (-.324, .012), (.604, .012),
             (.641, .001), (.89, .001))
    verts, faces = [], [tuple(reversed(range(8)))]
    for k, (z, cut) in enumerate(rings):
        r, h = .0505, .0505 - cut
        for dx, dy in ((-h, -r), (h, -r), (r, -h), (r, h),
                       (h, r), (-h, r), (-r, h), (-r, -h)):
            verts.append((x + dx, 1.45 + dy, z))
        if k:
            for i in range(8):
                a, b = (k - 1) * 8 + i, (k - 1) * 8 + (i + 1) % 8
                faces.append((a, b, b + 8, a + 8))
    faces.append(tuple(range(len(verts) - 8, len(verts))))
    mesh(verts, faces, "endwood:" + house.oak)
    if braced:
        # A short ship's knee, sawn from the crook of a tree.
        _section((.902 * sign, 1.449, 0), -sign * pi / 2, .079,
                 ((0., .672), (.014, .672), (.021, .698), (.028, .740),
                  (.039, .774), (.054, .799), (.074, .820), (.098, .835),
                  (.130, .847), (.142, .859), (.142, .89), (0., .89)),
                 "endwood:" + house.oak)
    for z, shift in ((.748, -.011), (.835, .009)):
        a = x + shift * sign
        rod((a, 1.406, z), (a, 1.397, z), .008, "oak:#ae8055", n=9)


def _boards(rng, along_y, count, ceiling=None):
    """Broad sawn boards. Floor repairs break over one of two joists."""
    width, span = (2., 1.5) if along_y else (1.5, 2.)
    widths = [rng.uniform(.82, 1.18) for _ in range(count)]
    scale = width / sum(widths)
    rot = (0, 0, pi / 2 if along_y else 0)
    level = 1.011 if ceiling else -1.011
    box((0, .75, level * 1.02), (2.02, 1.52, .028), "darkwood", bevel=0)
    transverse = 0.
    for i, raw in enumerate(widths):
        size = scale * raw
        ctr = transverse + .5 * size
        transverse += size
        cuts = [0., span]
        if not ceiling and i % 3 == 1:
            cuts.insert(1, span * rng.choice((.34, .69)))
        for start, end in zip(cuts, cuts[1:]):
            mid = (start + end) / 2
            x, y = (ctr - 1., mid) if along_y else (mid - 1., ctr)
            mat = ceiling or rng.choice(("oak:#845839", "oak:#78523b", "oak:#916443"))
            box((x, y, level - rng.uniform(0., .0008)),
                (end - start - .0018, size - .0024, .022), mat, .002, rot)
            if start:
                for offset in (-.028, .028):
                    x, y = ((ctr - 1., start + offset) if along_y else
                            (start - 1. + offset, ctr))
                    rod((x, y, -1.005), (x, y, -.9996), .005, "iron", n=8, bevel=0)


def _lining(run, look, house, rng):
    x, y, dx, dy, length, turn = run

    def board(u, reach, z, w, depth, height, mat, bevel=.002):
        if look == "weigh":
            # The low panel cap leaves open wall behind the brass balance.
            z = -1 + (z + 1) * .70
            height *= .70
        p = (x + dx * u + dy * reach, y + dy * u - dx * reach, z)
        # Painted panels and matchboards run vertically. Their pigment
        # keeps the grain along local x, unlike the bare endwood stiles.
        if mat.startswith("paint:") and height > .10:
            box(p, (height, depth, w), mat, bevel, (0, -pi / 2, turn))
        else:
            box(p, (w, depth, height), mat, bevel, (0, 0, turn))

    mid = length / 2
    cap = "oak:" + house.oak
    lining = house.lining
    board(mid, .004, -.705, length, .01, .58,
          "stone:#a7a18a" if look in ("supper", "botany") else "darkwood", 0)
    if look in ("supper", "botany"):
        # Hand-set ceramic skirting over mortar. The kitchen has broken bonds,
        # the potting room has nearly square tiles and continuous joints.
        rows = 4 if look == "supper" else 3
        pitch = length / round(length / (.22 if rows == 4 else .151))
        h = .454 / rows
        darker = "tile:#68857d" if rows == 4 else "tile:#879a84"
        for row in range(rows):
            left = -.5 * pitch if rows == 4 and row % 2 else 0.
            while left < length - .001:
                a, b = max(left, 0.), min(left + pitch, length)
                board((a + b) / 2, rng.uniform(.011, .013), -.898 + (row + .5) * h,
                      b - a - .003, .011, h - .003, darker if rng.random() < .18 else lining,
                      .003)
                left += pitch
    elif look in ("weigh", "reader"):
        # A floating panel behind the stiles, with a shallow raised field.
        n = 4 if dx else 3
        pitch = length / n
        rail = lining if look == "weigh" else cap
        for i in range(n):
            u = (i + .5) * pitch
            board(u, .013, -.671, pitch - .018, .014, .417, lining)
            board(u, .019, -.671, pitch - .093, .014, .338, lining, .006)
        for i in range(1, n):
            board(i * pitch, .018, -.671, .055, .026, .415, lining)
        board(mid, .018, -.892, length, .028, .051, rail)
    elif look == "loft":
        for row in range(3):
            board(mid, .014, -.824 + .153 * row, length, .017, .151, lining)
    else:
        n = round(length / (.119 if look == "thread" else .166))
        pitch = length / n
        for i in range(n):
            board((i + .5) * pitch, rng.uniform(.013, .015), -.67,
                  pitch - .002, .016, .477, lining, .003)
    board(mid, .018, -.95, length, .039, .102, cap, .004)
    board(mid, .021, -.898, length, .028, .016, cap)
    board(mid, .016, -.441, length, .032, .043, cap)
    board(mid, .021, -.412, length, .042, .024, cap, .004)


def _overhead(look, house, rng):
    timber = "oak:" + house.oak
    longitudinal = look in ("loft", "thread")
    if look in ("cord", "loft", "thread"):
        _boards(rng, not longitudinal, 9 if longitudinal else 11, house.soffit)
    else:
        box((0, .75, 1.025), (2.02, 1.52, .05), house.soffit, bevel=0)
    for at, w, h in house.joists:
        p = (at, .70, 1. - h / 2) if longitudinal else (0, at, 1. - h / 2)
        rot = (0, 0, pi / 2 if longitudinal else 0)
        box(p, (1.405 if longitudinal else 1.96, w, h), timber, .007, rot)
    # A housed plate seats the joists on the side walls. Two of the
    # households have later, finer work let in beneath its lower edge.
    fine = look in ("weigh", "reader")
    for x, y, dx, dy, length, turn in _RUNS:
        p = (x + dx * length / 2, y + dy * length / 2, 0)
        if dx:
            box((0, 1.45, .94), (2., .102, .12), timber, .005)
        else:
            box((x + .033 * dy, .70, .957), (1.406, .068, .087),
                timber, .004, (0, 0, turn))
        if fine:
            _section(p, turn, length,
                     ((0., .841), (.022, .841), (.028, .845), (.028, .852),
                      (.032, .858), (.043, .865), (.052, .869), (.055, .876),
                      (.055, .883), (.063, .883), (.063, .892), (.054, .897),
                      (.054, .92), (0., .92)), timber)


def build(look):
    """Build the opaque architecture only. Reserve the entire middle layer."""
    house = _HOUSES[look]
    rng = Random(house.seed)
    plaster = "plaster:" + house.lime
    box((0, 1.525, 0), (2.10, .05, 2.04), plaster, bevel=0)
    for sign in (-1, 1):
        box((1.025 * sign, .75, 0), (.05, 1.50, 2.04), plaster, bevel=0)
        _post(sign, house, look in ("cord", "loft"))
    _boards(rng, look in ("thread", "weigh", "loft", "botany"), 10)
    for run in _RUNS:
        _lining(run, look, house, rng)
    _overhead(look, house, rng)
