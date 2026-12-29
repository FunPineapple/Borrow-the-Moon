"""The maritime clerk's library, upper light on the quay.

Original room, imaginary coastlines and instrument profiles drawn here for
Borrow the Moon. All objects use the project’s own procedural geometry and
pigments. No source imagery, fonts or external models.
"""

from math import cos, pi, sin, tau

from gallery import chart
from shapes import ball, box, lathe, mesh, middle, rod, wire
from vessels import book, stack


_GILT = "brass:#b38445"
_BRONZE = "brass:#755032"
_EBONY = "darkwood:#352322"
_OXBLOOD = "leather:#85382a"
_WALNUT = "oak:#72422d"
_DESK = -.246


def _island(project, centre, coast, mat):
    # Fan a little spherical patch from its inland point, adding enough
    # radial and perimeter samples that no chords sink into the sea.
    border = []
    for (u, v), (a, b) in zip(coast, coast[1:] + coast[:1]):
        for t in (0, .333, .667):
            border.append((u + t * (a - u), v + t * (b - v)))
    x, y = centre
    verts, faces = [project(x, y)], []
    n = len(border)
    for step in range(8):
        r = (step + 1) / 8
        for j, (u, v) in enumerate(border):
            verts.append(project(x + r * (u - x), y + r * (v - y)))
            a, b = 1 + step * n + j, 1 + step * n + (j + 1) % n
            faces.append((a - n, a, b, b - n) if step else (0, a, b))
    mesh(verts, faces, mat, smooth=True)


def _globe():
    # A turned plinth carries the meridian. The axis lies in the plane
    # of that ring, tilted towards the upper right of the window.
    x, y = -.150, .675
    scale = .60
    base = _DESK + .052
    profile = [
        (0, 0), (.111, 0), (.115, .006), (.114, .016), (.103, .019),
        (.100, .026), (.071, .036), (.047, .040), (.035, .049),
        (.043, .059), (.042, .066), (.026, .074), (.024, .089), (0, .089)
    ]
    lathe((x, y, base), [(scale*r, scale*h) for r, h in profile], _EBONY, n=36)
    for r, h, k in ((.105, .019, .024), (.034, .074, .08), (.031, .086, .099)):
        rod((x, y, base + scale*h), (x, y, base + scale*k), scale*r, _GILT, n=32)

    # Local longitude zero looks out through the window. All decoration
    # follows the same pole, including the two brass journals.
    z = base + scale*.282
    tilt = .39
    c, s = cos(tilt), sin(tilt)

    def at(u, v, r=.161):
        r *= scale
        e, f = r * cos(v) * sin(u), r * sin(v)
        return x + e * c + f * s, y - r * cos(v) * cos(u), z - e * s + f * c

    ball((x, y, z), (.320*scale,) * 3, "paint:#306366", n=48)
    _island(at, (-.63, .37), [
        (-1.30,.50), (-1.14,.32), (-1.20,.23), (-.95,.15), (-.82,.19),
        (-.73,.03), (-.65,-.26), (-.54,-.19), (-.42,.04), (-.46,.23),
        (-.26,.18), (-.18,.29), (.04,.29), (.16,.39), (.04,.54),
        (-.23,.56), (-.31,.70), (-.64,.64), (-.79,.90), (-1.09,.94),
        (-1.34,.79), (-1.10,.64)
    ], "paper:#c09b61")
    _island(at, (.54, -.23), [
        (.14,-.37), (.27,-.47), (.34,-.77), (.55,-.93), (.61,-.60),
        (.80,-.51), (.78,-.42), (1.10,-.42), (1.18,-.29), (1.05,-.13),
        (.82,-.12), (.93,.06), (.89,.22), (.67,.13), (.56,.29),
        (.41,.18), (.34,-.01), (.12,-.06), (.06,-.22)
    ], "paper:#c69659")
    _island(at, (-.12, -.37), [
        (-.28,-.42), (-.19,-.45), (-.10,-.56), (-.03,-.46),
        (.00,-.30), (-.11,-.23), (-.18,-.32)
    ], "paper:#d3b77b")
    for i in range(6):
        wire([at(i * pi / 6, t * tau / 64, .1616) for t in range(64)],
             .0007*scale, "paper:#ac9465", closed=True)
    for i in (-2, -1, 0, 1, 2):
        wire([at(t * tau / 64, i * pi / 6, .1618) for t in range(64)],
             (.0019 if i == 0 else .0007)*scale, _GILT, closed=True)
    ring = [(x + .191*scale*sin(tau*t/64), y, z + .191*scale*cos(tau*t/64))
            for t in range(64)]
    wire(ring, .0095*scale, _BRONZE, closed=True)
    wire([(a, b - .008*scale, d) for a, b, d in ring], .0035*scale, _GILT, closed=True)
    for pole in (-pi / 2, pi / 2):
        rod(at(0, pole, .158), at(0, pole, .204), .010*scale, _GILT)
        ball(at(0, pole, .207), (.026*scale,) * 3, _GILT)


