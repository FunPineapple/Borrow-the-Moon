"""Chandlery west light, no. 20. A sailmaker has stopped mid-seam.

Original analytic forms, patterns, metalwork and cloth made for Borrow
the Moon with the shared geometry primitives. No scans or imported art.
"""

from math import cos, sin, tau

from shapes import ball, box, lathe, mesh, middle, rod, wire


ENAMEL = "iron:#203139"
GILT = "brass:#c39553"
RED = "linen:#a24733"
DUCK = "linen:#325b63"
HEMP = "linen:#dfcca1"
CY = .677
TOP = -.226
WORK_X = .6


def _ring(x, y, z, ry, rz, r, mat):
    wire([(x, y + ry*cos(tau*i/40), z + rz*sin(tau*i/40))
          for i in range(40)], r, mat, closed=True)


def _spool(x, y, z, h, mat):
    lathe((x, y, z), [(h*r, h*t) for r, t in (
        (0, 0), (.34, 0), (.38, .04), (.37, .1), (.22, .15),
        (.22, .85), (.37, .9), (.38, .96), (.34, 1), (.1, 1),
        (.1, .87), (0, .87))], "ash")
    lathe((x, y, z), [(h*r, h*t) for r, t in (
        (0, .12), (.31, .12), (.34, .16), (.32, .3), (.33, .56),
        (.315, .85), (.29, .88), (0, .88))], mat)


def _wheel(x, z, r, metal):
    _ring(x, CY, z, r, r, .012, metal)
    _ring(x+.008, CY, z, r+.003, r+.003, .005, "pewter")
    for i in range(6):
        a = tau*i/6 + .39
        rod((x, CY, z), (x, CY+r*cos(a), z+r*sin(a)), .008, metal, .004)
    rod((x-.014, CY, z), (x+.019, CY, z), .028, metal, n=24)
    rod((x+.018, CY, z), (x+.028, CY, z), .018, GILT)


def _pads():
    # The sockets cross the floor line of the near layer. Seat them in
    # the base pass so the shadows stay attached to the floorboards.
    for x in (-.686, .004):
        box((x+WORK_X, CY, -.964), (.073, .302, .072), ENAMEL, .014)
        for s in (-1, 1):
            lathe((x+WORK_X, CY+s*.117, -.938),
                  [(0, 0), (.034, 0), (.032, .022), (.022, .036),
                   (.022, .058), (.025, .06), (.025, .064), (0, .064)], ENAMEL)


def _bench():
    # Cast standards and cross braces terminate inside the foot sockets.
    for x in (-.686, .004):
        for s in (-1, 1):
            wire([(x, CY+s*y, z) for y, z in
                  ((.117, -.899), (.112, -.852), (.064, -.59),
                   (.079, -.326), (.113, -.264))], .017, ENAMEL, smooth=True)
        box((x, CY, -.281), (.051, .278, .036), ENAMEL)
        for z, ry, rz in ((-.375, .073, .085), (-.565, .063, .102),
                          (-.775, .095, .108)):
            _ring(x, CY, z, ry, rz, .009, ENAMEL)
        rod((x, CY-.108, -.795), (x, CY+.108, -.795), .012, ENAMEL)
    rod((-.7, CY, -.795), (.019, CY, -.795), .014, "iron")
    rod((-.696, CY, -.55), (.02, CY, -.55), .013, ENAMEL)
    _wheel(-.073, -.55, .128, ENAMEL)
    rod((-.05, CY-.11, -.501), (-.05, CY-.082, -.808), .009, "iron")
    rod((-.084, CY-.11, -.501), (-.041, CY-.11, -.501), .014, "brass")
    for y in (CY-.09, CY+.09):
        rod((-.573, y, -.805), (-.046, y, -.805), .011, ENAMEL)
    for i in range(14):
        x = -.57 + i*.04
        rod((x, CY-.091, -.804), (x, CY+.091, -.804), .006, "iron")
    box((-.274, CY, TOP-.023), (1.164, .298, .046), "oak", .008)
    box((-.274, CY, TOP-.044), (1.13, .28, .013), "darkwood")
    box((-.274, .528, TOP-.016), (1.132, .003, .004), "ash", .0006)
    # Two belt slots in the oak, leather drive from flywheel to treadle.
    for s in (-1, 1):
        box((-.073, CY+s*.119, TOP), (.024, .042, .003), "iron")
        rod((-.073, CY+s*.102, .024), (-.073, CY+s*.138, -.55), .004, "leather")
    # Small drawer at the free end for needles and sailmaker's palms.
    box((.159, CY, -.345), (.236, .241, .153), "darkwood", .009)
    box((.159, .552, -.347), (.21, .021, .117), "oak", .009)
    rod((.159, .55, -.344), (.159, .515, -.344), .012, GILT)
    ball((.159, .518, -.344), (.044, .025, .044), GILT)


