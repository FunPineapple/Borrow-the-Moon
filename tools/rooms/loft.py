"""Skipper's dormer. A demonstration model stands on the chart desk.

Original hull stations, sewn sails, cap, oars and brasswork for Borrow
the Moon. The cyanotype is drawn to the proportions of the village's
own beacon in landmarks.ts. Other furnishings use the project’s own kit.
"""

from math import cos, hypot, pi, sin, tau

from drapery import coil
from furniture import dresser
from gallery import clock
from shapes import ball, box, mesh, middle, rod, wire
from vessels import stack


_Y = 0.0
_TAR = 'rope:#50392b'
_PINE = 'endwood:#885432'


def _on_stand(make):
    # Lay out the model at boatyard scale and uniformly shrink the
    # assembled parts to a 32 cm table model. Preserve local axes for
    # wood grain and the radii of the small fittings relative to the hull.
    def scaled_part(*args, **kw):
        obj = make(*args, **kw)
        x, y, z = obj.location
        obj.scale = (.192, .192, .192)
        obj.location = (.022+.192*x, .673+.192*y, -.111+.192*z)
        return obj
    return scaled_part


# Keel x, rail x, half beam, keel height, rail height. The stern is
# squared off. At the other end the keel rises to meet the raking stem.
_SECTIONS = (
    (-.583, -.759, .064,  .009, .198),
    (-.547, -.710, .085, -.039, .178),
    (-.483, -.622, .102, -.080, .152),
    (-.384, -.482, .119, -.111, .125),
    (-.269, -.310, .133, -.133, .104),
    (-.106, -.130, .134, -.143, .094),
    ( .074,  .067, .131, -.142, .093),
    ( .238,  .236, .115, -.130, .100),
    ( .373,  .398, .090, -.106, .115),
    ( .485,  .549, .064, -.068, .136),
    ( .562,  .666, .033, -.013, .159),
    ( .600,  .738, .004,  .063, .183),
)


