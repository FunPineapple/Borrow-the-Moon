"""Paintings, a bulkhead clock and the working chart of a fictional fishing port.

All shores, still life, brush marks and joinery drawn here from scratch. No
external images or type. Local coordinates look squarely at the selected wall.
Pictures and charts occupy w by h before tilt and project at most 45 mm.
The clock has a case radius r, fixing ears within 1.07 r and depth .44 r.
"""

from math import cos, hypot, pi, sin, tau
from random import Random

from shapes import ball, lathe, mesh, rod


class _Wall:
    """Batch disconnected strokes and mouldings into one mesh per pigment."""

    def __init__(self, p, wall, tilt=0):
        self.p = p
        self.dx, self.dy = {'back': (1, 0), 'left': (0, 1), 'right': (0, -1)}[wall]
        self.c, self.s = cos(tilt), sin(tilt)
        self.parts = {}

    def xyz(self, x, z, d):
        u = x * self.c - z * self.s
        return (self.p[0] + u * self.dx + d * self.dy,
                self.p[1] + u * self.dy - d * self.dx,
                self.p[2] + x * self.s + z * self.c)

    def face(self, mat, points):
        verts, faces = self.parts.setdefault(mat, ([], []))
        start = len(verts)
        verts.extend(self.xyz(*pt) for pt in points)
        faces.append(tuple(range(start, len(verts))))

    def join(self, mat, a, b):
        for i in range(len(a)):
            self.face(mat, (a[i-1], a[i], b[i], b[i-1]))

    def finish(self):
        for mat, (verts, faces) in self.parts.items():
            mesh(verts, faces, mat)


class _Panel:
    """The field is 100 by 100 drawing units. Small offsets separate paint layers."""

    def __init__(self, wall, w, h, base):
        self.wall, self.w, self.h, self.base = wall, w, h, base

    def pt(self, layer, x, z):
        return ((x - 50) * self.w / 100, (z - 50) * self.h / 100,
                self.base + layer * .000042)

    def fill(self, mat, layer, pts):
        if sum(pts[i-1][0] * z - pts[i-1][1] * x for i, (x, z) in enumerate(pts)) < 0:
            pts = reversed(pts)
        self.wall.face(mat, (self.pt(layer, x, z) for x, z in pts))

    def oval(self, m, layer, x, z, rx, rz, angle=0, n=18):
        c, s = cos(angle), sin(angle)
        pts = []
        for i in range(n):
            a, b = rx * cos(i * tau / n), rz * sin(i * tau / n)
            pts.append((x + a * c - b * s, z + a * s + b * c))
        self.fill(m, layer, pts)

    def line(self, m, layer, a, b, width, taper=1):
        x, z = a
        u, v = b
        k = width * .5 / hypot(u-x, v-z)
        dx, dz = (z-v)*k, (u-x)*k
        self.fill(m, layer, [(x-dx, z-dz), (u-dx*taper, v-dz*taper),
                             (u+dx*taper, v+dz*taper), (x+dx, z+dz)])


# Pigments shared across the paintings. Ecru sailcloth and foam pick up
# the window light against the deep petrol blue of the foreground water.
_MILK, _FLAX, _GOLD = '#eddaae', '#d5bb8b', '#c38845'
_INK, _REED, _DEEP = '#262832', '#505a4e', '#2c464a'
_LAKE, _HAZE, _ROSE = '#507273', '#9da69b', '#b47857'
_CLAY, _WINE = '#91402a', '#522b24'