def _casting():
    # Ovoid cross-sections swept along the overarm, with a swelling throat
    # near the pillar. The side facing the glass bears two thin gilt lines.
    rings = [(-.555, .016, .018, .022), (-.538, .02, .046, .045),
             (-.495, .02, .046, .047), (-.464, .02, .038, .036),
             (-.414, .024, .034, .031), (-.326, .025, .038, .034),
             (-.29, .02, .044, .039), (-.25, .004, .055, .055),
             (-.226, -.009, .059, .07), (-.17, .003, .05, .055),
             (-.138, .024, .033, .031)]
    verts = [(x, CY+ry*cos(tau*i/24), z+rz*sin(tau*i/24))
             for x, z, ry, rz in rings for i in range(24)]
    faces = [(j+i, j+k, j+24+k, j+24+i)
             for j in range(0, len(verts)-24, 24) for i in range(24)
             for k in [(i+1) % 24]]
    faces.extend((tuple(reversed(range(24))), tuple(range(len(verts)-24, len(verts)))))
    mesh(verts, faces, ENAMEL, smooth=True)
    for s in (-1, 1):
        wire([(x, CY-ry*.927-.001, z+s*rz*.38)
              for x, z, ry, rz in rings[2:-2]], .00165, GILT, smooth=True)
    lathe((-.206, CY, -.204), [(0, 0), (.079, 0), (.078, .012), (.072, .019),
                              (.067, .032), (.056, .085), (.054, .125),
                              (.059, .175), (.056, .212), (.043, .234), (0, .241)],
          ENAMEL, n=32)
    for z, r in ((-.191, .074), (-.18, .07), (-.084, .055)):
        rod((-.206, CY, z), (-.206, CY, z+.003), r, GILT, n=32)
    rod((-.206, .626, -.033), (-.206, .615, -.033), .029, GILT, n=24)
    rod((-.206, .616, -.033), (-.206, .613, -.033), .022, "copper", n=24)
    for s in (-1, 1):
        wire([(-.206+s*x, .611, -.033+z) for x, z in
              ((0, -.016), (.012, -.003), (.012, .006), (.003, .011), (0, .016))],
             .0017, GILT, smooth=True)
    # Needle head, tension discs, presser bar and foot.
    lathe((-.516, CY, -.117), [(0, 0), (.03, 0), (.033, .006), (.033, .015),
                              (.039, .023), (.043, .102), (.05, .129), (.048, .15),
                              (.039, .172), (.025, .181), (0, .182)], ENAMEL)
    rod((-.516, CY, -.112), (-.516, CY, -.107), .035, GILT, n=24)
    ball((-.546, .651, -.037), (.041, .025, .132), "pewter", (0, -.06, .41))
    for y, r in ((.634, .021), (.629, .022), (.624, .012)):
        rod((-.495, y+.011, -.029), (-.495, y, -.029), r, GILT)
    rod((-.517, CY, -.16), (-.517, CY, .084), .006, "steel")
    rod((-.534, CY+.017, -.2), (-.534, CY+.017, -.11), .007, "steel")
    box((-.528, CY, -.198), (.024, .043, .005), "pewter")
    box((-.511, .682, -.198), (.012, .027, .005), "pewter")
    rod((-.507, CY-.017, -.2), (-.507, CY-.017, -.146), .0018, "steel")
    rod((-.517, CY, -.153), (-.507, CY-.017, -.153), .006, "iron")
    # Recessed metal bed and an exposed wheel at the operator's right.
    box((-.369, CY, -.216), (.526, .205, .023), ENAMEL, .011)
    box((-.526, CY, -.204), (.099, .148, .003), "pewter")
    box((-.369, .575, -.213), (.492, .002, .004), GILT)
    rod((-.161, CY, .024), (-.054, CY, .024), .018, "steel")
    _wheel(-.073, .024, .094, ENAMEL)
    rod((-.073, CY-.085, .057), (-.019, CY-.085, .057), .009, GILT)
    ball((-.011, CY-.085, .057), (.056, .025, .025), "darkwood")
    _spool(-.276, CY, .058, .092, RED)
    rod((-.276, CY, .049), (-.276, CY, .164), .004, "steel")
    wire([(-.254, .657, .114), (-.438, .652, .079), (-.501, .627, -.019),
          (-.49, .621, -.045), (-.502, .653, -.159), (-.507, .66, -.201),
          (-.51, .676, -.201), (-.512, .694, -.201)],
         .0012, "rope:#c36b41")
    rod((-.436, .667, .048), (-.438, .652, .082), .003, GILT)


