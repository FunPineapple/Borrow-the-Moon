"""The cottage's tea table, a cut sponge and a blue willow service.

Original porcelain profiles, underglaze brushwork and baking model made here
for Borrow the Moon. All geometry uses the shared craft kit, with no source images.
"""

from math import cos, hypot, pi, sin, tau
from random import Random

from drapery import drape
from furniture import table
from gallery import picture
from shapes import ball, lathe, mesh, rod, wire


_CHINA = "glaze:#dfddcb"
_INK = "glaze:#224672"
_WASH = "glaze:#4e7991"


def _willow(p, profile, low, high):
    # Wrap each brushstroke around the gradual change of radius. Both
    # households use the same little bridge beneath a wind-blown willow.
    x, y, z = p
    layers = {m: ([], []) for m in (_INK, _WASH)}

    def xyz(u, v, lift):
        h = low + (high - low) * v / 100
        for i in range(1, len(profile)):
            r, a = profile[i - 1]
            s, b = profile[i]
            if a <= h < b:
                radius = r + (s - r) * (h - a) / (b - a) + lift
                angle = (u - 50) * .023
                return x + radius * sin(angle), y - radius * cos(angle), z + h
        raise ValueError("Willow exceeds the porcelain field")

    def stroke(points, mat=_INK):
        verts, faces = layers[mat]
        lift = (.00053 if mat == _INK else .00032) + len(faces) * .0000001
        # Short ribbons with a narrowing tip follow the curved glaze.
        for (a, b, w), (u, v, t) in zip(points, points[1:]):
            dx, dy = u - a, v - b
            dist = hypot(dx, dy)
            steps = 1 + int(dist / 2.5)
            for i in range(steps + 1):
                f = i / steps
                d = (w + f * (t - w)) / (2 * dist)
                n = len(verts)
                for side in (-1, 1):
                    verts.append(xyz(a + dx * f - side * dy * d,
                                     b + dy * f + side * dx * d, lift))
                if i:
                    faces.append((n - 2, n, n + 1, n - 1))

    stroke([(2, 15, 6), (22, 20, 14), (41, 14, 5), (75, 14, 3), (94, 21, 11)], _WASH)
    stroke([(10, 13, 3), (49, 8, 2), (78, 10, .4)])
    stroke([(33, 14, 7), (44, 24, 5), (62, 27, 4), (74, 16, 3)])
    for i in (42, 49, 59, 65):
        stroke([(i, 23, 2.5), (i - 1, 13, 1)])
    # The long roof and upturned eaves of a little summer house.
    stroke([(66, 45, 1), (78, 51, 8), (89, 44, 6), (97, 47, .6)])
    stroke([(69, 40, 2), (84, 40, 4), (91, 42, 2)], _WASH)
    for i in (73, 82, 88):
        stroke([(i, 43, 2), (i, 20, 3)])
    stroke([(26, 17, 7), (31, 39, 5), (26, 67, 3), (13, 80, 1)])
    stroke([(28, 44, 4), (43, 64, 3), (52, 69, 1)])
    for a, b, length in ((6, 73, 36), (12, 83, 27), (18, 86, 42), (23, 81, 29),
                         (32, 77, 26), (41, 68, 22), (47, 71, 33), (54, 69, 24)):
        stroke([(26 if a < 39 else 42, 72 if a < 39 else 65, 3),
                (a, b, 4), (a - 1, b - 8, 5), (a + 1, b - length, .4)],
               _WASH if a in (6, 18, 32, 47) else _INK)
    for a, b in ((61, 82), (76, 74)):
        stroke([(a - 6, b + 5, .3), (a, b, 3), (a + 6, b + 7, .3)])
    for mat, (vertices, faces) in layers.items():
        mesh(vertices, faces, mat, smooth=True)


def _band(p, r, z, w, mat=_INK):
    lathe(p, [(r, z), (r, z + w)], mat, n=48)


def cup(p, side=1):
    """One place setting with the tea still in the cup. p is the saucer foot."""
    x, y, z = p
    lathe(p, [
        (0, 0), (.057, 0), (.061, .005), (.099, .019), (.115, .027),
        (.116, .033), (.106, .034), (.084, .025), (.052, .013), (0, .013),
    ], _CHINA, 40)
    _band(p, .1163, .028, .004)
    p = (x, y, z + .013)
    shell = [(0, 0), (.039, 0), (.043, .009), (.041, .014),
             (.059, .029), (.074, .058), (.079, .09), (.081, .106),
             (.083, .112), (.079, .114), (.074, .108), (.072, .082),
             (.066, .056), (.049, .031), (0, .023)]
    lathe(p, shell, _CHINA, 48)
    _willow(p, shell, .029, .098)
    _band(p, .0815, .101, .006)
    _band(p, .0433, .005, .004, _WASH)
    rod((x, y, z + .102), (x, y, z + .104), .074, "glass:#7a361a", n=32)
    wire([(x + side * a, y, z + b) for a, b in (
        (.071, .105), (.107, .109), (.121, .096), (.113, .064),
        (.085, .049), (.054, .044),
    )], .009, _CHINA, smooth=True)


