"""Potting parlour with a rose-veined begonia and a vase of cut asters.

Original forms for Borrow the Moon. Leaves, seed discs, ray florets and
slip-trailed clay pots are designed here from curves and mesh sections.
All other pieces use the project’s own household kit.
"""

from math import cos, pi, sin, tau
from random import Random

from mathutils import Vector

from drapery import drape, hanging
from furniture import shelf, table
from shapes import ball, box, lathe, mesh, middle, rod, wire
from vessels import vessel


_FRONT = Vector((0, -1, 0))
_UP = Vector((0, 0, 1))
_POT = 'glaze:#aa5538'
_SLIP = 'glaze:#ebc68d'
_STEM = 'leaf:#64713c'
_LEAVES = ('leaf:#3a5e44', 'leaf:#5f763d', 'leaf:#355740',
           'leaf:#68804d', 'leaf:#526d49', 'leaf:#314938')
_FLOWERS = (('leaf:#c96344', 'leaf:#e68a5b'),
            ('leaf:#e0bf90', 'leaf:#f5e5c6'),
            ('leaf:#91352e', 'leaf:#b94432'))


def _leaf(a, b, breadth, arch, roll, pigment, ribs=False):
    """Fold a blade around its midrib. Breadth is the nominal half-width."""
    a, b = Vector(a), Vector(b)
    cross = (b-a).cross(_FRONT).normalized()
    side = cross*cos(roll) + _FRONT*sin(roll)
    normal = _FRONT*cos(roll) - cross*sin(roll)

    def sample(t, s):
        swell = sin(pi*t)
        profile = swell**(.61 if ribs else .81)
        if ribs:
            # Rounded unequal lobes at the foot, running to a fine point.
            profile *= (1.54 - 1.12*t) * (1 + .15*s)
        radius = breadth * (.018 + profile) * (1+.04*sin(31*t+3*s))
        p = a.lerp(b, t) + _UP * (arch*swell)
        p += side * (s*radius + .19*breadth*sin(4.2*t)*swell)
        crease = .20*abs(s) + .07*sin(14*t+2*s)*s*s
        return p + normal*(.37*breadth*swell - crease*radius)

    rows, cols = (18, 6) if ribs else (9, 4)
    verts = [tuple(sample(i/rows, 2*j/cols-1)) for i in range(rows+1)
             for j in range(cols+1)]
    faces = [(k, k+1, k+cols+2, k+cols+1) for i in range(rows)
             for j in range(cols) for k in [i*(cols+1)+j]]
    mesh(verts, faces, pigment, smooth=True)
    if ribs:
        wire([sample(i/rows, 0) for i in range(rows+1)], .0013, 'leaf:#b48770')
        for sign in (-1, 1):
            for t in (.145, .33, .53):
                wire([sample(t+j*.034, sign*j*.124) for j in range(8)],
                     .00068, 'leaf:#a59062')


def _flower(p, normal, r, dye, rng):
    """Two overlapping, cupped whorls around an amber dome of florets."""
    p, normal = Vector(p), Vector(normal).normalized()
    u = _UP.cross(normal).normalized()
    v = normal.cross(u)
    ball(p-.08*r*normal, (1.02*r, .45*r, .84*r), 'leaf:#55643a', n=10)
    for layer, mat in enumerate(_FLOWERS[dye]):
        pts, faces = [], []
        count = (14, 11)[layer]
        for i in range(count):
            phi = (i+rng.uniform(-.09, .09))*tau/count+.20*layer
            axis = u*cos(phi)+v*sin(phi)
            side = v*cos(phi)-u*sin(phi)
            length = rng.uniform(.90, 1.06) * (1-.15*layer)
            lift = rng.uniform(-.18, .08) + layer*.19
            start = len(pts)
            for j in range(8):
                t = j/7
                wide = .015+.176*sin(pi*t)**.50*(.66+.77*t)
                for k in range(5):
                    s = k/2-1
                    x = .136+(length-.136)*t
                    d = .024+.049*layer+.062*s*s*sin(pi*t)+lift*t*t
                    pt = p + r*(axis*x+side*wide*s+normal*d)
                    pts.append(tuple(pt))
                    if j and k:
                        a = start+5*j+k
                        faces.append((a-6, a-1, a, a-5))
        mesh(pts, faces, mat, smooth=True)
    rod(p, p+r*.193*normal, r*.26, 'leaf:#ad571e', r2=.21*r, n=18)
    # Seed tips spiral over the centre. Add all 34 to a single mesh.
    pts, faces = [], []
    for i in range(34):
        angle = 2.399963*i
        rho = (i/34)**.5
        root = p + r*(.19*normal+.197*rho*(u*cos(angle)+v*sin(angle)))
        apex = root + r*(.092-.050*rho*rho)*normal
        j = len(pts)
        pts.extend(tuple(root+r*.038*w) for w in (u, v, -u, -v))
        pts.append(tuple(apex))
        faces.extend((j+k, j+(k+1)%4, j+4) for k in range(4))
    mesh(pts, faces, 'leaf:#edac33')