def _octant():
    # The hanging octant sits clear of the wall on its three wooden feet.
    # The index arm, arc, mirrors and sight tube face into the room.
    cy, cz = .724, .522
    left, right = -.53, .47

    def arc(a, r, x=.929):
        return x, cy + r * sin(a), cz - r * cos(a)

    def limb(a, lo, hi, width, depth, mat, x=.929):
        box(arc(a, (lo + hi) * .5, x), (depth, width, hi - lo),
            mat, .003, rot=(a, 0, 0))

    def band(lo, hi, x, depth, mat):
        vertices, faces = [], []
        for j in range(33):
            a = left - .045 + j * (right - left + .09) / 32
            for d, r in ((x, lo), (x, hi), (x + depth, hi), (x + depth, lo)):
                vertices.append(arc(a, r, d))
            if j:
                for k in range(4):
                    u, v = (j - 1) * 4 + k, (j - 1) * 4 + (k + 1) % 4
                    faces.append((u, u + 4, v + 4, v))
        faces.extend(((0, 1, 2, 3), (131, 130, 129, 128)))
        mesh(vertices, faces, mat)

    for a, r in ((0, 0), (left, .52), (right, .52)):
        rod(arc(a, r, .945), arc(a, r, .995), .020, _WALNUT)
    for a in (left, right):
        limb(a, 0, .534, .044, .038, _EBONY)
        limb(a, .408, .506, .036, .006, _BRONZE, x=.907)
    rod(arc(left, .322), arc(right, .322), .018, _EBONY, n=8)
    band(.492, .552, .908, .042, _EBONY)
    band(.505, .534, .904, .005, "paper:#debd80")
    for j in range(33):
        limb(left + j * (right - left) / 32, .505,
             .514 if j % 4 else .527, .0025, .002, _BRONZE, .902)
    limb(.195, -.008, .543, .033, .015, _GILT, x=.890)
    limb(.195, .480, .55, .070, .020, _BRONZE, x=.885)
    for a, r, size in ((.195, .521, .013), (0, 0, .042), (0, 0, .016)):
        rod(arc(a, r, .905), arc(a, r, .852 - .2 * size), size, _GILT)
    # A folded set of shade glasses is racked beside the mirror.
    box((.855, cy, cz), (.085, .063, .017), _BRONZE, .002)
    box((.836, cy, cz + .036), (.056, .009, .057), "steel",
        rot=(0, 0, -.39))
    p = arc(right, .224, .883)
    box(p, (.088, .085, .017), _BRONZE, rot=(right, 0, 0))
    for k in range(3):
        box((.867, p[1] - .013 * k, p[2] + .050), (.071, .009, .074),
            "glass" if k == 1 else _BRONZE, rot=(.19 * k, 0, 0))
    p = arc(left, .279, .848)
    rod(arc(left, .279, .927), p, .012, _BRONZE)
    for a, b, r, mat in ((-.106, .055, .026, _GILT), (.055, .092, .036, _BRONZE),
                          (-.126, -.106, .020, _EBONY)):
        rod((p[0], p[1]+a, p[2]+a*.34), (p[0], p[1]+b, p[2]+b*.34), r, mat)
    rod((1, cy, .702), (.907, cy, .702), .012, _BRONZE)
    ball((.908, cy, .702), (.031,) * 3, _GILT)
    wire([arc(left, .134), (.939, cy, .713), arc(right, .134)], .005, "rope")


