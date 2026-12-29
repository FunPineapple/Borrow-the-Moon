"""The reader's chair at aperture 41, with its willow-pattern tea service.

Original joinery, curved pages, clock and shawl made for Borrow the Moon.
The nearby tea stand carries a cobalt variation on the pottery in tea.py.
No imported models or images.
"""

from math import cos, exp, hypot, pi, sin
from random import Random

import bpy

from gallery import clock
from pigments import material
from shapes import ball, box, lathe, mesh, rod, wire
from tea import _CHINA, _INK, _WASH, _pot, cup


_NUT = "oak:#74422c"
_LEG = "endwood:#72412c"
_PIPING = "velvet:#b2603e"
_SEAT = "velvet:#903d2c"
_BRASS = "brass:#b27c40"
# For the earlier study with the cup alone, set this to False.
SERVE_TEA = True


def _back():
    # Wool stuffing held back by four deep-set covered buttons. Pull the
    # velvet into the tuft and taper it back along the welt at the edge.
    nx, ny = 46, 58
    buttons = [(x, z) for x in (-.238, -.004) for z in (.036, .238)]

    def face(u, v):
        x = -.121 + .291 * u * (1 - .048 * v**12)
        z = .013 + .352 * v * (1 - .038 * u**12)
        dimples = sum(.033 * exp(-900 * ((a-x)**2 + (b-z)**2)) for a, b in buttons)
        y = 1.324 - .109 * (1 - u**6) ** .62 * (1 - v**6) ** .62
        return x, y + dimples, z

    verts = [face(2 * i / nx - 1, 2 * j / ny - 1)
             for j in range(ny + 1) for i in range(nx + 1)]
    mesh(verts, [(k, k + 1, k + nx + 2, k + nx + 1)
                 for k in range(ny * (nx + 1)) if k % (nx + 1) < nx],
         _SEAT, smooth=True)
    edge = [face(2*i/nx - 1, -1) for i in range(nx)]
    edge += [face(1, 2*j/ny - 1) for j in range(ny)]
    edge += [face(1 - 2*i/nx, 1) for i in range(nx)]
    edge += [face(-1, 1 - 2*j/ny) for j in range(ny)]
    wire(edge, .008, _PIPING, closed=True)
    for x, z in buttons:
        _, y, _ = face((x + .121) / .291, (z - .013) / .352)
        ball((x, y - .008, z), (.037, .021, .037), "velvet:#793125")


def _chair():
    x = -.121
    box((x, 1.132, -.517), (.72, .549, .105), _NUT, .023)
    box((x, 1.133, -.42), (.636, .537, .124), _SEAT, .059)
    wire([(x + a, .862 + b, -.412) for a, b in (
        (-.319, .067), (-.31, .016), (-.269, .004), (-.224, .004), (0, .004),
        (.224, .004), (.269, .004), (.31, .016), (.319, .067),
    )], .006, _PIPING, smooth=True)
    for sign in (-1, 1):
        a = x + sign * .321
        for y in (.915, 1.359):
            lathe((a, y, -1), [
                (0, 0), (.031, 0), (.043, .027), (.032, .07),
                (.025, .121), (.035, .255), (.048, .323),
                (.042, .36), (.03, .37), (.044, .403), (.044, .464), (0, .464),
            ], _LEG, 16)
        rod((a, .915, -.789), (a, 1.359, -.789), .019, _NUT)
        lathe((a, .91, -.479), [
            (0, 0), (.039, 0), (.039, .054), (.029, .069), (.042, .112),
            (.032, .144), (.02, .208), (.028, .263), (.041, .288),
            (.035, .333), (0, .333),
        ], _LEG, 20)
        box((a, 1.368, -.047), (.079, .098, .892), _LEG, .021)
        box((a, 1.108, -.132), (.549, .123, .078), _NUT, .034, (0, 0, pi/2))
        ball((a, .849, -.131), (.125, .071, .077), _NUT)
        ball((a, .813, -.131), (.029, .012, .029), _BRASS)
        ball((a, 1.367, .412), (.091, .098, .087), _LEG)
    box((x, 1.368, .005), (.607, .086, .739), "darkwood", .012)
    box((x, 1.368, .382), (.637, .087, .082), _NUT, .017)
    for z, r, mat in ((.407, .033, _NUT), (.397, .006, _BRASS)):
        wire([(x + a, 1.363 if r > .01 else 1.331, z + b) for a, b in (
            (-.32, -.014), (-.21, .019), (0, .049), (.21, .019), (.32, -.014),
        )], r, mat, smooth=True)
    _back()