def _blend(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def _hull():
    hull_mesh, rail, fitting = map(_on_stand, (mesh, wire, ball))

    def pt(section, t, width):
        a, b, beam, bottom, rail = section
        return a + t * (b - a), _Y + beam * width, bottom + t * (rail - bottom)

    # Skin each strake in real depth. Continue around both ends so the
    # transom and stem catch the same slender brass line as the broadside.
    bands = (
        (0, .10, None),
        (.105, .46, 'paint:#77352c'),
        (.270, .76, 'paint:#9b4b32'),
        (.421, .91, 'copper:#b56237'),
        (.475, .94, 'paint:#dbc188'),
        (.661, 1, 'paint:#203c40'),
        (.842, 1, 'paint:#294745'),
        (.880, .99, 'brass'),
        (1, .94, 'paint:#233838'),
    )
    count = len(_SECTIONS)
    previous = None
    for t, w, material in bands:
        boundary = ([pt(s, t, -w) for s in _SECTIONS] +
                    [pt(s, t,  w) for s in reversed(_SECTIONS)])
        if previous is None:
            faces = [(i, 2*count-1-i, 2*count-2-i, i+1) for i in range(count-1)]
            hull_mesh(boundary, faces, 'darkwood')
        else:
            n = len(boundary)
            faces = [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]
            hull_mesh(previous + boundary, faces, material, smooth=True)
        previous = boundary
    faces = [(i, i+1, 2*count-2-i, 2*count-1-i) for i in range(count-1)]
    hull_mesh(previous, faces, 'ash')
    rail(previous, .012, 'oak', closed=True)
    rail([pt(s, 0, 0) for s in _SECTIONS], .009, 'darkwood')
    rail([pt(_SECTIONS[-1], 0, 0), pt(_SECTIONS[-1], 1, 0)], .009, 'brass')
    for i in (2, 3, 4, 6, 7, 8, 9):
        x, y, z = pt(_SECTIONS[i], .732, -1)
        fitting((x, y, z), (.036, .009, .036), 'brass', n=12)
        fitting((x, y-.005, z), (.023, .005, .023), 'iron', n=10)


def _cloth(bl, br, tr, tl, mat, depth, billow, hem):
    cloth, seam = map(_on_stand, (mesh, wire))
    # Sparse darts in the span of the cloth gather at both spars. The
    # separate curved selvedge and seams are under 2 mm on the model.
    def pt(u, v):
        x, z = _blend(_blend(bl, br, u), _blend(tl, tr, u), v)
        crown = sin(u * pi)
        twist = sin(v * pi)
        y = depth - billow * (crown * (.21 + .79*twist) +
                              .07 * twist * sin(10*u + v))
        return x-.011*twist*(1-u), y, z-.024*crown*(1-v)

    cols, rows = 15, 9
    verts = [pt(i/cols, j/rows) for j in range(rows+1) for i in range(cols+1)]
    faces = [(k, k+1, k+cols+2, k+cols+1)
             for j in range(rows) for i in range(cols) for k in [j*(cols+1)+i]]
    cloth(verts, faces, mat, smooth=True)
    for u in (0, 1):
        seam([pt(u, j/rows) for j in range(rows+1)], .004, hem)
    for v in (0, 1):
        seam([pt(i/cols, v) for i in range(cols+1)], .004, hem)
    for i in (3, 6, 9, 12):
        seam([pt(i/cols, j/rows) for j in range(rows+1)], .0018, hem)


def _rigging():
    pole, line, finial, cloth = map(_on_stand, (rod, wire, ball, mesh))

    def place(p, d=0):
        return p[0], _Y+d, p[1]

    def spar(a, b, radius=.014):
        pole(place(a), place(b), radius, _PINE, r2=.71*radius)
        for v in (.06, .90):
            pole(place(_blend(a, b, v)), place(_blend(a, b, v+.029)),
                 radius*(1.25-.29*v), 'brass')

    main_top, fore_top, beak = (-.204, .835), (.230, .695), (.896, .278)
    for base, head, i in (((-.146, .088), main_top, 4), ((.263, .095), fore_top, 7)):
        spar(base, head, .021)
        finial(place(head), (.036, .034, .034), 'brass')
        pole(place(base), place(_blend(base, head, .064)), .026, 'darkwood')
        crosstree = place(_blend(base, head, .77))
        x, y, z = crosstree
        pole((x, y-.067, z), (x, y+.067, z), .008, 'oak')
        # V-shaped shrouds anchor to the chain plates on either beam.
        for sign in (-1, 1):
            p = (x, y+sign*.065, z)
            line([place(head), p], .0045, _TAR)
            for s in (_SECTIONS[i], _SECTIONS[i+1]):
                _, b, beam, _, rail = s
                q = b, y+sign*beam*.93, rail
                line([q, p], .0045, _TAR)
                finial(_blend(q, p, .085), (.014, .016, .026), 'darkwood', n=8)
    spar((.559, .147), beak, .014)
    for a, b in (((-.148, .184), (-.703, .261)),
                 ((-.184, .588), (-.530, .741)),
                 (( .259, .175), (-.100, .214)),
                 (( .242, .533), (-.075, .636))):
        spar(a, b)
    for a, b in (((-.745, .188), main_top), (main_top, fore_top),
                 (fore_top, beak), (beak, (.608, .087)),
                 (main_top, (-.50, .727)), (fore_top, (-.064, .63)),
                 ((-.68, .256), (-.573, .150)),
                 ((-.078, .212), (.013, .099))):
        line([place(a), place(b)], .0052, _TAR)

    _cloth((-.674, .256), (-.169, .188), (-.206, .593), (-.514, .732),
           'linen:#b9603c', _Y-.012, .079, 'rope:#935033')
    _cloth((-.087, .216), (.238, .180), (.224, .535), (-.063, .628),
           'linen:#d9ae72', _Y-.012, .051, 'rope:#b48957')
    _cloth((.312, .191), (.849, .287), (.268, .648), (.258, .648),
           'linen:#e7d9b9', _Y, .062, 'rope:#cba97a')

    # Taper the swallowtail from a little brass truck on the mainmast.
    pts = []
    for i in range(11):
        u = i / 10
        z = .791 + .015*sin(6*u) + .014*u
        for v in (-1, 0, 1):
            pts.append((-.205-.193*u+.048*(1-abs(v))*u**6,
                        _Y+.02*sin(9*u), z+.028*v*(1-.42*u)))
    cloth(pts, [(i, i+1, i+4, i+3) for i in range(30) if i % 3 != 2],
          'velvet:#a23424', smooth=True)


def _oars():
    # Sectioned paddle blades in two different woods. The wide faces
    # incline towards the opening, visible from low in the street.
    for side, y in ((1, .307), (-1, .652)):
        def p(x):
            return side*x, y, .829

        rod(p(-.857), p(.395), .022, 'ash', r2=.031)
        rod(p(-.888), p(-.708), .027, 'darkwood', r2=.024)
        for start, end, r, mat in ((-.705, -.682, .025, 'brass'),
                                   (-.408, -.257, .031, 'leather'),
                                   (-.257, -.224, .037, 'brass')):
            rod(p(start), p(end), r, mat)
        sections = ((.338, .028, .029), (.40, .043, .025), (.53, .080, .021),
                    (.68, .095, .017), (.76, .097, .016), (.795, .096, .015),
                    (.883, .089, .014), (.902, .070, .010), (.91, .048, .008))
        verts = []
        for j, (x, w, d) in enumerate(sections):
            ring = []
            for i in range(12):
                t = tau * side * i / 12
                a, b = w*cos(t), d*sin(t)
                ring.append((side*x, y+.82*a-.572*b, .829+.572*a+.82*b))
            if j:
                mat = 'paint:#38524c' if j in (5, 7, 8) else 'ash'
                mesh(verts + ring, [(i, (i+1)%12, (i+1)%12+12, i+12)
                                    for i in range(12)], mat, smooth=True)
            verts = ring
        mesh(verts, [tuple(range(12))], 'paint:#38524c')
    for x in (-.480, .480):
        wire([(x, .203, .996), (x, .203, .777), (x, .747, .777),
              (x, .747, .996)], .0125, 'iron')
        for y in (.203, .747):
            rod((x, y, .972), (x, y, .999), .033, 'brass')
        for y in (.307, .652):
            ball((x, y, .793), (.056, .087, .041), 'leather')


def _cyanotype():
    # Full elevation at left, twelve-light lantern plan and tide gauge at
    # right. The original tower heights are useful drawing coordinates.
    scale = .088
    blue, shade = 'paper:#3a5e74', 'paper:#27495e'
    wash, pale, chalk = 'paper:#608293', 'paper:#94aeb3', 'paper:#d1d9cb'
    groups = {}

    def loc(u, h, layer):
        return (-.616+scale*(u-.024*(h-16.7)), 1.497-.00055*layer,
                .021+scale*(h-12.45+.024*u))

    def fill(mat, level, path):
        pts, faces = groups.setdefault(mat, ([], []))
        offset = len(pts)
        pts.extend(loc(x, z, level) for x, z in path)
        faces.append(tuple(range(offset, len(pts))))

    def line(mat, level, width, path):
        for (x, z), (u, h) in zip(path, path[1:]):
            d = .5*width / hypot(x-u, z-h)
            a, b = (z-h)*d, (u-x)*d
            fill(mat, level, [(x-a, z-b), (u-a, h-b), (u+a, h+b), (x+a, z+b)])

    def band(mat, level, bottom, top, w, w2=None):
        r = w if w2 is None else w2
        fill(mat, level, [(-w, bottom), (w, bottom), (r, top), (-r, top)])

    fill(blue, 0, [(-2.54, 12.49), (1.1, 12.47), (4.13, 12.50),
                   (4.12, 20.72), (3.83, 21.02), (.58, 21.03), (-2.56, 21.01)])
    fill(wash, 1, [(3.80, 20.69), (4.12, 20.72), (3.83, 21.02)])
    for inset, w in ((.163, .041), (.251, .018)):
        a, b, l, t = -2.54+inset, 4.12-inset, 12.49+inset, 21.01-inset
        line(pale, 1, w, [(a, l), (b, l), (b, t), (a, t), (a, l)])
    for x in (-2.02, 1.98):
        line(wash, 1, .022, [(x, 12.8), (x, 20.51)])
    for h in (13.04, 14.29, 17.3, 17.67, 18.05, 18.95, 19.71):
        line(wash, 1, .029, [(-2.24, h), (2.04, h)])
        line(chalk, 2, .045, [(-2.13, h-.077), (-1.94, h+.08)])

    # Water table and foundation courses under the tapered limewash.
    band(wash, 2, 13.04, 14.39, 1.63, 1.49)
    for i in range(5):
        h = 13.04+i*.255
        w = 1.63-i*.026
        line(pale, 3, .031, [(-w, h), (w, h)])
        for j in range(5):
            x = -1.32+j*.586+.23*(i%2)
            line(pale, 3, .02, [(x, h), (x, h+.255)])
    band(pale, 3, 14.29, 17.34, 1.447, 1.149)
    fill(wash, 4, [(-1.447, 14.29), (-.77, 14.29), (-.61, 17.34), (-1.149, 17.34)])
    for i in range(7):
        h, angle = 14.854+i*.373, -.44+i*1.28
        if cos(angle) <= 0:
            continue
        x = (1.447-(h-14.29)*.09765)*sin(angle)
        w = .162*cos(angle)
        fill(shade, 5, [(x-w, h-.183), (x+w, h-.183),
                        (x+w, h+.183), (x-w, h+.183)])
        line(chalk, 6, .057, [(x-1.51*w, h-.217), (x+1.51*w, h-.217)])
    for h, w in ((14.22, 1.55), (14.41, 1.49), (17.29, 1.22)):
        band(chalk, 6, h-.044, h+.044, w)
    band(wash, 3, 17.33, 17.62, 1.18, 1.47)
    band(chalk, 4, 17.63, 17.78, 1.52)
    band(pale, 3, 17.78, 18.02, .951)
    band(shade, 4, 18.02, 18.94, .905)
    for i in range(-3, 4):
        x = sin(i*tau/12)
        line(chalk, 5, .048, [(.907*x, 18.01), (.907*x, 18.94)])
        line(chalk, 5, .04, [(1.399*x, 17.78), (1.399*x, 18.36)])
    for h in (18.11, 18.36):
        line(pale, 6, .05, [(-1.43, h), (1.43, h)])
    band(chalk, 5, 18.92, 19.055, 1.075, 1.119)
    band(wash, 3, 19.055, 19.206, 1.119, .803)
    band(wash, 3, 19.206, 19.52, .803, .381)
    band(wash, 3, 19.52, 19.647, .381, .163)
    for s in (-1, -.55, 0, .55, 1):
        line(chalk, 4, .039, [(s*1.119, 19.055), (s*.803, 19.206),
                             (s*.381, 19.52), (s*.163, 19.647)])
    band(chalk, 4, 19.647, 19.80, .209)
    band(chalk, 4, 19.80, 20.39, .035, .021)

    def polar(t, radius):
        return 2.944+radius*cos(t), 18.96+radius*sin(t)

    for r in (.217, .501, .76, .84):
        line(pale, 4, .04, [polar(tau*i/36, r) for i in range(37)])
    for i in range(12):
        a = tau*i/12
        line(chalk, 5, .036, [polar(a, .225), polar(a, .813)])
    line(pale, 3, .035, [(2.64, 13.04), (2.64, 17.52)])
    for i in range(23):
        h = 13.04+.2*i
        line(chalk, 4, .047, [(2.63, h), (3.46 if i%5 == 0 else 3.0, h)])
    for mat, (pts, faces) in groups.items():
        mesh(pts, faces, mat)
    for x in (-2.28, 3.50):
        ball(loc(x, 20.71, 3), (.030, .025, .030), 'brass')


def _cap():
    # The cap is hooked by its sweatband. Its heavy patent peak hangs
    # a little off vertical, turning the braid into the window light.
    def at(u, v, depth):
        a, b = .847*u+.532*v, -.532*u+.847*v
        return -.916+.39*a+.921*depth, .717+.921*a-.39*depth, .284+b

    x, y, z = at(0, .092, .01)
    rod((-1, y, z), (x, y, z), .014, 'oak')
    rod((-1, y, z), (-.982, y, z), .033, 'brass')
    ball((x, y, z), (.029, .039, .039), 'oak')
    navy = 'velvet:#2d3842'
    leather = 'leather:#302723'
    n = 36
    rings = ((.095, .109, 0, .000, None),
             (.098, .112, .011, .000, leather),
             (.096, .112, .051, .003, navy),
             (.102, .115, .058, .005, leather),
             (.123, .136, .078, .023, navy),
             (.130, .142, .090, .024, navy),
             (.123, .135, .101, .026, 'velvet:#485061'),
             (.089, .097, .105, .019, navy),
             (.043, .047, .099, .010, navy))
    last = []
    for ru, rv, d, rake, mat in rings:
        ring = []
        for j in range(n):
            t = j*tau/n
            sag = .005*sin(5*t+.4) if d > .060 else 0
            ring.append(at(ru*sin(t), -rv*cos(t), d+rake*cos(t)+sag))
        if last:
            mesh(last+ring, [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)],
                 mat, smooth=True)
        last = ring
    mesh(last, [tuple(range(n))], navy)

    def visor(t, f):
        arch = cos(1.27*t)
        return at((.095+.018*f)*sin(t), -.113*cos(t)-.086*arch*f,
                  .018+.033*arch-.031*f)

    angles = [(i-12)*.103 for i in range(25)]
    verts = [visor(t, j/4) for j in range(5) for t in angles]
    mesh(verts, [(i, i+25, i+26, i+1) for i in range(100) if i%25 < 24],
         leather, smooth=True)
    wire([visor(t, 1) for t in angles], .004, 'leather:#5e4938')
    for d in (.043, .050):
        wire([at(.101*sin(t), -.118*cos(t), d+.007*cos(t)) for t in angles],
             .0034, 'brass:#b68444')
    for s in (-1, 1):
        ball(at(s*.095, -.04, .047), (.016, .017, .017), 'brass')