def _sea(a, motif):
    dusk = motif == 'dusk'
    rng = Random({'sloop': 281, 'islet': 391, 'dusk': 712}[motif])
    fill, line = a.fill, a.line
    # Broken banks of cloud above a low warm opening.
    fill('linen:#545973' if dusk else 'linen:#688389', 0, [(0, 0), (100, 0), (100, 100), (0, 100)])
    fill('linen:#875f59' if dusk else 'linen:#92a196', 1,
         [(0, 30), (100, 30), (100, 73), (83, 76), (72, 73), (48, 74),
          (44, 78), (31, 77), (27, 80), (9, 80), (0, 83)])
    fill('linen:'+_ROSE if dusk else 'linen:#bdb899', 2,
         [(0, 30), (100, 30), (100, 65), (84, 65), (76, 68), (52, 66),
          (32, 68), (21, 65), (17, 66), (0, 64)])
    fill('linen:#e3a965' if dusk else 'linen:'+_FLAX, 3,
         [(0, 36), (100, 36), (100, 51), (88, 53), (70, 52), (46, 56),
          (32, 58), (18, 57), (0, 59)])
    for i in range(38):
        x, z = rng.uniform(2, 79), rng.uniform(51, 94)
        w, h = rng.uniform(4, 21), rng.uniform(.3, 2.4)
        mat = (_ROSE if dusk else _HAZE) if z > 70 else (_FLAX if dusk else _MILK)
        fill(mat, 4 + i * .1, [(x, z), (x + w*.64, z + h), (x + w*.69, z + h*.76),
                                (x + w, z + h*.32), (x + w*.29, z - .25*h)])

    # Far headlands, near headlands, shadowed tide line.
    fill('#676764' if dusk else '#657673', 8,
         [(0, 35), (0, 56), (7, 54), (14, 49), (27, 47), (37, 43),
          (55, 41), (62, 43), (68, 43), (83, 51), (87, 50), (100, 57), (100, 35)])
    fill(_DEEP, 9, [(0, 35), (0, 51), (6, 48), (12, 45), (28, 41), (30, 39), (48, 36)])
    fill('linen:#5b5f67' if dusk else 'linen:'+_LAKE, 10, [(0, 0), (100, 0), (100, 39), (0, 39)])
    fill('linen:'+_DEEP, 11, [(0, 0), (100, 0), (100, 23), (81, 19),
                      (52, 23), (29, 20), (24, 22), (0, 25)])
    for i in range(85):
        x, z = rng.uniform(1, 92), rng.uniform(1, 38.5)
        length = min(99-x, rng.uniform(2, 17))
        color = rng.choice([_LAKE, _INK] if z < 21 else [_DEEP, _HAZE])
        line(color, 12 + i*.05, (x, z), (x+length, z+rng.uniform(-.8, .8)),
             rng.uniform(.25, 1.35), .08)
    for i in range(21):
        x, z = rng.uniform(31, 47), rng.uniform(5, 38.8)
        line(_GOLD if dusk and i % 2 else _FLAX, 17+i*.1,
             (x, z), (x+rng.uniform(2, 13), z+.3), rng.uniform(.3, 1.3), .15)
    # A pair of gulls just above the left headland.
    for x, z, k in [(16, 72, 1), (26, 78, .69)]:
        fill(_INK, 20, [(x-5*k, z+2*k), (x-2*k, z+2*k), (x, z),
                        (x+2*k, z+3*k), (x+5*k, z+4*k), (x+3*k, z+2.5*k),
                        (x+.3*k, z-1.6*k), (x-2*k, z+k)])
    if motif == 'sloop':
        # Working gaff cutter heeled under a red pennant.
        line(_INK, 21, (52, 27), (47, 90), 1.55, .48)
        line(_INK, 21.5, (47, 86), (16, 35), .44)
        line(_WINE, 22, (51, 34), (84, 42), 1.15)
        fill(_MILK, 23, [(19, 39), (46, 83), (41, 61), (45, 42), (33, 39)])
        fill(_FLAX, 24, [(19, 39), (46, 83), (35, 57), (33, 44)])
        fill(_MILK, 25, [(50, 78), (64, 86), (70, 66), (82, 43),
                         (53, 36), (52, 55)])
        fill(_FLAX, 26, [(64, 86), (70, 66), (82, 43), (53, 36),
                         (66, 44), (71, 48), (68, 65)])
        line(_WINE, 27, (48, 77), (65, 86.5), .89)
        fill(_CLAY, 28, [(47, 90), (63, 88), (47, 85)])
        fill(_INK, 29, [(16, 35), (33, 32), (65, 31), (77, 34), (72, 25),
                        (58, 22), (33, 23), (24, 26)])
        fill(_CLAY, 30, [(23, 29), (47, 26), (72, 28), (71, 25), (54, 23), (31, 24)])
        line(_FLAX, 31, (13, 36), (38, 32), .92)
        fill(_MILK, 32, [(12, 24), (22, 26), (27, 24), (49, 22), (28, 21), (24, 23)])
        line(_HAZE, 33, (57, 21), (91, 24), 1.9, .1)
    elif motif == 'islet':
        fill(_INK, 21, [(20, 29), (32, 35), (39, 35), (47, 42), (54, 43),
                        (62, 47), (75, 45), (82, 39), (86, 39), (97, 32), (71, 27)])
        fill(_REED, 22, [(32, 35), (47, 42), (61, 48), (75, 46), (82, 39),
                         (63, 42), (52, 37)])
        fill(_FLAX, 23, [(52, 45), (55, 75), (64, 75), (67, 46)])
        fill(_ROSE, 24, [(62, 75), (65, 75), (67, 46), (61, 45)])
        fill(_INK, 25, [(52, 74), (53, 83), (65, 83), (67, 74), (64, 72), (55, 72)])
        fill(_MILK, 26, [(55, 76), (55, 81), (61, 81), (62, 76)])
        fill(_CLAY, 27, [(50, 82), (59, 90), (68, 82)])
        line(_INK, 28, (59, 89), (59, 94), 1)
        line(_DEEP, 29, (57, 67), (57, 63), 2.2)
        fill(_FLAX, 30, [(40, 40), (40, 50), (47, 56), (54, 50), (54, 43)])
        fill(_CLAY, 31, [(38, 49), (46, 57), (57, 55), (59, 49)])
        line(_MILK, 32, (14, 29), (62, 26), 1.55, .2)
    else:
        # A sunset behind two distant boats and a dark cliff.
        fill(_INK, 21, [(52, 0), (67, 12), (72, 22), (81, 26), (87, 43),
                        (94, 47), (100, 49), (100, 0)])
        fill(_REED, 22, [(72, 21), (87, 42), (94, 48), (100, 50), (100, 42), (89, 39)])
        for x, z, k in [(45, 34, 1.1), (31, 36, .55)]:
            fill(_WINE, 23, [(x-7*k, z), (x+6*k, z+1), (x+4*k, z-2), (x-5*k, z-2)])
            fill(_WINE, 24, [(x, z+1), (x, z+17*k), (x-6*k, z+2)])
            fill(_GOLD, 25, [(x+1, z+2), (x+1, z+14*k), (x+5*k, z+3*k)])