def _book():
    # The two boards sit on the cushion at the foot of the slope. Pages
    # crown to either side of the hinge and settle towards the fore-edge.
    rng = Random(41)
    cx = -.103
    for side, thickness in ((-1, .017), (1, .026)):
        def page(u, v, offset=0, board=False):
            bow = .026 * sin(u * pi) * (.92 + .08 * v) - .005 * sin(2 * pi * u)
            d = offset if board else thickness + bow + offset
            return (cx + side * (.003 + .202 * u), .941 + .281 * v - .711 * d,
                    -.354 + .28 * v + .704 * d)

        def leaf(material_name, depth, board, margin):
            verts, faces = [], []
            for i in range(21):
                u = (1 + margin) * i / 20
                for v, a in ((-margin, -depth), (1 + margin, -depth),
                             (1 + margin, 0), (-margin, 0)):
                    verts.append(page(u, v, 0, True) if not board and a < 0
                                 else page(u, v, a, board))
                if i:
                    for k in range(4):
                        a, b = 4*(i-1) + k, 4*(i-1) + (k + 1) % 4
                        faces.append((a, b, b + 4, a + 4))
            faces.extend(((3, 2, 1, 0), (80, 81, 82, 83)))
            mesh(verts, faces if side > 0 else [f[::-1] for f in faces], material_name)

        leaf("leather:#633126", .008, True, .027)
        leaf("paper:#ecd098", thickness, False, 0)
        # Broad broken type blocks, too far away for individual characters.
        verts, faces = [], []
        for j in range(20):
            if j in (5, 14):
                continue
            v = .864 - j * .038
            length = rng.uniform(.63, .86) if j in (4, 13, 19) else rng.uniform(.86, .91)
            for k in range(12):
                u = .09 + k * (length - .09) / 12
                t = u + rng.uniform(.85, 1) * (length - .09) / 12
                n = len(verts)
                verts.extend((page(u, v, .00072), page(t, v, .00072),
                              page(t, v+.007, .00072), page(u, v+.007, .00072)))
                face = (n, n+1, n+2, n+3)
                faces.append(face if side > 0 else face[::-1])
        mesh(verts, faces, "paper:#67442f")
    wire([(cx, 1.205, -.064), (cx, .93, -.341), (cx - .02, .878, -.35),
          (cx - .013, .839, -.384), (cx + .001, .824, -.508)],
         .007, "velvet:#ad442b", smooth=True)


def _shawl():
    # A continuous strip follows the top rail and falls over the arm.
    # The two bias stitch directions compress the cloth into soft diamonds.
    path = [
        (-.329, 1.431, .351, .101), (-.332, 1.425, .442, .104),
        (-.335, 1.384, .477, .109), (-.341, 1.312, .461, .117),
        (-.352, 1.251, .389, .117), (-.363, 1.207, .258, .115),
        (-.373, 1.189, .091, .099), (-.412, 1.164, -.048, .096),
        (-.437, 1.111, -.084, .105), (-.441, .984, -.085, .101),
        (-.439, .856, -.083, .109), (-.439, .809, -.111, .113),
        (-.445, .8, -.189, .115), (-.443, .805, -.304, .116),
        (-.454, .812, -.422, .12), (-.446, .805, -.544, .127),
    ]

    def guide(t):
        i = min(int(t), len(path) - 2)
        f = t - i
        rows = (path[max(0, i - 1)], path[i], path[i + 1], path[min(i + 2, len(path)-1)])
        return tuple(b + .5 * f * (c - a + f * (2*a - 5*b + 4*c - d
                     + f * (3*b - 3*c + d - a))) for a, b, c, d in zip(*rows))

    nx, ny = 32, 150
    verts, faces = [], []
    for j in range(ny + 1):
        t = j * .1
        x, y, z, half = guide(t)
        _, y0, z0, _ = guide(max(0, t - .01))
        _, y1, z1, _ = guide(min(15, t + .01))
        d = hypot(y1-y0, z1-z0)
        for i in range(nx + 1):
            s = 2*i/nx - 1
            seam = sin(pi*(1.5*s + .69*t))**2 * sin(pi*(1.5*s - .69*t))**2
            ripple = .005 * sin(10*s + .77*t) + .003 * sin(16*s + .31*t)
            h = .007 * seam + ripple
            verts.append((x + s * half, y + h * (z1-z0)/d,
                          z + h * (y0-y1)/d + .019 * s * (j/ny)**8))
            if i and j:
                k = len(verts) - 1
                faces.append((k-nx-2, k-1, k, k-nx-1))
    obj = mesh(verts, faces, "linen:#254956", smooth=True)
    border = "linen:#c99f61"
    obj.data.materials.append(material(border))
    obj.data.materials.append(material("linen:#437377"))
    for i, poly in enumerate(obj.data.polygons):
        row, col = divmod(i, nx)
        if row in (136, 137, 141, 147) or col in (1, nx-2):
            poly.material_index = 1
        elif row >= 138 or col in (0, nx-1):
            poly.material_index = 2
    for i in range(1, nx, 2):
        x, y, z = verts[-nx - 1 + i]
        wire([(x, y, z), (x - .003, y - .004, z - .022),
              (x + .005 * cos(i), y, z - .052 + .006 * sin(i))],
             .0035, border, smooth=True)


