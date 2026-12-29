"""Borrow the Moon • original counter linens, drying cloth and belayed line.

All forms are drawn here in metres from folds, bends and a rope centreline.
Bounds from p, including hardware, for placing the pieces in the room:
    drape    x ±.5w, y −.045..d, z −drop..+.006
    hanging  across ±.55w, inward 0.. .10, down 0..h
    coil     across ±1.03r, inward 0.. .80r, down 0..3.15r
"""

from math import cos, pi, sin, tau
from random import Random

from mathutils import Vector
from pigments import material
from shapes import ball, mesh, rod, wire


def _frame(p, wall, scale=1.0):
    """Handed local axes along the wall, into the room, towards the floor."""
    x, y, z = p
    a, b = {'back': (1, 0), 'left': (0, 1), 'right': (0, -1)}[wall]

    def point(u, n, v):
        return x + scale*(a*u + b*n), y + scale*(b*u - a*n), z - scale*v

    return point


def _creases(w, rng):
    folds = min(5.4, max(1.65, w/.132)) + rng.uniform(-.16, .16)
    phase = rng.random()*tau
    bias = rng.uniform(-.56, .56)

    def ripple(u, t):
        # Gather the ridges into pairs. Narrow valleys open out near the hem.
        f = tau*folds*u + phase + .55*sin(tau*u + .83*t) + bias*t
        return (.65*sin(f) + .21*sin(2*f + .93 + t)
                + .14*cos(.53*f - .38*t + phase))

    return ripple


def _skirt(w, length):
    # Extra courses in the woven border, two stripes and a folded-under lip.
    band = min(.18, .091*w/length, .048/length)
    return ([(1-band)*i/14 for i in range(1, 14)]
            + [1-band*t for t in (1, .89, .62, .45, .36, .12, .04, 0)])


def _cloth(rows, mat, thread, rng):
    # Woven stripes share the cloth surface and its normals all the way round
    # a fold. Only the rolled perimeter has thickness at this viewing distance.
    cols, last = len(rows[0]), len(rows)-1
    faces = [(i, i+cols, i+cols+1, i+1)
             for j in range(last) for i in range(j*cols, j*cols+cols-1)]
    obj = mesh([p for row in rows for p in row], faces, mat, smooth=True)
    accent = ('linen:#c5a877' if mat != 'linen'
              else rng.choice(('linen:#55716c', 'linen:#985746')))
    obj.data.materials.append(material(accent))
    for j in (last-6, last-4):
        for i in range(j*(cols-1), (j+1)*(cols-1)):
            obj.data.polygons[i].material_index = 1
    perimeter = (rows[0] + [row[-1] for row in rows[1:-1]]
                 + rows[-1][::-1] + [row[0] for row in rows[-2:0:-1]])
    wire(perimeter, thread, mat, closed=True)
    return obj


def drape(p, w, d, drop, mat='linen', seed=1):
    """Runner on a counter. The upper surface rests at its front edge p."""
    point = _frame(p, 'back')
    rng = Random(seed)
    ripple = _creases(w, rng)
    cant = rng.uniform(-.021, .021)
    rim = min(.00092, .003*w, .005*d, .005*drop)
    bend = min(.008, .028*w, .12*drop)
    loft = min(.034, .106*w, .18*drop)
    us = [i/48 for i in range(49)]
    rows = []

    def top(u, t):
        x = (u-.5)*(w-2.4*rim)
        relief = rim*(1.68 + (.29 + .75*t**4)*ripple(u, 0))
        return point(x, -(d-1.2*rim)*(1-t), -relief)

    for i in range(8):
        rows.append([top(u, i/7) for u in us])

    def turn(u, a):
        x = (u-.5)*(w-2.4*rim)
        return point(x, bend*sin(a), bend*(1-cos(a)) - rim*(1.68 + 1.04*ripple(u, 0)))

    for i in range(1, 6):
        rows.append([turn(u, pi*i/10) for u in us])

    def fall(u, t):
        q = ripple(u, t)
        x = (u-.5)*(w-2.4*rim)*(1-.034*t) + w*cant*.5*t*t
        n = bend + loft*t*t*(2-t)*(.49 + .47*q)
        start = bend - rim*(1.68 + 1.04*ripple(u, 0))
        hem = drop*(.953 + cant*(2*u-1) + .018*q)
        return point(x, n, start + t*(hem-start))

    for t in _skirt(w, drop):
        rows.append([fall(u, t) for u in us])
    return _cloth(rows, mat, rim, rng)