def _still(a):
    """Pears and an olive branch in a salt-glazed jug."""
    fill, oval = a.fill, a.oval
    fill('linen:#493d32', 0, [(0, 0), (100, 0), (100, 100), (0, 100)])
    fill(_INK, 1, [(0, 25), (52, 34), (41, 58), (38, 78), (5, 100), (0, 100)])
    fill(_WINE, 2, [(0, 0), (100, 0), (100, 35), (0, 29)])
    fill(_ROSE, 3, [(8, 0), (24, 27), (74, 34), (92, 23), (84, 0)])
    fill(_CLAY, 4, [(8, 0), (26, 25), (34, 17), (30, 0)])
    oval(_INK, 5, 49, 23, 40, 8)
    a.line(_REED, 6, (47, 54), (24, 91), 1.6, .3)
    a.line(_REED, 7, (46, 61), (77, 88), 1.3, .3)
    for i, (x, z, theta) in enumerate([(26, 82, .16), (34, 85, 1.72), (24, 72, -.24),
                                        (45, 77, 1.36), (59, 83, 1.77), (76, 87, .53),
                                        (70, 76, -.16), (59, 68, -.29)]):
        oval(_REED if i % 3 else '#8b8954', 8+i*.45, x, z, 10, 3, theta)
    oval(_DEEP, 12, 61, 48, 12, 13, -.35)
    oval('#493d32', 13, 61, 48, 8, 9, -.35)
    fill(_LAKE, 14, [(30, 24), (25, 37), (26, 47), (34, 57), (30, 64),
                     (54, 64), (53, 56), (61, 45), (61, 36), (53, 24)])
    fill(_DEEP, 15, [(32, 24), (45, 28), (53, 38), (51, 49), (47, 59),
                     (53, 63), (53, 56), (61, 45), (61, 36), (53, 24)])
    oval(_FLAX, 16, 42, 64, 13, 3)
    oval(_INK, 17, 42, 64.5, 11, 1.8)
    oval(_HAZE, 18, 33, 46, 4.7, 9.1, -.4)
    oval(_MILK, 19, 31, 49, 1.7, 3.3, -.35)
    oval(_GOLD, 20, 69, 30, 11, 13, -.2)
    fill(_GOLD, 21, [(64, 39), (76, 51), (79, 36)])
    a.line(_INK, 22, (76, 49), (79, 55), 2, .6)
    oval(_FLAX, 23, 66, 36, 3.1, 4.6, -.6)
    oval(_CLAY, 24, 50, 20, 11, 10)
    oval(_GOLD, 25, 46, 24, 5, 3.3, .6)
    oval(_MILK, 26, 45, 25, 2, 1.5)
    oval(_REED, 27, 57, 32, 7.5, 2.7, .36)