def _spout(x, y, z):
    rings = [(.112, .085, .061), (.164, .105, .063), (.201, .133, .047),
             (.223, .19, .034), (.247, .232, .026), (.283, .256, .026),
             (.298, .263, .031), (.302, .265, .03), (.302, .265, .023),
             (.283, .256, .019), (.247, .232, .019)]
    vertices, faces = [], []
    n = 20
    for i, (u, h, r) in enumerate(rings):
        j = i if i < 8 else (7, 5, 4)[i - 8]
        a, b, _ = rings[max(0, j - 1)]
        c, d, _ = rings[min(7, j + 1)]
        s = hypot(c - a, d - b)
        for k in range(n):
            t = k * tau / n
            w = r * sin(t) / s
            vertices.append((x - u - (d - b) * w, y + r * cos(t), z + h - (c - a) * w))
            if i:
                q = (i - 1) * n + k
                e = (i - 1) * n + (k + 1) % n
                faces.append((q, e, e + n, q + n))
    mesh(vertices, faces, _CHINA, smooth=True)
    mesh(vertices[-n:], [tuple(range(n))], "glaze:#43332c")
    wire(vertices[6*n:7*n], .003, _INK, closed=True)


def _pot(p):
    x, y, z = p
    profile = [(0, 0), (.092, 0), (.099, .011), (.098, .02),
               (.124, .038), (.149, .072), (.16, .12), (.159, .158),
               (.142, .207), (.112, .239), (.093, .254), (.096, .269), (0, .269)]
    lathe(p, profile, _CHINA, 56)
    _willow(p, profile, .044, .237)
    _band(p, .1, .012, .008)
    _band(p, .096, .26, .009)
    lathe((x, y, z + .268), [
        (0, 0), (.105, 0), (.109, .008), (.095, .013), (.073, .029),
        (.045, .039), (.022, .041), (0, .041),
    ], _CHINA, 40)
    lathe((x, y, z + .305), [
        (0, 0), (.024, 0), (.018, .017), (.027, .028),
        (.027, .039), (.017, .045), (0, .046),
    ], _INK)
    _spout(x, y, z)
    wire([(x + a, y, z + b) for a, b in (
        (.108, .216), (.18, .247), (.232, .243), (.258, .205),
        (.24, .13), (.184, .089), (.128, .081),
    )], .019, _CHINA, smooth=True)
    wire([(x + a, y - .018, z + b) for a, b in (
        (.121, .222), (.18, .247), (.232, .243), (.258, .205),
        (.24, .13), (.184, .089), (.134, .081),
    )], .003, _WASH, smooth=True)


def _cake(p):
    x, y, z = p
    lathe(p, [
        (0, 0), (.114, 0), (.119, .006), (.11, .014), (.068, .023),
        (.049, .038), (.045, .054), (.055, .065), (.19, .073),
        (.211, .084), (.211, .094), (.206, .097), (.183, .091), (0, .091),
    ], _CHINA, 44)
    _band(p, .2114, .084, .006, _INK)
    _band(p, .1192, .004, .003, _WASH)
    z += .091
    start, end = -1.21, tau - 2.35
    count = 48

    def layer(profile, skin, crumb):
        # Leave a true gap through the centre of all five layers. The soft
        # crumb on each radial section is paler than the outside crust.
        verts, sides = [], []
        n = len(profile)
        for i in range(count + 1):
            theta = start + (end - start) * i / count
            ripple = .0018 * sin(7 * theta + 35 * profile[0][1]) + .0011 * cos(17 * theta)
            for j, (r, h) in enumerate(profile):
                verts.append((x + (r + ripple) * cos(theta), y + (r + ripple) * sin(theta), z + h))
                if i and j:
                    k = i * n + j
                    sides.append((k - n - 1, k - 1, k, k - n))
        mesh(verts, sides, skin, smooth=True)
        bottom, top = len(verts), len(verts) + 1
        verts.extend(((x, y, z + profile[0][1]), (x, y, z + profile[-1][1])))
        caps = [(bottom, *range(n), top), (top, *reversed(range(count * n, bottom)), bottom)]
        for i in range(count):
            k = i * n
            caps.extend(((bottom, k + n, k), (top, k + n - 1, k + 2*n - 1)))
        mesh(verts, caps, crumb)

    for a in (0, .071):
        layer([(.155, a), (.167, a + .007), (.171, a + .039),
               (.167, a + .046), (.159, a + .049)], "chalk:#a96438", "chalk:#e7b46b")
    layer([(.158, .049), (.172, .052), (.165, .059)], "wax:#872525", "wax:#a92e29")
    layer([(.165, .059), (.171, .066), (.161, .071)], "wax:#e7d29e", "wax:#eed9a9")
    layer([(.167, .117), (.171, .124), (.157, .132), (.115, .136)],
          "wax:#edca94", "chalk:#f3deb3")
    rng = Random(40)
    for i in range(7):
        a = start + .29 + .72 * i
        u, v = x + .127 * cos(a), y + .127 * sin(a)
        ball((u, v, z + .138), (.054, .054, .023), "wax:#efd7ad")
        ball((u, v, z + .157), (.037, .036, .031), "wax:#8b2a25" if i % 3 else "wax:#632733")
    for i in range(9):
        a, r = rng.uniform(end - tau, start), rng.uniform(.085, .173)
        d = rng.uniform(.003, .009)
        ball((x + r * cos(a), y + r * sin(a), z + .35*d),
             (d, 1.25*d, .73*d), "chalk:#ba7748", n=8)


def build():
    table((0, 1.135, -1), 1.57, .61, .791, "oak:#7b4932")
    drape((-.196, .83, -.209), .685, .603, .452, "linen:#425e6a", 40)
    _pot((-.086, 1.196, -.207))
    cup((-.463, .997, -.207), side=-1)
    _cake((.411, 1.079, -.209))
    # A teaspoon left on the near edge of the runner.
    ball((-.413, .867, -.201), (.067, .035, .013), "pewter")
    rod((-.393, .867, -.202), (-.265, .864, -.203), .004, "pewter", .006)
    ball((-.27, .864, -.202), (.042, .017, .01), "pewter")
    picture((-.162, 1.495, .525), .727, .399, motif="still", tilt=-.018)
