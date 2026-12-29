"""Supper at No. 12. A pan stews while the next windfall is being peeled.

Original geometry for Borrow the Moon, drawn here from turned profiles,
folds and joinery using the shared geometry primitives. No external art or models.
"""

from math import cos, pi, sin, tau
from random import Random

from shapes import ball, box, lathe, mesh, middle, rod, wire


_CAST = "iron:#302f30"
_ENAMEL = "glaze:#305659"
_BRONZE = "brass:#ad7a44"
_FRUIT = "wax:#a53d28"


def _range():
    # The heat plate overhangs a short firebox on the left and a larger
    # enamelled oven at right. A thick flue disappears into the ceiling.
    for x in (-.281, .426):
        for y in (1.127, 1.389):
            dx = -.027 if x < 0 else .027
            rod((x + dx, y, -.997), (x, y, -.829), .028, _CAST, .048)
            ball((x + dx, y, -.98), (.081, .064, .039), _CAST)
    for z, w, d, h, mat in (
        (-.864, .849, .405, .042, _CAST),
        (-.58, .816, .378, .532, _ENAMEL),
        (-.317, .852, .404, .035, _CAST),
        (-.298, .856, .408, .01, _BRONZE),
        (-.274, .872, .42, .04, _CAST),
    ):
        box((.072, 1.26, z), (w, d, h), mat, .008)
    lathe((-.225, 1.266, -.254), [
        (0, 0), (.114, 0), (.114, .027), (.09, .034), (.085, .056),
        (.085, .553), (.09, .555), (.09, .581), (.086, .584),
        (.086, 1.185), (.121, 1.211), (.122, 1.253), (0, 1.253),
    ], _CAST, 28)
    rod((-.225, 1.266, .302), (-.225, 1.266, .314), .092, _BRONZE, n=28)
    wire([(-.225, 1.196, .11), (-.225, 1.139, .11),
          (-.158, 1.139, .121)], .009, _CAST)
    ball((-.16, 1.139, .121), (.035, .025, .025), _BRONZE)
    rod((-.138, 1.115, -.254), (-.138, 1.115, -.244), .054, "iron", n=24)

    # Proud cast door mouldings, the porcelain grip and a little brass
    # draught wheel. Keep the bright trim narrow around the big dark areas.
    for x, w, h, z, mat in (
        (-.198, .218, .226, -.47, _CAST),
        (-.198, .218, .179, -.699, _CAST),
        (.182, .503, .452, -.578, _ENAMEL),
    ):
        box((x, 1.053, z), (w, .053, h), _CAST, .017)
        box((x, 1.026, z), (w - .031, .019, h - .031), _BRONZE, .009)
        box((x, 1.016, z), (w - .046, .026, h - .046), mat, .012)
        for sign in (-1, 1):
            a = x - w * .5
            b = z + sign * .28 * h
            rod((a, 1.022, b - .024), (a, 1.022, b + .024), .014, _CAST)
    for x in (.01, .354):
        rod((x, 1.01, -.436), (x, .957, -.436), .022, _BRONZE, .016)
        ball((x, .957, -.436), (.043, .045, .046), _BRONZE)
    rod((.008, .956, -.436), (.354, .956, -.436), .013, _BRONZE)
    lathe((.055, .956, -.436), [
        (0, 0), (.018, 0), (.021, .009), (.016, .032),
        (.016, .22), (.021, .243), (.018, .253), (0, .253),
    ], "pottery:#d7bc91", rot=(0, pi / 2, 0))
    rod((-.2, 1.007, -.457), (-.2, .983, -.457), .069, _BRONZE, n=24)
    for j in range(6):
        a = j * tau / 6 + .26
        x, z = -.2 + .043 * cos(a), -.457 + .043 * sin(a)
        rod((x, .986, z), (x, .98, z), .012, "iron:#221d1b", n=10)
    ball((-.2, .978, -.457), (.042, .045, .042), _CAST)
    for x in (-.25, -.22, -.19, -.16):
        box((x, 1.001, -.702), (.016, .01, .073), "iron:#191917", .005)