def picture(p, w, h, motif='sloop', wall='back', tilt=0.0):
    """Mitred frame with a rolled dark outer bead, ogee and gilt sight edge."""
    b = _Wall(p, wall, tilt)
    width = .089 * min(w, h)
    depth = min(.044, width * 1.16)
    def ring(t, d):
        x, z = .5*w - t*width, .5*h - t*width
        return [(i*x, j*z, depth*d) for i, j in [(-1,-1), (1,-1), (1,1), (-1,1)]]
    wood = {'sloop': 'darkwood', 'still': 'oak', 'dusk': 'darkwood',
            'islet': 'paint:#314546'}[motif]
    rim = ring(.07, 0)
    b.face(wood, reversed(rim))
    for t, d, mat in [
        (.07, .37, wood), (0, .46, wood), (0, .79, wood), (.04, .92, wood),
        (.13, 1, wood), (.2, .99, wood), (.26, .93, 'brass'), (.29, .85, 'brass'),
        (.31, .76, wood), (.42, .64, wood), (.64, .57, wood), (.73, .63, wood),
        (.8, .72, 'brass'), (.9, .72, 'brass'), (1, .51, 'brass'), (1, .24, wood)
    ]:
        next_rim = ring(t, d)
        b.join(mat, rim, next_rim)
        rim = next_rim
    a = _Panel(b, w-1.95*width, h-1.95*width, depth*.34)
    if motif == 'still':
        _still(a)
    else:
        _sea(a, motif)
    b.finish()