def _canvas():
    # The corner patch narrows under the presser. The loose edge is biased
    # to one side, the folds drawing together as it passes under the head.
    rows = ((.824, -.224, 0), (.781, -.224, 0), (.676, -.224, 0),
            (.573, -.224, 0), (.537, -.224, 0), (.511, -.23, .04),
            (.502, -.258, .14), (.508, -.338, .46), (.516, -.43, .79),
            (.526, -.487, .96), (.528, -.501, 1))

    def surface(u, j):
        y, z, k = rows[j]
        x = -.834 + .376*u + k*(.052*u-.076)
        ripple = (.5+.5*sin(19*u+2.5*k))**2 + .35*cos(33*u-2*k)
        if j < 5:
            # Rise over the lip of the steel bed and settle back onto oak.
            lift = max(0, min(1, (x+.68)/.046)) if j in (1, 2, 3) else 0
            return (x, y, z + .023*lift + .009*max(0, ripple)*(1-u))
        return (x, y+(.01+.034*k)*ripple, z+k*k*(.049*sin(4*u-2.8)-.081*(1-u)))

    for a, b, mat in ((0, .77, DUCK), (.77, .8, HEMP), (.8, .835, DUCK),
                      (.835, .89, HEMP), (.89, 1, DUCK)):
        n = max(2, round(44*(b-a)))
        mesh([surface(a+(b-a)*i/n, j) for j in range(len(rows)) for i in range(n+1)],
             [(k, k+n+1, k+n+2, k+1) for j in range(len(rows)-1)
              for k in range(j*(n+1), j*(n+1)+n)], mat, smooth=True)
    wire([surface(1, j) for j in range(len(rows))], .0025, HEMP)
    wire([surface(i/48, len(rows)-1) for i in range(49)], .0045, "rope")
    for u in (.066, .933):
        x, y, z = surface(u, len(rows)-2)
        rod((x, y-.003, z), (x, y-.01, z), .011, GILT)
        rod((x, y-.008, z), (x, y-.012, z), .006, ENAMEL)


def _shears():
    # Hanging along the return wall, with one elongated finger bow.
    box((-.976, .852, .198), (.048, .918, .092), "oak", .007)
    for y in (.523, .687, .876, 1.155):
        rod((-.956, y, .192), (-.887, y, .211), .013, "ash", .01)
        ball((-.882, y, .212), (.019, .028, .028), "brass")
    _ring(-.918, 1.155, .159, .041, .055, .009, "brass")
    _ring(-.921, 1.057, .138, .047, .073, .011, "brass")
    for s, y in ((-1, 1.076), (1, 1.139)):
        x = -.918+s*.005
        wire([(x, y, .079+s*.026), (x, 1.112+s*.023, .05),
              (x, 1.111, .004)], .011, "brass", smooth=True)
        blade = [(x, 1.112+s*.016, .026), (x, 1.112+s*.018, -.011),
                 (x, 1.098+s*.028, -.245), (x, 1.091-s*.018, -.092),
                 (x, 1.104-s*.013, .01)]
        mesh(blade, [(0, 1, 2, 3, 4)], "steel")
        wire(blade[1:3], .0023, "pewter")
    rod((-.93, 1.111, .004), (-.898, 1.111, .004), .016, "brass")
    # Several lengths of binding tape looped over pegs, cut ends at angles.
    for y, length, mat, skew in ((.523, .75, RED, .063), (.687, .461, DUCK, -.025),
                                 (.876, .63, HEMP, -.037)):
        for side in (-1, 1):
            points = []
            for i in range(16):
                t = i/15
                x = -.92+.016*sin(t*8) + .004*side
                cy = y + skew*t + side*(.014+.028*t)
                z = .221-(length+.065*side)*t
                for j in (-1, 1):
                    points.append((x+j*.018, cy+j*.009*sin(t*6), z+.009*j*t))
            mesh(points, [(k, k+1, k+3, k+2) for k in range(0, 30, 2)], mat, True)
        rod((-.938, y, .204), (-.902, y, .204), .017, mat)