def _sprig(p, h):
    """Cream slip piped directly around the curved surface of the pot."""
    x, y, z = p

    def point(angle, t):
        r = h*(.402+.182*t)
        return x+r*sin(angle), y-r*cos(angle), z+h*t

    def vine(u):
        return .455+.062*sin(4*u)

    wire([point(j*.052, vine(j*.052)) for j in range(-29, 30)], .010*h, _SLIP)
    for i in range(-6, 6):
        t = .229*i
        sign = 1 if i % 2 else -1
        points = []
        for j in range(11):
            v = j/10
            centre = vine(t) + sign*.163*v
            width = .075*sin(pi*v)+.003
            for side in (-1, 1):
                points.append(point(t+.231*v+side*width, centre))
        pattern = [(j, j+1, j+3, j+2) for j in range(0, 20, 2)]
        mesh(points, pattern if sign > 0 else [q[::-1] for q in pattern], _SLIP)


def _pot(p, h, finish, plant=False):
    x, y, z = p
    profile = ((0, 0), (.351, 0), (.374, .017), (.380, .046),
               (.380, .081), (.4142, .10), (.5416, .80), (.571, .802),
               (.586, .831), (.592, .962), (.576, .991), (.559, 1),
               (.511, .999), (.499, .982), (.500, .824), (.373, .145),
               (.356, .106), (0, .10))
    lathe(p, [(h*r, h*t) for r, t in profile], finish, n=40)
    for t, radius, line, mat in ((.166, .431, .006, 'pottery:#955035'),
                                 (.854, .586, .010, _SLIP),
                                 (.934, .591, .006, 'pottery:#824732')):
        wire([(x+h*radius*cos(i*tau/48), y+h*radius*sin(i*tau/48), z+t*h)
              for i in range(48)], line*h, mat, closed=True)
    if plant:
        _sprig(p, h)
        ball((x, y, z+.847*h), (h, h, .13*h), 'flat:#392a22', n=32)


def _begonia():
    _pot((-.107, .669, -.184), .169, _POT, True)
    # Centre and end of each blade. Tall stems at the back, the pink
    # vein of a low, overhanging leaf turned towards the window.
    leaves = (
        ((-.120, .712, .126), (-.164, .701, .298), .049, .009, -.48),
        ((-.065, .714, .105), ( .030, .711, .244), .051, .018, .42),
        ((-.186, .699, .114), (-.295, .704, .203), .048, .033, .35),
        ((-.220, .638, .062), (-.361, .624, .033), .046, .041, -.51),
        ((-.047, .655, .096), ( .058, .650, .122), .043, .026, -.77),
        ((-.184, .598, .056), (-.288, .583, -.035), .047, .029, .61),
        ((-.161, .633, .098), (-.209, .616, .222), .038, .006, .05),
        ((-.063, .592, .043), ( .031, .573, -.023), .036, .026, -.25),
        ((-.115, .601, .058), (-.082, .560, .157), .042, .012, -.33),
        ((-.134, .592, .024), (-.155, .540, -.065), .036, .004, -.41),
    )
    for i, (a, b, w, lift, spin) in enumerate(leaves):
        soil = Vector((-.107+.025*sin(i*2.4), .669+.029*cos(i*2.4), -.038))
        knee = soil.lerp(Vector(a), .48) + Vector((.009*cos(7*i), 0, .018))
        wire([soil, knee, a], .0034, 'leaf:#874931', smooth=True)
        _leaf(a, b, w, lift, spin, _LEAVES[i % 6], ribs=True)


def _bouquet(rng):
    vase = (.112, .689, -.184)
    vessel(vase, 'vase', .207, mat='glaze:#69948a')
    # Each stem passes through the narrowest part of the pulled neck,
    # then fans out in a slightly different direction over the lip.
    heads = (
        ((.092, .744, .273), (-.31, -.78, .78), .045, 0),
        ((.228, .705, .248), (.63, -.78, .47), .039, 1),
        ((.055, .664, .190), (-.54, -.85, .25), .044, 2),
        ((.158, .648, .205), (.24, -.93, .32), .058, 0),
        ((.217, .666, .116), (.41, -.84, .44), .048, 2),
        ((.107, .599, .128), (-.12, -.96, .18), .052, 1),
    )
    for i, (position, normal, r, dye) in enumerate(heads):
        head = Vector(position)
        stem = Vector((vase[0]+.008*cos(i), vase[1]+.008*sin(i), .020))
        node = stem.lerp(head, .38)
        node.z += .009
        wire([stem-.052*_UP, stem, node, head], .0026, _STEM, smooth=True)
        side = -1 if i in (0, 2, 5) else 1
        tip = node + Vector((side*rng.uniform(.045, .078),
                             rng.uniform(-.032, .03), rng.uniform(-.025, .061)))
        _leaf(node, tip, .016, .015, -.52+1.04*(i%2), _LEAVES[i])
        _flower(head, normal, r, dye, rng)