def clock(p, r, wall='back', hour=5):
    """Turned mahogany bulkhead clock, strapped in brass, ivory chapter ring."""
    b = _Wall(p, wall)
    rot = {'back': (pi/2, 0, 0), 'left': (0, pi/2, 0), 'right': (0, -pi/2, 0)}[wall]

    def turn(mat, profile):
        lathe(p, [(size*r, z*r) for size, z in profile], mat, n=64, rot=rot)

    def polar(t, radius, offset=0):
        return (r*(radius*sin(t) + offset*cos(t)), r*(radius*cos(t) - offset*sin(t)))

    turn('darkwood', [(0, .003), (.95, .003), (.985, .013), (1, .038), (1, .089),
                      (.986, .117), (.968, .13), (.916, .149), (.893, .19),
                      (.899, .208), (.933, .227), (.944, .25), (.936, .278),
                      (.901, .306), (.87, .313), (.82, .274), (0, .274)])
    turn('brass', [(.85, .265), (.88, .295), (.878, .316), (.862, .333),
                   (.847, .337), (.826, .326), (.794, .332), (.765, .373),
                   (.735, .382), (.702, .368), (.684, .345), (.684, .282),
                   (.85, .265)])
    turn('paper:#dac393', [(0, .275), (.74, .275), (.74, .292), (0, .292)])
    turn(_WINE, [(.617, .293), (.607, .293)])
    turn(_WINE, [(.448, .293), (.44, .293)])
    # Recessed ears, domed screw heads and two winding bushings.
    for i in range(3):
        x, z = polar(tau*i/3, .936)
        rod(b.xyz(x, z, 0), b.xyz(x, z, .055*r), .131*r, 'brass', n=20)
        x, z = polar(tau*i/3, 1.023)
        ball(b.xyz(x, z, .056*r), (.056*r,)*3, 'iron', n=10)
    for side in (-1, 1):
        start = b.xyz(.22*r*side, -.188*r, .292*r)
        end = b.xyz(.22*r*side, -.188*r, .302*r)
        rod(start, end, .043*r, 'brass', n=16)
        rod(end, b.xyz(.22*r*side, -.188*r, .305*r), .026*r, _INK)
    for i in range(60):
        theta = tau*i/60
        mid = .653
        if i % 5:
            shape = [(-.006, .623), (.006, .623), (.006, mid), (-.006, mid)]
        else:
            w, low = (.041, .416) if i % 15 == 0 else (.029, .464)
            shape = [(0, low), (w, .514), (.65*w, .592), (.45*w, mid),
                     (-.45*w, mid), (-.65*w, .592), (-w, .514)]
        b.face('#332922', [(*polar(theta, arm, off), .295*r) for off, arm in shape])
    # The hands have actual thickness and cast shadows onto the paper dial.
    # Choose an open angle even in the small domestic clocks.
    mins = 49 if 1 <= hour % 12 <= 6 else 11
    for angle, length, width, d in [
        (tau*(hour+mins/60)/12, .425, .052, .325), (tau*mins/60, .601, .034, .358)
    ]:
        hand = [(0, -.142), (.75, -.102), (.42, -.073), (.53, .14),
                (1, length*.65), (0, length), (-1, length*.65),
                (-.53, .14), (-.42, -.073), (-.75, -.102)]
        back = [(*polar(angle, arm, off*width), d*r) for off, arm in hand]
        face = [(x, z, y+.016*r) for x, z, y in back]
        b.face('iron', reversed(back))
        b.join('iron', back, face)
        b.face('#231e1c', face)
        b.face('brass', [(*polar(angle, arm*length, off*width), (d+.017)*r)
                         for off, arm in [(0, .47), (.4, .65), (0, .82), (-.4, .65)]])
    turn('brass', [(0, .289), (.064, .289), (.064, .381), (.077, .387),
                   (.075, .409), (.054, .424), (0, .43)])
    b.finish()