def _pattern():
    # A half-scale seam pattern pinned over a painted cutting board.
    box((-.281, 1.471, -.011), (1.214, .042, 1.258), "paint:#365459", .009)
    for z in (-.638, .616):
        box((-.281, 1.445, z), (1.24, .041, .033), "ash")
    for x in (-.878, .316):
        box((x, 1.444, -.011), (.031, .041, 1.23), "endwood")
    outline = [(-.828, -.392), (-.675, -.431), (-.49, -.451), (-.28, -.456),
               (-.027, -.421), (.169, -.374), (.118, -.279), (-.074, .019),
               (-.253, .268), (-.486, .544), (-.677, .511), (-.733, .277),
               (-.816, -.124)]
    mesh([(x, 1.446, z) for x, z in outline], [tuple(range(len(outline)))], "paper")
    for x, z in (outline[0], outline[5], outline[9], outline[10]):
        ball((x+.01 if x<-.59 else x-.012, 1.442, z-.014 if z>0 else z+.015),
             (.019, .011, .019), "copper")
    for z, a, b in ((.23, -.718, -.23), (.01, -.777, -.071), (-.207, -.814, .069)):
        wire([(a, 1.444, z), (.5*(a+b), 1.444, z-.032), (b, 1.444, z-.01)],
             .0028, "flat:#875945", smooth=True)
    for d in (0, .019):
        wire([(-.489+d, 1.444, .506), (-.24+d, 1.444, .195),
              (.101+d, 1.444, -.359)], .0023, "flat:#935744", smooth=True)
    wire([(-.31, 1.448, .539), (.208, 1.448, -.13), (.206, 1.448, .545),
          (-.31, 1.448, .539)], .0034, "chalk")
    # Radius construction and station marks for the clew reinforcement.
    for r in (.152, .184):
        wire([(.206-r*cos(i*.064), 1.448, .545-r*sin(i*.064))
              for i in range(26)], .0023, "chalk")
    for i in range(8):
        z = .526-.08*i
        wire([(.19, 1.448, z), (.22, 1.448, z)], .0025, "chalk")


def _offcuts():
    # Pattern slips held up for reference with a pair of swatches.
    box((.982, .93, .335), (.036, .743, .073), "oak", .006)
    for x, y, w, h, slant, mat in (
            (.956, 1.087, .315, .49, -.066, "paper:#caac71"),
            (.936, .858, .302, .401, .034, "paper"),
            (.921, .699, .135, .231, -.015, RED),
            (.918, .624, .087, .172, .022, DUCK)):
        def at(u, t):
            return (x+.038*t-.085*t**4+.005*u*t,
                    y+u*w+slant*t, .35-h*t-.022*u+t**3*.019*u)
        mesh([at(u, i/12) for i in range(13) for u in (-.5, .5)],
             [(k, k+2, k+3, k+1) for k in range(0, 24, 2)], mat, True)
        if mat.startswith("paper"):
            for t in (.19, .26, .33, .55, .62):
                a, b, c = at(-.38, t)
                rod((a-.002, b, c), (a-.001, b+w*(.55+.17*cos(27*t)), c-.01),
                    .0035, "flat:#66432e")
        rod((.97, y, .333), (x-.004, y, .333), .004, "iron")
        ball((x-.004, y, .333), (.013, .022, .022), "brass")


def _stores():
    from furniture import shelf

    shelf((.637, 1.482, .392), .532, .243)
    for i, (h, mat) in enumerate(((.157, DUCK), (.17, HEMP), (.188, RED))):
        _spool(.461+.155*i, 1.357, .392, h, mat)
    # Floor-standing bolts corralled by a timber bin.
    box((.634, 1.299, -.731), (.564, .303, .538), "endwood")
    for z in (-.935, -.483):
        box((.634, 1.144, z), (.577, .022, .043), "oak")
    for x, y, r, h, mat in ((.431, 1.326, .074, .704, RED),
                            (.626, 1.279, .116, .495, HEMP),
                            (.817, 1.32, .079, .585, DUCK)):
        z = -.462+h
        rod((x, y, -.465), (x, y, z), r, mat, n=32)
        rod((x, y, z), (x, y, z+.026), r*.37, "ash")
        rod((x, y, z+.025), (x, y, z+.027), r*.27, "darkwood")
        rod((x, y, z-.222), (x, y, z-.181), r+.004, "leather", n=32)
        box((x, y-r-.005, z-.201), (.046, .008, .031), GILT)
        box((x, y-r-.01, z-.201), (.03, .004, .02), "leather")


def _workstation():
    with middle():
        _bench()
        _casting()
        _canvas()
        for x, y, h, mat in ((.11, .737, .17, HEMP), (.239, .72, .134, RED),
                              (.193, .592, .098, DUCK)):
            _spool(x, y, TOP, h, mat)


def _place(make, dx):
    """Position the new assembly, including absolute-coordinate meshes."""
    import bpy
    objects = bpy.context.collection.objects
    previous = set(objects)
    make()
    for obj in objects:
        if obj not in previous:
            obj.location.x += dx


def build():
    # The near sightline sweeps across the needle at x=.083 on desktop
    # and over the overarm, pillar and wheel at x=.32 to .53 on touch.
    _place(_pattern, .561)
    _shears()
    _offcuts()
    _place(_stores, -1.257)
    _pads()
    _place(_workstation, WORK_X)