def _desk():
    y, z = .673, -.192
    dresser((-.092, y, -.916), 1.498, .298, z+.916, 'paint:#354b46', style=0)
    stack((.438, y, z), .300, .200, .183, seed=31)
    box((.020, y, z+.010), (.252, .10, .020), 'darkwood', .005)
    box((.020, y, z+.022), (.235, .088, .008), 'oak', .003)
    for x in (-.035, .079):
        rod((x, y, z+.025), (x, y, -.128), .008, 'brass', r2=.005)
        rod((x, y, z+.026), (x, y, z+.031), .013, 'brass')
    _hull()
    _rigging()

    # A small brass telescope left set up on its three-footed stand.
    # Its tube rises to port, with each sleeve seating in the next.
    a, b = (-.780, y+.023, .038), (-.205, y-.043, -.100)
    pivot = _blend(a, b, .478)
    for i in range(3):
        t = tau*i/3+.42
        foot = (pivot[0]+.085*cos(t), pivot[1]+.086*sin(t), z+.007)
        rod(foot, pivot, .009, 'brass', r2=.015)
        ball(foot, (.032, .031, .016), 'darkwood')
    rod((pivot[0], pivot[1]-.047, pivot[2]),
        (pivot[0], pivot[1]+.047, pivot[2]), .021, 'brass')
    for u, v, r, mat in (
        (0, .042, .065, 'brass'), (.042, .194, .054, 'copper'),
        (.194, .212, .058, 'brass'), (.212, .523, .046, 'leather'),
        (.523, .563, .049, 'brass'), (.563, .75, .032, 'brass'),
        (.75, .93, .024, 'copper'), (.93, .984, .021, 'darkwood'),
        (.984, 1, .032, 'brass'), (-.004, 0, .053, 'glass')):
        rod(_blend(a, b, u), _blend(a, b, v), r, mat, n=20, bevel=.002)


def build():
    _oars()
    _cyanotype()
    _cap()
    clock((.999, 1.052, .425), .192, wall='right', hour=4)
    coil((.999, .64, .262), .202, seed=31, wall='right')
    dresser((.469, 1.293, -1), .774, .300, .589, 'oak', style=1)
    for i, (x, y, l) in enumerate(((.325, 1.245, .350), (.361, 1.340, .418),
                                    (.402, 1.291, .355))):
        z = -.372 if i < 2 else -.314
        rod((x-l/2, y, z), (x+l/2, y, z), .040, 'paper')
        rod((x-.030, y, z), (x+.003, y, z), .042, 'leather')
    # Floor skids live with the floor in the two-layer exposure.
    for x in (-.092-.40*1.498, -.092+.40*1.498):
        box((x, .673, -.958), (.087, .278, .084), 'darkwood', .009)
        box((x, .673, -.980), (.089, .280, .008), 'brass:#9a6033')
    with middle():
        _desk()