def _stew():
    # Low, round-sided copper daubière. Horizontal ears are folded back
    # around the shoulder and the dark arched grip stands free of the lid.
    x, y = .096, 1.242
    rod((x, y, -.254), (x, y, -.242), .139, "iron:#51473d", n=32)
    lathe((x, y, -.242), [
        (0, 0), (.091, 0), (.109, .006), (.118, .022), (.121, .059),
        (.122, .115), (.127, .12), (.127, .126), (.125, .129), (0, .129),
    ], "copper:#bc5830", 36)
    lathe((x, y, -.114), [
        (0, 0), (.127, 0), (.13, .006), (.13, .01),
        (.118, .013), (.102, .023), (.061, .032), (.022, .034), (0, .034),
    ], "iron:#44423e", 36)
    wire([(x + s, y, z) for s, z in (
        (-.044, -.088), (-.039, -.058), (-.023, -.05),
        (.023, -.05), (.039, -.058), (.044, -.088),
    )], .01, _BRONZE, smooth=True)
    for sign in (-1, 1):
        wire([(x + sign * a, y + b, c) for a, b, c in (
            (.11, -.047, -.16), (.156, -.049, -.14),
            (.171, -.034, -.132), (.171, .034, -.132),
            (.156, .049, -.14), (.11, .047, -.16),
        )], .01, _CAST, smooth=True)
        for side in (-1, 1):
            ball((x + sign * .11, y + side * .05, -.16),
                 (.031, .021, .031), _BRONZE)
    lathe((-.138, 1.115, -.244), [
        (0, 0), (.034, 0), (.044, .011), (.046, .052), (.04, .071),
        (.03, .079), (.034, .083), (.034, .091), (0, .091),
    ], "glaze:#65745a")
    lathe((-.138, 1.115, -.153), [
        (0, 0), (.037, 0), (.038, .008), (.012, .015),
        (.014, .024), (.009, .026), (0, .026),
    ], "pottery:#986039")


def _pan(x, z, r, lean, metal):
    # Turn the pan away from the street, so the broad heat-darkened base
    # faces out. The perforated handle hangs from a peg through its eye.
    lathe((x, 1.402, z), [
        (0, 0), (.71 * r, 0), (.79 * r, .008), (.86 * r, .026),
        (.96 * r, .061), (r, .065), (r, .073), (.95 * r, .074),
        (.81 * r, .033), (.72 * r, .014), (0, .014),
    ], metal, 32, (-pi / 2, 0, 0))
    rod((x, 1.403, z), (x, 1.397, z), r * .654, "copper:#87462c", n=28)
    sx = x + lean
    start = (x + lean * .4, 1.444, z + .89 * r)
    top = (sx, 1.406, .583)
    rod(start, top, .019, _CAST, .014)
    ball(start, (.061, .058, .046), _BRONZE)
    wire([(sx + .021 * cos(i * tau / 16), 1.406, .605 + .025 * sin(i * tau / 16))
          for i in range(16)], .007, _CAST, closed=True)
    rod((sx, 1.484, .614), (sx, 1.383, .614), .011, _BRONZE)
    ball((sx, 1.383, .614), (.036, .026, .036), _BRONZE)


def _apple(x, y, z, r, mat, lean):
    lathe((x, y, z), [(a * r, h * r) for a, h in (
        (0, .09), (.35, 0), (.55, .04), (.76, .29), (.94, .72),
        (1, 1.18), (.95, 1.52), (.74, 1.76), (.51, 1.82),
        (.31, 1.78), (.07, 1.62), (0, 1.62),
    )], mat, n=18)
    wire([(x, y, z + 1.61 * r), (x + .24 * lean, y, z + 1.98 * r),
          (x + lean, y, z + 2.18 * r)], .0035, "darkwood", smooth=True)


def _ribbon():
    # A single unbroken strip drops off the apple, turns over the breadboard
    # and twists under its own weight down the front of the drawer.
    path = [
        (-.121, .607, -.228, -.003, -.002, .007),
        (-.123, .593, -.236, -.002, -.002, .008),
        (-.136, .577, -.242, -.001, -.002, .008),
        (-.151, .567, -.253, .002, -.001, .008),
        (-.156, .562, -.272, .007, -.003, .004),
        (-.149, .553, -.286, .008, 0, .002),
        (-.143, .541, -.287, .009, 0, 0),
        (-.142, .533, -.294, .009, 0, 0),
        (-.145, .527, -.306, .009, 0, 0),
        (-.155, .519, -.312, .009, 0, 0),
    ]
    for i in range(51):
        t = i / 50
        a = 4.9 * pi * t
        half = .008 * (1 - t ** 10)
        path.append((-.171 + .021 * cos(a), .512 + .009 * sin(a),
                     -.323 - .137 * t, .003 * cos(a), .002 * sin(a), half))
    verts = [(-.121 + .6 * (x + s * dx + .172),
              .581 + .6 * (y + s * dy - .622),
              -.312 + .6 * (z + s * dz + .312))
             for x, y, z, dx, dy, dz in path for s in (-1, 1)]
    mesh(verts, [(i, i + 1, i + 3, i + 2) for i in range(0, len(verts) - 2, 2)],
         "wax:#b5452d", smooth=True)
    wire(verts[::2], .0008, "wax:#c38753")