def hanging(p, w, h, mat='linen', seed=1, wall='back'):
    """Cloth doubled over a turned rail with the short return towards the wall."""
    point = _frame(p, wall)
    rng = Random(seed)
    ripple = _creases(w, rng)
    cant = rng.uniform(-.032, .032)
    s = min(.10, .32*w, .25*h)
    n, b = .40*s, .15*s
    for side in (-1, 1):
        x = side*.456*w
        rod(point(x, 0, b), point(x, .035*s, b), .11*s, 'iron', bevel=.005*s)
        rod(point(x, .03*s, b), point(x, n, b), .052*s, 'iron', bevel=.004*s)
        ball(point(side*.508*w, n, b), (.23*s, .23*s, .23*s), 'oak')
    rod(point(-.508*w, n, b), point(.508*w, n, b), .078*s, 'oak')

    us = [i/48 for i in range(49)]
    rows = []

    def radius(u):
        return s*(.103 + .022*ripple(u, 0))

    for t in (1, .72, .39, .14, 0):
        rows.append([point(.795*w*(u-.5), n-radius(u) - t*s*(.08+.07*ripple(u, t)),
                           b + t*h*(.14 + .018*ripple(u, t))) for u in us])
    for i in range(1, 10):
        a = pi*(1-i/9)
        rows.append([point(.795*w*(u-.5), n + radius(u)*cos(a), b - radius(u)*sin(a))
                     for u in us])

    def fall(u, t):
        q = ripple(u, t)
        fan = t*(2-t)
        x = w*((u-.5)*(.795 + .156*fan) + .5*cant*t)
        depth = n + radius(u) + s*fan*(.093 + .28*q + .041*sin(pi*u))
        hem = h*(.942 + cant*(2*u-1) + .018*q)
        return point(x, depth, b + t*(hem-b))

    for t in _skirt(w, h):
        rows.append([fall(u, t) for u in us])
    return _cloth(rows, mat, .009*s, rng)


def _laid_line(path, point, mat):
    """Three softly raised strands rotate along a single swept cross section."""
    verts, faces = [], []
    depth = Vector((0, 1, 0))
    length = 0
    sides = 12
    for i, centre in enumerate(path):
        if i:
            length += (centre-path[i-1]).length
        tangent = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
        side = tangent.cross(depth).normalized()
        front = tangent.cross(side)
        for j in range(sides):
            a = tau*j/sides
            radius = .051 + .0048*cos(3*a - tau*length/.221)
            verts.append(point(*(centre + radius*(cos(a)*side + sin(a)*front))))
            if i:
                k = (i-1)*sides
                l, m = k+j, k+(j+1)%sides
                faces.append((l, m, m+sides, l+sides))
    faces.extend([tuple(reversed(range(sides))), tuple(range(len(verts)-sides, len(verts)))])
    return mesh(verts, faces, mat, smooth=True)


def coil(p, r, mat='rope', seed=1, wall='back'):
    """Four unequal bights, wound continuously frontwards over a capped peg."""
    point = _frame(p, wall, r)
    rng = Random(seed)
    rod(point(0, 0, .195), point(0, .043, .195), .166*r, 'iron', bevel=.009*r)
    rod(point(0, .035, .195), point(0, .72, .195), .076*r, 'oak', bevel=.005*r)
    ball(point(0, .719, .195), (.155*r, .155*r, .22*r), 'brass')
    path = [Vector((-.29, .11, 1.47))]

    def bend(a, b, end, count):
        start, a, b, end = path[-1], Vector(a), Vector(b), Vector(end)
        for j in range(1, count+1):
            t, q = j/count, 1-j/count
            path.append(q**3*start + 3*t*q*q*a + 3*t*t*q*b + t**3*end)

    bend((-.39, .115, 1.14), (-.113, .13, .936), (-.113, .13, .64), 17)
    for i in range(5):
        n = .13 + i*.121
        bend((-.113, n, .48), (-.134, n, .29), (-.134, n, .195), 9)
        for j in range(1, 15):
            a = pi*j/14
            path.append(Vector((-.134*cos(a), n, .195-.134*sin(a))))
        bend((.134, n, .29), (.113, n, .48), (.113, n, .64), 9)
        if i == 4:
            break
        width = (.88, .934, .747, .641)[i] + rng.uniform(-.018, .018)
        bottom = (2.87, 3.02, 2.912, 2.707)[i] + rng.uniform(-.046, .046)
        drift = rng.uniform(-.063, .063)
        high = 2.04 + rng.uniform(-.115, .115)
        bend((.113, n, 1.087), (width, n+.015, 1.318),
             (width, n+.025, high), 36)
        bend((width, n+.037, high+.565), (drift+.57*width, n+.05, bottom),
             (drift, n+.061, bottom), 32)
        bend((drift-.57*width, n+.07, bottom), (-width, n+.085, 2.64),
             (-width, n+.093, 2.047), 32)
        bend((-width, n+.104, 1.362), (-.113, n+.121, 1.11),
             (-.113, n+.121, .64), 36)

    # The working end is shorter than a full turn and hangs inside the bow.
    bend((.113, .614, 1.081), (.476, .661, 1.28), (.43, .652, 1.78), 26)
    bend((.401, .65, 2.05), (.317, .625, 2.158), (.357, .59, 2.30), 12)
    # A few snug turns of smaller stuff bind the ten legs together.
    binding = []
    for turn in range(3):
        for cx, start in ((.111, 0), (-.111, pi)):
            for j in range(10):
                a = start + pi*j/9
                binding.append(point(cx+.088*sin(a), (.614 if a < pi/2 or a > 1.5*pi else .13)
                                     + .088*cos(a), .435+.066*(turn+a/tau)))
    wire(binding, .033*r, 'rope:#986d44')
    return _laid_line(path, point, mat)