def _pull(x, y, z):
    # Old bail handles hang slightly proud of the drawer fronts.
    for s in (-1, 1):
        rod((x + s*.049, y, z), (x + s*.049, y-.013, z), .014, _GILT)
    wire([(x + u, y - .014, z + v) for u, v in
          ((-.049, 0), (-.044,-.019), (0,-.029), (.044,-.019), (.049,0))],
         .0048, _BRONZE, smooth=True)


def _case():
    # Leave the wall behind the globe clear for the pilot's chart.
    x = -.596
    box((x, 1.402, -.118), (.535, .032, 1.710), _EBONY)
    for side in (-1, 1):
        box((x + side*.249, 1.272, -.113), (.039, .290, 1.701),
            "endwood:#633d2e", .005)
    for z in (-.373, -.031, .330, .720):
        box((x, 1.263, z-.016), (.461, .278, .032), _WALNUT)
        box((x, 1.119, z-.009), (.462, .014, .018), "oak", .004)
    for z, w, h in ((-.972, .562, .056), (.735, .551, .035), (.764, .581, .023)):
        box((x, 1.258, z), (w, .312, h), _WALNUT, .005)
    for i in range(3):
        z = -.856 + .181*i
        box((x, 1.27, z), (.451, .271, .174), _WALNUT, .006)
        box((x, 1.128, z), (.406, .018, .129), "oak:#865238", .005)
        _pull(x, 1.119, z + .013)
    ink = "leather:#354649"
    calf = "leather:#a26a38"
    for u, w, h, mat, lean in (
        (-.185, .075, .297, _OXBLOOD, 0), (-.118, .056, .266, ink, 0),
        (-.060, .052, .255, _OXBLOOD, 0), (.015, .059, .279, calf, -.076),
        (.139, .082, .299, "leather", -.255)
    ):
        book((x+u, 1.256, -.031), w, h*.712, h, mat, lean=lean)
    for u, w, h, mat, lean in (
        (-.155, .059, .278, ink, .277), (-.089, .060, .291, calf, .260),
        (.045, .062, .326, "leather", 0), (.108, .054, .331, _OXBLOOD, 0),
        (.171, .059, .280, "linen:#776447", 0)
    ):
        book((x+u, 1.250, .330), w, h*.702, h, mat, lean=lean)
    stack((x-.03, 1.241, -.373), .347, .216, .204, seed=183)


def _folios():
    # A wall pocket for outgoing letters. A stack of envelopes and tall
    # rolled tracings occupy different compartments.
    x = .678
    box((x, 1.465, .022), (.390, .037, .675), "oak:#674332", .006)
    for z in (-.295, -.064):
        box((x, 1.397, z), (.386, .123, .021), _WALNUT)
        for side in (-1, 1):
            box((x+side*.183, 1.39, z+.060), (.019, .122, .137), _WALNUT)
        box((x, 1.331, z+.056), (.389, .024, .118), _OXBLOOD, .008)
        rod((x-.197, 1.329, z+.115), (x+.197, 1.329, z+.115), .007, _GILT)
    for i, (u, a, mat) in enumerate(((-.032, .06, "paper"), (.040, -.11, "linen"),
                                     (-.014, .155, "paper:#b89160"))):
        height = .084*cos(a) + .1115*abs(sin(a))
        box((x+u, 1.366+i*.031, -.285+height), (.223, .023, .168), mat,
            .003, rot=(0, a, 0))
    for i, (u, h, r, mat) in enumerate((
            (-.122,.416,.045,"paper"), (-.038,.534,.037,"paper:#b88b55"),
            (.046,.372,.043,"linen"), (.127,.466,.034,"paper"))):
        origin = (x+u, 1.396 + .003*(-1)**i, -.054)
        lathe(origin, [(0,0),(r,0),(r,h),(r-.007,h),(r-.009,h-.13),(0,h-.13)],
              mat)
        rod((origin[0], origin[1], .048 + .02*i),
            (origin[0], origin[1], .059 + .02*i), r+.001, _OXBLOOD)