def _prep():
    # The table stands left of the fire. Its right edge leaves the pot
    # handles clear in the oblique view through the actual lower panes.
    x, y, z = -.46, .678, -.312
    for a in (-.797, -.123):
        for b in (.573, .783):
            lathe((a, b, -.917), [
                (0, 0), (.03, 0), (.034, .015), (.026, .05),
                (.025, .282), (.04, .302), (.041, .32),
                (.033, .331), (.038, .38), (.038, .55), (0, .55),
            ], "endwood:#415a54", 12)
    box((x, y, z - .136), (.735, .255, .166), "paint:#344c49", .008)
    box((x, .541, z - .135), (.652, .033, .127), "paint:#527672", .007)
    for a in (-.67, -.25):
        rod((a, .526, z - .136), (a, .51, z - .136), .011, _BRONZE)
        ball((a, .51, z - .136), (.035, .021, .035), _BRONZE)
    box((x, y, z - .032), (.814, .313, .064), "oak", .01)
    box((x, .523, z - .044), (.798, .014, .012), "ash", .004)

    # A wide turned green bowl with two rings of pale slip.
    p = (-.326, .711, z)
    lathe(p, [(.6 * r, .6 * h) for r, h in (
        (0, 0), (.071, 0), (.073, .011), (.068, .016),
        (.089, .029), (.124, .069), (.141, .103), (.139, .112),
        (.132, .112), (.119, .079), (.084, .041), (.068, .03), (0, .03),
    )], "glaze:#4c7974", n=32)
    for r, h, w in ((.136, .089, .002), (.141, .106, .005)):
        wire([(p[0] + .6 * r * cos(i * tau / 32), p[1] + .6 * r * sin(i * tau / 32),
               p[2] + .6 * h) for i in range(32)], .6 * w, "pottery:#ad8a63", closed=True)
    for i, mat in enumerate((_FRUIT, "wax:#bf8741", "wax:#7c2c22", _FRUIT)):
        a = .58 + i * pi / 2
        _apple(p[0] + .042 * cos(a), p[1] + .042 * sin(a), z + .031,
               .0294, mat, .01 * cos(a))
    _apple(-.328, .709, z + .073, .032, "wax:#a44325", -.009)
    mesh([(-.335, .709, -.173), (-.355, .704, -.16), (-.361, .7, -.168),
          (-.356, .702, -.177), (-.384, .7, -.177)],
         [(0, 1, 2), (2, 1, 4), (0, 2, 3), (3, 2, 4)], "leaf")

    # Board, the half-finished fruit and a bone-handled paring knife.
    box((-.155, .614, -.3055), (.183, .148, .013), "ash:#9e6e45", .004)
    _apple(-.121, .581, -.299, .0324, "wax:#c08649", .007)
    _apple(-.196, .591, -.299, .03, "wax:#79402b", -.009)
    _apple(-.159, .651, -.299, .033, "wax:#748046", .008)
    _ribbon()
    lathe((-.103, .753, z), [
        (0, 0), (.032, 0), (.036, .008), (.04, .091), (.044, .096),
        (.044, .104), (.037, .104), (.032, .009), (0, .009),
    ], "glaze:#365e57")
    rod((-.112, .749, -.302), (-.08, .753, -.127), .006, "ash:#a16633", .008)
    ball((-.075, .754, -.114), (.036, .013, .056), "ash:#ae774a", (0, .18, -.28))
    box((-.348, .565, -.302), (.108, .026, .02), "oak", .008)
    for a in (-.375, -.321):
        rod((a, .565, -.295), (a, .565, -.291), .0037, _BRONZE)
    mesh([(-.395, .553, -.306), (-.395, .576, -.306), (-.519, .579, -.311),
          (-.482, .559, -.31), (-.466, .568, -.304)],
         [(0, 1, 4), (4, 1, 2), (0, 4, 3), (3, 4, 2)], "steel")


def _tools():
    box((.473, 1.473, .612), (.79, .052, .074), "oak", .008)
    for x in (.1, .844):
        ball((x, 1.447, .612), (.015, .009, .015), _CAST)
    _pan(.413, .181, .16, .05, "copper")
    _pan(.748, .104, .142, -.036, "copper:#bc653e")
    rod((.179, 1.469, .608), (.179, 1.371, .608), .009, _BRONZE)
    wire([(.14, 1.341, .212), (.174, 1.384, .408), (.178, 1.386, .598),
          (.178, 1.401, .622), (.178, 1.43, .613), (.178, 1.43, .579)],
         .011, "pewter", smooth=True)
    lathe((.14, 1.337, .206), [
        (0, 0), (.023, .004), (.049, .021), (.063, .057),
        (.059, .058), (.045, .024), (.021, .008), (0, .005),
    ], "pewter", 20, (-1.17, 0, 0))