def chart(p, w, h, wall='back', tilt=0.0):
    """A deckle-edged pilot chart with a sound, a chain of skerries and rhumbs."""
    b = _Wall(p, wall, tilt)
    a = _Panel(b, w, h, .003)
    rng = Random(639)
    fill, oval, line = a.fill, a.oval, a.line
    vellum, umber, wash = 'paper:#c7ab78', '#745036', 'paper:#ac9466'
    # A fixed flat field between four soft curls. Paper kicks out at the foot.
    inner, curl, edge = [], [], []
    for side in range(4):
        for i in range(20):
            t = i / 20
            x, z = [(t, 0), (1, t), (1-t, 1), (0, 1-t)][side]
            u, v = x-.5, z-.5
            inset = rng.uniform(.1, 1.35) + (1.6 if rng.random() < .08 else 0)
            lift = (.002 + .005*(1-z) + .005*u + .002*sin(tau*(x*3+z*2)))
            lift = max(.001, lift)
            inner.append((u*.92*w, v*.92*h, .003))
            curl.append((u*.94*w, v*.94*h, .003 + .2*lift))
            edge.append((u*(1-inset*.02)*w, v*(1-inset*.02)*h, .003 + lift))
    b.join(vellum, curl, inner)
    b.join(wash, edge, curl)
    fill(vellum, 0, [(4, 4), (96, 4), (96, 96), (4, 96)])
    for i in range(36):
        oval(wash, 1+i*.13, rng.uniform(9, 91), rng.uniform(9, 91),
             rng.uniform(.35, 2.1), rng.uniform(.3, 1.6), n=7)
    # Pale wash on water, graticule and straight sailing courses.
    fill('paper:#8b9c8c', 6, [(8, 8), (92, 8), (92, 92), (8, 92)])
    for i in range(7):
        x = 14 + i*12
        line('#707e71', 7, (x, 8), (x, 92), .17)
        line('#707e71', 8, (8, x), (92, x), .17)
    for i, tip in enumerate([(8, 9), (8, 38), (8, 84), (42, 8),
                             (68, 8), (92, 36), (92, 84), (58, 92)]):
        line('#876f53', 9+i*.2, (72, 71), tip, .24)
    # Two shores facing across the narrows. A pale fringe indicates the shoals.
    west = [(8, 18), (15, 24), (16, 32), (23, 36), (27, 34), (34, 35),
            (33, 43), (29, 46), (36, 50), (45, 49), (51, 52), (48, 57),
            (39, 56), (33, 60), (36, 63), (33, 68), (26, 67), (25, 73),
            (32, 77), (41, 75), (44, 79), (40, 84), (49, 87), (50, 92)]
    east = [(45, 8), (47, 14), (42, 21), (43, 26), (49, 27), (52, 23),
            (60, 25), (63, 38), (67, 44), (71, 43), (76, 36), (82, 44),
            (87, 46), (92, 52)]
    for coast, corner in [(west, (8, 92)), (east, (92, 8))]:
        path = [coast[0]]
        for (x, z), (u, v) in zip(coast, coast[1:]):
            path.extend([((x+u)/2 + rng.uniform(-1, 1), (z+v)/2 + rng.uniform(-1, 1)),
                         (u, v)])
        for start, end in zip(path, path[1:]):
            line('#b5b797', 11, start, end, 3.4)
            line(umber, 13, start, end, .52)
        fill('paper:#c5a971', 12, path + [corner])
    for x, z, size in [(49, 42, 1.8), (54, 39, .9), (58, 35, 1.1),
                       (48, 37, .45), (32, 27, .55), (52, 66, .9), (56, 72, .54)]:
        oval(umber, 14, x, z, size*1.2, size*1.95, -.6, n=7)
        oval(_FLAX, 15, x, z, size, size*1.7, -.6, n=7)
    for i in range(40):
        x, z = rng.choice([(18, 53), (24, 81), (79, 21)])
        oval(wash, 16+i*.1, x+rng.uniform(-8, 8), z+rng.uniform(-8, 8),
             rng.uniform(.3, 2.4), rng.uniform(.3, 1.1), -.5, n=8)
    # Keep the rose circular for both portrait and landscape sheets.
    rx, rz = min(w,h)/w, min(w,h)/h
    for i, (radius, mat) in enumerate([(12, umber), (11.4, _FLAX), (9.8, umber), (9.4, wash)]):
        oval(mat, 21+i, 72, 71, radius*rx, radius*rz, n=36)
    for i in range(8):
        theta = tau*i/8
        length = 16 if i % 2 == 0 else 8.7
        tip = (72+rx*length*sin(theta), 71+rz*length*cos(theta))
        ux, uz = 2.4*rx*cos(theta), -2.4*rz*sin(theta)
        fill(_WINE, 25+i*.2, [(72, 71), (72+ux, 71+uz), tip])
        fill(_MILK, 25+i*.2, [(72, 71), (72-ux, 71-uz), tip])
    oval(_CLAY, 27, 72, 71, rx*2, rz*2)
    for i, inset in enumerate([7, 8]):
        hi = 100-inset
        pts = [(inset, inset), (hi, inset), (hi, hi), (inset, hi)]
        for j in range(4):
            line(umber, 28+i+.1*j, pts[j-1], pts[j], .25+i*.28)
    b.finish()
    pin = min(.0065, .014*min(w, h))
    for x, z in [(5.8, 94), (94, 93.6), (6.4, 6)]:
        rod(b.xyz((x-50)*w/100, (z-50)*h/100, 0), b.xyz(*a.pt(4, x, z)),
            .45*pin, 'iron', n=8)
        ball(b.xyz((x-50)*w/100, (z-50)*h/100, .003 + pin*.55),
             (2*pin,)*3, 'brass', n=12)