def _spyglass():
    # A leather-clad telescope on a sling, stowed clear of the writing ledge.
    pivot = (-.942, .630, .545)
    rod((-1, pivot[1], pivot[2]), pivot, .014, _BRONZE)
    ball(pivot, (.032,)*3, _GILT)

    def axis(d):
        return -.941, .744 + d*.84, -.002 + d*.54

    for a, b, r, mat in (
        (-.388,-.364,.030,_EBONY), (-.364,-.352,.033,_GILT),
        (-.352,-.194,.022,_BRONZE), (-.194,-.165,.038,_GILT),
        (-.165,.228,.042,_OXBLOOD), (.228,.295,.044,_BRONZE),
        (.295,.317,.049,_GILT), (.317,.319,.040,"glass"),
    ):
        rod(axis(a), axis(b), r, mat, n=24)
    for d in (-.142, .201):
        rod(axis(d-.009), axis(d+.009), .047, _GILT, n=24)
    wire([axis(-.142), (-.958, .630, .559), axis(.201)], .008, "leather")


def _feet():
    # Keep the floor contacts in the base. The moving crop cannot see them.
    for s in (-1, 1):
        for y in (.567, .775):
            lathe((-.134 + s*.622, y, -1), [
                (0,0), (.034,0), (.036,.009), (.031,.017), (.038,.034),
                (.039,.05), (.028,.064), (.032,.085), (0,.085)
            ], "endwood:#553124")


def _desk():
    # Shallow writing table with a pair of side drawers and a leather inset.
    x = -.134
    box((x, .675, _DESK-.023), (1.425, .338, .046), _WALNUT, .007)
    box((x, .675, _DESK-.053), (1.394, .315, .016), _EBONY, .004)
    box((.250, .674, _DESK), (.558, .279, .003), "leather:#4c4934")
    box((x, .675, -.375), (1.334, .270, .158), _EBONY)
    for s in (-1, 1):
        dx = x + s*.326
        box((dx, .534, -.374), (.632, .026, .125), _WALNUT, .006)
        for off in (-.185, .185):
            _pull(dx + off, .521, -.363)
        for y in (.567, .775):
            lathe((x + s*.622, y, -.915), [
                (0,0), (.032,0), (.038,.011), (.038,.037), (.029,.052),
                (.027,.263), (.042,.330), (.042,.349), (.031,.363),
                (.043,.404), (.043,.433), (.036,.453), (.036,.480), (0,.480)
            ], "endwood:#553124")
    stack((-.643, .686, _DESK), .326, .233, .197, seed=618)


def _dispatch():
    # Two thin pilots' books lift the small globe above the near sill.
    for x, y, w, d, t, h, yaw, cover in (
            (-.163, .669, .244, .193, .030, 0, .058, _OXBLOOD),
            (-.154, .677, .211, .169, .022, .030, -.078, "linen:#60674e")):
        foot = x - .5*w*cos(yaw), y - .5*w*sin(yaw), _DESK+h
        book(foot, t, d, w, cover, spin=yaw, lean=pi/2)

    # Sealed correspondence in the narrow gap between the two stacks.
    x, y, z = -.381, .610, _DESK
    yaw = -.15
    box((x,y,z+.004), (.142,.098,.008), "paper:#c9b68a", .002, (0,0,yaw))
    def fold(u, v):
        return x+u*cos(yaw)-v*sin(yaw), y+v*cos(yaw)+u*sin(yaw), z+.0084

    mesh([fold(-.069,.047), fold(0,-.012), fold(.069,.047)],
         [(0,1,2)], "paper:#dfc89b")
    p = fold(0, -.009)
    ball(p, (.031,.028,.009), "wax:#883727")
    rod(p, (p[0],p[1],p[2]+.005), .010, "wax:#642a23", n=18)
    # Turned seal with a weighted brass die and a stick of wax.
    lathe((-.337,.728,z), [
        (0,0), (.024,0), (.024,.008), (.019,.012), (.017,.021), (0,.021)
    ], _GILT)
    lathe((-.337,.728,z), [
        (0,.020), (.018,.020), (.015,.030), (.010,.045), (.014,.069),
        (.022,.083), (.023,.094), (.016,.106), (0,.111)
    ], _EBONY)
    rod((-.459,.702,z+.007), (-.412,.788,z+.007), .007, "wax:#984632", n=8)