def _apron():
    # Narrow bib opening into a full skirt. Follow its actual surface for
    # the turned hems, patch pocket and tapes so they fold with the cloth.
    y = .735
    rod((.998, y, .683), (.888, y, .683), .021, "endwood", .014)
    ball((.887, y, .683), (.025, .051, .051), "oak")

    def fold(u, t, lift=0):
        flare = max(0, t - .36) / .64
        width = .108 + .084 * t + .076 * sin(.5 * pi * flare)
        ripple = .023 * sin(10 * u + 2 * t) + .011 * sin(17 * u - 2.3 * t)
        return (.894 + .029 * t + ripple * (.55 + .45 * t) - lift,
                y + u * width + .027 * sin(4.4 * t),
                .432 - .963 * t + .018 * u + .012 * t * sin(9 * u + t))

    def cloth(ua, ub, ta, tb, nx, ny, mat, offset=0):
        verts = [fold(ua + (ub - ua) * i / nx, ta + (tb - ta) * j / ny, offset)
                 for j in range(ny + 1) for i in range(nx + 1)]
        mesh(verts, [(k, k + 1, k + nx + 2, k + nx + 1)
                     for k in range(ny * (nx + 1)) if k % (nx + 1) < nx],
             mat, smooth=True)

    cloth(-1, 1, 0, 1, 40, 24, "linen:#984939")
    cloth(-1, 1, .346, .381, 40, 1, "linen:#bb7861", .004)
    cloth(-.59, .26, .507, .668, 24, 6, "linen:#aa5e45", .005)
    for ta, tb in ((.023, .03), (.927, .942), (.951, .957)):
        cloth(-1, 1, ta, tb, 40, 1, "linen:#d3a97e", .003)
    wire([fold(-.59 + i * .85 / 24, .51, .008) for i in range(25)],
         .003, "linen:#deb88e")
    wire([fold(-.87, 0), (.895, y - .054, .568), (.903, y - .022, .693),
          (.908, y, .709), (.907, y + .021, .689), (.928, y + .046, .596),
          fold(.86, 0)], .009, "linen:#ca8e6d", smooth=True)
    for s in (-1, 1):
        wire([fold(s, .364), (.919, y + s * .187, .047),
              (.938, y + s * .213, -.052), (.914, y + s * .192, -.207),
              (.908, y + s * .235, -.292 + s * .044)],
             .009, "linen:#bb7861", smooth=True)


def _bay():
    # Bay branches tied to a peg to dry. Each leaf has a raised midrib and
    # the ends curl down. Groups of leaves share a mesh per colour.
    rng = Random(186)
    x, y, z = -.859, .897, .472
    rod((-.997, y, .66), (x + .024, y, .66), .018, "endwood", .014)
    wire([(x, y - .019, z), (x, y - .027, .644), (x, y, .681),
          (x, y + .022, .666), (x, y + .019, z)], .005, "rope", smooth=True)
    leaves = [([], []) for _ in range(3)]
    for i in range(11):
        angle = i * 2.4
        span = .035 + .089 * rng.random()
        dx, dy = .76 * span * cos(angle), 1.13 * span * sin(angle)
        drop = .228 + .144 * rng.random()
        stem = [(x + dx * t, y + dy * t, z - drop * t)
                for t in (-.12, 0, .46, 1)]
        wire(stem, .003, "leaf:#755734")
        for j in range(6):
            t = .22 + j * .149
            a = angle + j * 2.66 + rng.random() * .34
            length = .058 + .035 * rng.random()
            width = .016 + .009 * rng.random()
            verts, faces = leaves[rng.randrange(3)]
            k = len(verts)
            for l, w, down in ((0, 0, 0), (.43, -1, .48), (.51, 0, .37),
                               (.43, 1, .48), (.73, 0, 1)):
                verts.append((x + dx * t + .66 * (l * length * cos(a) - w * width * sin(a)),
                              y + dy * t + l * length * sin(a) + w * width * cos(a),
                              z - drop * t - down * length))
            for tri in ((0, 1, 2), (2, 1, 4), (0, 2, 3), (3, 2, 4)):
                faces.append(tuple(k + m for m in tri))
    for (verts, faces), mat in zip(leaves, ("leaf", "leaf:#364930", "leaf:#747c47")):
        mesh(verts, faces, mat, smooth=True)
    rod((x, y, z - .015), (x, y, z + .012), .018, "rope")
    wire([(x, y - .013, z), (x + .041, y - .051, z - .012),
          (x + .042, y - .021, z - .027), (x, y - .013, z),
          (x + .027, y - .038, z - .097)], .004, "rope", smooth=True)


def build():
    _range()
    _stew()
    _tools()
    _apron()
    _bay()
    # A low two-board plinth takes the feet down to the base-layer floor.
    box((-.46, .678, -.969), (.825, .344, .062), "paint:#334945", .007)
    for y in (.586, .77):
        box((-.46, y, -.9265), (.841, .183, .023), "darkwood", .004)
    with middle():
        _prep()