def _place(draw, p, scale=1, glaze=None):
    """Move one assembly, including its splines and absolute mesh vertices."""
    objects = bpy.context.collection.objects
    before = set(objects)
    draw()
    for obj in objects:
        if obj in before:
            continue
        obj.location = tuple(a + b * scale for a, b in zip(p, obj.location))
        obj.scale *= scale
        if glaze:
            original = obj.data.materials[0]
            for src, dst in glaze:
                if original == material(src):
                    obj.data.materials[0] = material(dst)
                    break


def _stand():
    x, y = .006, .569
    lathe((x, y, -1), [
        (0, 0), (.15, 0), (.152, .018), (.137, .033), (.099, .041),
        (.09, .058), (.051, .083), (.043, .124), (.058, .151),
        (.058, .171), (.042, .183), (.028, .267), (.031, .49),
        (.052, .532), (.054, .575), (.033, .609), (.044, .692),
        (.09, .724), (.092, .743), (0, .743),
    ], _LEG, 28)
    lathe((x, y, -.258), [
        (0, 0), (.17, 0), (.18, .011), (.177, .019), (.189, .025),
        (.198, .038), (.198, .054), (.191, .057), (.185, .051), (0, .051),
    ], _NUT, 44)
    # The spout falls below the horizontal rail. The saucer projects to
    # the left of the foreground bottles, with room to grasp the handle.
    # Reverse the glaze colours on the pot. The willow bridge sits in
    # cream on cobalt. Its companion cup retains the traditional colours.
    cobalt = ((_CHINA, "glaze:#1a4059"), (_INK, _CHINA), (_WASH, "glaze:#99b6ad"))
    _place(lambda: _pot((0, 0, 0)), (.066, .620, -.207), .56, cobalt)
    _place(lambda: cup((0, 0, 0), side=-1), (-.067, .49, -.207), .62)


def _single_cup():
    """The table for the complementary cut sponge study."""
    x, y = .493, 1.035
    lathe((x, y, -1), [
        (0, 0), (.15, 0), (.152, .018), (.137, .033), (.099, .041),
        (.09, .058), (.051, .083), (.043, .124), (.058, .151),
        (.058, .171), (.042, .183), (.028, .267), (.031, .45),
        (.052, .492), (.054, .535), (.033, .569), (.044, .652),
        (.09, .684), (.092, .703), (0, .703),
    ], _LEG, 28)
    lathe((x, y, -.298), [
        (0, 0), (.185, 0), (.194, .011), (.191, .019), (.209, .025),
        (.218, .038), (.218, .054), (.211, .057), (.205, .051), (0, .051),
    ], _NUT, 44)
    cup((.46, 1.033, -.247))


def _seat():
    _chair()
    _book()
    _shawl()


def build():
    if not SERVE_TEA:
        _seat()
        _single_cup()
        clock((.497, 1.493, .326), .196, hour=5)
        return
    _place(_seat, (-.195, 0, 0))
    _stand()
    clock((.368, 1.493, .326), .196, hour=5)