def _ledger():
    # The two sets of leaves meet in a valley. A cloth marker spills over
    # the binding and catches under the lip of the writing table.
    x, y, z = .328, .652, _DESK + .0015
    box((x, y, z+.006), (.344,.239,.012), _OXBLOOD, .004)

    def page(t, v, side):
        lift = (.022 + .015*sin(pi*t) + .015*(1-(1-t)**6)
                + (.006 if side < 0 else 0) * t)
        return x+side*t*.164, y+v*.112, z+lift

    for s in (-1, 1):
        verts, faces = [], []
        for i in range(17):
            a, b = page(i/16, -1, s), page(i/16, 1, s)
            verts.extend((a, b, (b[0], b[1], z+.012), (a[0], a[1], z+.012)))
            if i:
                for j in range(4):
                    k, l = 4*(i-1)+j, 4*(i-1)+(j+1)%4
                    faces.append((k, k+4, l+4, l))
        faces.append((67,66,65,64))
        mesh(verts, [f if s == 1 else f[::-1] for f in faces], "paper:#ebd3a0")
        for row in range(8):
            v = .66 - .19*row
            wire([page(i/16, v, s) for i in range(2, 16)], .0007,
                 "paper:#a5724c" if row else _OXBLOOD)
        wire([page(.6875, v, s) for v in (-.78,.74)], .0008, _OXBLOOD)
    marker = [(x-.002, .730, z+.024), (x-.002, .541, z+.024),
              (x-.011, .514, z+.015), (x-.014, .501, z-.012),
              (x-.005, .505, z-.093)]
    verts = [(u+dx,v,w) for u,v,w in marker for dx in (-.006,.006)]
    mesh(verts, [(i, i+2, i+3, i+1) for i in range(0,8,2)], "velvet")


def _pen():
    # A dark glass inkstand with a trimmed, split feather.
    x, y, z = .074, .716, _DESK + .0015
    profile = [
        (0,0), (.054,0), (.061,.008), (.061,.019), (.056,.022),
        (.055,.052), (.043,.067), (.023,.071), (.022,.088), (0,.088)
    ]
    lathe((x,y,z), [(.76*r,.76*h) for r,h in profile], "glass:#1d332f", n=10)
    lathe((x,y,z), [(.026,.061), (.026,.072), (.017,.072), (.017,.061)], _GILT)

    def quill(t):
        return x-.014-.063*t+.052*t*t, y+.006+.010*t, z+.128+.182*t

    shaft = [(x, y, z+.062)] + [quill(i/10) for i in range(11)]
    wire(shaft, .0026, "paper", smooth=True)
    for sign in (-1, 1):
        verts, faces = [], []
        for i, w in enumerate((.002,.021,.032,.031,.019,.029,.030,.028,.019,.009,.001)):
            t = i/10
            a, b, h = quill(t)
            verts.extend([(a,b,h), (a+.72*w*sign,b+.008,h+.020*sin(pi*t))])
            if i:
                j = i*2
                face = (j-2, j-1, j+1, j)
                faces.append(face if sign > 0 else face[::-1])
        mesh(verts, faces, "linen:#ad875b" if sign == 1 else "paper:#cbb491",
             smooth=True)


def build():
    _case()
    chart((.085, 1.493, .090), .745, .754, tilt=.027)
    _folios()
    _octant()
    _spyglass()
    _feet()
    with middle():
        _desk()
        _dispatch()
        _globe()
        _ledger()
        _pen()