def _snips(rng):
    # A short cutting landed beside the brass-handled shears.
    drape((.430, .543, -.184), .311, .251, .307, 'linen:#c5b89b', seed=65)
    for side in (-1, 1):
        def at(x, y):
            return .450+x+.165*y*side, .668-.165*x+side*y, -.174+.0017*side
        wire([at(.068+.042*cos(tau*i/24), .032+.021*sin(tau*i/24))
              for i in range(24)], .006, 'brass', closed=True)
        wire([at(.034, .021), at(.021, .012), at(0, 0)], .006, 'brass')
        rod(at(.004, .002), at(-.109, -.014), .008, 'steel', r2=.001)
    rod((.450, .668, -.181), (.450, .668, -.161), .006, 'copper')
    wire([(.194, .756, -.181), (.223, .702, -.181), (.244, .607, -.174)],
         .0027, _STEM, smooth=True)
    _flower((.244, .607, -.172), (.06, -.22, .967), .037, 0, rng)


def _harvest(x, length, count, phase, rng):
    # Drying upside down. Each stalk bends from a compact hitch to its
    # own loose spray of grey-green leaves and faded golden flower heads.
    knot = Vector((x, 1.337, .631))
    wire([(x, 1.380, .707), (x, 1.323, .736), knot,
          (x-.017, 1.338, .605)], .005, 'rope', smooth=True)
    for i in range(count):
        a = phase+i*2.39996
        reach = .027 + .095*(i/count)**.62
        tip = knot + Vector((reach*cos(a), .67*reach*sin(a),
                             -length*rng.uniform(.73, 1)))
        top = knot + Vector((.032*cos(a), .028*sin(a), rng.uniform(.04, .081)))
        wire([top, knot, tip], .0031, 'leaf:#7c6839')
        for j in range(5):
            node = knot.lerp(tip, .25+.137*j)
            t = a+j*2.4
            end = node + Vector((.064*cos(t), .053*sin(t), -.095))
            _leaf(node, end, .012, -.018, .48*sin(t), 'leaf:#647054')
        for j in range(3):
            pos = tip + Vector((.015*cos(a+2*j), .016*sin(a+2*j), -.011*j))
            rod(tip+.032*_UP, pos, .0022, _STEM)
            ball(pos, (.024, .021, .032), 'leaf:#bc7738' if j else 'leaf:#d0a052',
                 rot=(.27*cos(a), .44*sin(a), a), n=10)
    for j in range(4):
        wire([(x+.023*cos(tau*i/16), 1.337+.021*sin(tau*i/16), .620+.008*j)
              for i in range(16)], .005, 'rope', closed=True)


def _back(rng):
    # Keep sunlit plaster in the gap between the plate shelf and the
    # drying rail. It silhouettes the flower stems through the sash.
    hanging((.999, .702, .574), .525, 1.032, 'linen:#d6c9b1', seed=14, wall='right')
    shelf((-.565, 1.499, .016), .620, .255, 'oak')
    vessel((-.721, 1.370, .016), 'jug', .320, 'glaze:#7d9286', spin=-.2)
    _pot((-.415, 1.372, .016), .183, 'pottery:#a96147')
    rod((.215, 1.361, .715), (.848, 1.361, .715), .018, 'oak')
    for x in (.254, .814):
        rod((x, 1.361, .715), (x, 1.499, .715), .015, 'brass')
        rod((x, 1.475, .715), (x, 1.500, .715), .041, 'darkwood')
    _harvest(.373, .369, 6, .645, rng)
    _harvest(.666, .462, 8, -.82, rng)


def build():
    rng = Random(1465)
    _back(rng)
    # The potter's table has short runners underneath the turned feet.
    foot_spacing = .780-1.42*.094*.274
    for x in (-.043-foot_spacing, -.043+foot_spacing):
        box((x, .680, -.958), (.088, .296, .084), 'darkwood', .006)
    with middle():
        table((-.043, .680, -.916), 1.56, .274, .732, 'oak:#996239')
        _begonia()
        _bouquet(rng)
        _snips(rng)
        _pot((-.446, .682, -.184), .134, 'pottery:#a96147')
        _pot((-.446, .682, -.128), .134, 'pottery:#ae6443')
        vessel((-.655, .685, -.184), 'bottle', .317, mat='glass:#466059')
