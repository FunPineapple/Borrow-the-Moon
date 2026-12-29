"""Window 19 • a shipwright's nursery at blue hour.

Original loft furnishings, drawn in metres for Borrow the Moon. The cradle is
lofted from a family of sheer curves. Its blanket, mobile and wooden cutouts
are made here from scratch alongside the project’s shared pottery and joinery.
The greeting looks between the dark standards at the quilt and carved whale.
"""

from math import cos, pi, sin, tau

from drapery import hanging
from furniture import dresser
from gallery import picture
from pigments import material
from shapes import ball, box, lathe, mesh, middle, rod, wire
from vessels import vessel


_X = -.162
_Y = .675
_HONEY = 'ash:#d39c62'
_CHERRY = 'oak:#985332'
_MARINE = 'paint:#38636a'
_COTTON = 'linen:#efe2bd'
_MADDER = 'linen:#a45949'
_INDIGO = 'linen:#466574'


def _cut(outline, y, thickness, mat, bevel=.003):
    """Saw an XZ template from stock. Keep the broad faces plane."""
    if sum(outline[i-1][0]*z - outline[i-1][1]*x for i, (x, z) in enumerate(outline)) < 0:
        outline = outline[::-1]
    n = len(outline)
    verts = [(x, y + thickness*s, z) for s in (-.5, .5) for x, z in outline]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    for i in range(n):
        j = (i+1) % n
        faces.append((i, i+n, j+n, j))
    obj = mesh(verts, faces, mat)
    if bevel:
        edge = obj.modifiers.new('Rubbed edges', 'BEVEL')
        edge.width = bevel
        edge.segments = 3
        edge.limit_method = 'ANGLE'
        edge.angle_limit = .65
    return obj


def _rockers():
    us = [i/24 for i in range(-24, 25)]

    def rocker(u, t):
        return _X+.651*u, -.915+.148*u*u + t*(.071-.019*u*u)

    # A pair of bowed ash runners, collared legs and two cross stretchers.
    for y in (.564, .786):
        _cut([rocker(u, 0) for u in us] + [rocker(u, 1) for u in us[::-1]],
             y, .052, _CHERRY, .006)
        wire([(x, y-.026, z) for x, z in (rocker(u, .70) for u in us)], .003, _HONEY)
        for side in (-1, 1):
            x = _X + side*.304
            lathe((x, y, -.822), [(0, 0), (.029, 0), (.033, .031), (.038, .04),
                  (.038, .051), (.028, .058), (.022, .102), (.027, .148),
                  (.039, .167), (.039, .182), (.032, .19), (.035, .254), (0, .254)],
                  'endwood:#824527')
            ball((_X+side*.651, y, -.741), (.056, .052, .056), _CHERRY)
            rod((x, y-.025, -.855), (x, y-.03, -.855), .012, 'brass')
    for side in (-1, 1):
        x = _X+side*.304
        rod((x, .565, -.78), (x, .785, -.78), .019, 'oak')
    box((_X, _Y, -.591), (.74, .245, .041), 'darkwood', .008)


def _sheer(u, v):
    # An asymmetric rake lifts the bow a little higher than the transom.
    return (_X + u*(.364+.176*v),
            -.60+.414*v + (.055+.117*v)*u*u + .04*u**4 + .031*u**3)


def _hull():
    us = [i/22 for i in range(-22, 23)]
    _cut([(_X-.364, -.585), (_X+.364, -.585)] +
         [(x, max(z+.012, -.569)) for x, z in (_sheer(u, 0) for u in us[::-1])],
         _Y, .221, 'oak:#6f3f27')
    for y in (.561, .789):
        for v0, v1, mat in ((0, .19, 'oak:#733e2a'), (.182, .365, _CHERRY),
                            (.354, .576, _MARINE), (.561, .634, _HONEY),
                            (.913, .995, _CHERRY), (.99, 1.047, _HONEY)):
            path = ([_sheer(u, v0) for u in us] +
                    [_sheer(u, v1) for u in us[::-1]])
            _cut(path, y, .037 if mat == _HONEY else .03, mat)
        for v, mat, radius in ((.189, 'oak', .005), (.365, 'brass', .003),
                               (.602, 'ash', .006), (.984, 'darkwood', .004)):
            wire([(x, y-.016, z) for x, z in (_sheer(u, v) for u in us)], radius, mat)
        for i in range(-6, 7):
            u = i/7
            x, z = _sheer(u, .626)
            xx, zz = _sheer(u, .924)
            rod((x, y, z), (xx, y, zz), .012, 'endwood:#a96e43', r2=.009)
            ball((.7*x+.3*xx, y, .7*z+.3*zz), (.034, .032, .043), _HONEY)
            if y < _Y and i % 2 == 0:
                xx, zz = _sheer(u, .47)
                ball((xx, y-.015, zz), (.014, .008, .014), 'brass')
    # The stems are broad solid end boards with raised cheeks and scrolls.
    for side in (-1, 1):
        lo, low = _sheer(side, 0)
        hi, high = _sheer(side, 1.036)
        _cut([(lo-.019, low), (lo+.019, low), (hi+.019, high), (hi-.019, high)],
             _Y, .227, 'endwood:#965130', .005)
        for y in (.559, .791):
            def local(points):
                return [(hi+side*x, high+z) for x, z in points]

            stem = [(lo-.027, low-.016), (lo+.027, low-.016),
                    (hi+.031, high+.012), (hi-.031, high+.012)]
            _cut(stem, y, .052, 'endwood:#73391f', .005)
            _cut(local([(-.035, -.024), (-.039, .013), (-.028, .048),
                        (.003, .067), (.053, .08), (.075, .101), (.081, .072),
                        (.068, .043), (.031, .025), (.024, -.015)]),
                 y, .049, _CHERRY, .005)
            x = hi + side*.006
            rod((x, y-.025, high+.031), (x, y-.031, high+.031), .021, _HONEY, n=24)
            ball((x, y-.031, high+.031), (.022, .011, .022), 'brass')
            wire([(lo, y-.026, low+.015), (hi, y-.026, high),
                  (x+side*.022, y-.026, high+.046),
                  (x+side*.053, y-.026, high+.072)], .0033, _HONEY, smooth=True)
        rod((hi, .561, high), (hi, .789, high), .022, _HONEY)


def _quilt():
    """A pieced coverlet, stuffed individually between the quilting seams."""
    box((_X, _Y, -.317), (.846, .202, .149), 'linen:#c6b595', .056)
    ball((-.459, .673, -.201), (.326, .211, .126), _COTTON, rot=(0, .27, 0), n=28)
    ball((-.011, .679, -.237), (.487, .208, .101), 'linen:#e1d2b5', n=28)
    cols = 49
    us = [i/(cols-1) for i in range(cols)]
    rows = []

    def fold(u):
        x = -.356 + .371*u
        crown = -.148+.172*((x-_X)/.54)**2 + .008*sin(3*pi*u)
        return x, crown

    # Inside return and roundover of the ash gunwale.
    for y, dz in ((.699, -.113), (.644, -.063), (.604, -.022),
                  (.574, -.004), (.553, 0), (.539, -.005), (.529, -.018)):
        rows.append([(x, y+.002*sin(5*pi*u), z+dz)
                     for u in us for x, z in [fold(u)]])
    first = len(rows)-1
    for j in range(1, 41):
        v = j/40
        row = []
        for u in us:
            x, z = fold(u)
            tuft = abs(sin(6*pi*u)*sin(5*pi*v))**.54
            row.append((x-.027*v+.009*v*sin(tau*u),
                        .529-.009*tuft+.003*sin(5*pi*u+.8*v)-.004*v,
                        z-.018-v*(.25+.051*u+.005*sin(8*pi*u))))
        rows.append(row)
    faces = [(i, i+cols, i+cols+1, i+1) for j in range(len(rows)-1)
             for i in range(j*cols, j*cols+cols-1)]
    blanket = mesh([p for row in rows for p in row], faces, _COTTON, smooth=True)
    for mat in (_MADDER, 'linen:#a2adb0', 'linen:#cb945a', _INDIGO):
        blanket.data.materials.append(material(mat))
    patch = ((0, 0, 0, 0, 0, 0), (2, 1, 0, 2, 0, 1), (3, 0, 4, 1, 0, 2),
             (1, 2, 0, 3, 2, 0), (0, 4, 2, 0, 1, 3))
    for j in range(40):
        for i in range(cols-1):
            blanket.data.polygons[(j+first)*(cols-1)+i].material_index = patch[j//8][i//8]
    wire(rows[first+6], .0021, _MADDER)
    wire([row[0] for row in rows] + rows[-1][1:-1] + [row[-1] for row in rows[::-1]],
         .004, _COTTON)


def _leviathan():
    # Pierced toy, with a limewood belly set into the painted blank.
    x, y, z = -.175, .634, -.028

    def toy(points, depth, t, mat, bevel):
        _cut([(x+a, z+b) for a, b in points], y-depth, t, mat, bevel)

    belly = [(-.133, -.008), (-.121, -.027), (-.102, -.040),
             (-.079, -.047), (-.048, -.05), (-.016, -.047),
             (.017, -.038), (.05, -.021), (.08, .002), (.099, .022)]
    toy(belly + [(.114, .018), (.137, .021), (.156, .039),
                 (.132, .043), (.106, .039), (.111, .058), (.107, .08),
                 (.092, .072), (.081, .056), (.08, .035), (.061, .022),
                 (.038, .019), (.012, .026), (-.018, .042), (-.046, .05),
                 (-.081, .053), (-.105, .048), (-.124, .038), (-.135, .022)],
        0, .031, 'paint:#25464c', .0032)
    toy(belly + [(.057, .001), (.025, -.008), (-.024, -.015),
                 (-.073, -.016), (-.104, -.014)], .0155, .002, 'ash:#e0cfa6', .0005)
    toy([(-.028, -.003), (-.027, -.026), (-.012, -.043), (.012, -.053),
         (.031, -.054), (.017, -.031), (.008, -.005), (-.01, .001)],
        .019, .009, 'paint:#496d70', .0016)
    rod((x-.086, y-.015, z+.008), (x-.086, y-.019, z+.008), .008, 'ash')
    ball((x-.087, y-.019, z+.009), (.011, .005, .011), 'iron')
    return x-.046, y, z+.049


def _mobile():
    # A bent strip of steam-softened ash straps to the back of the headboard.
    x, _ = _sheer(-1, 1.036)
    wire([(x, .812, -.036), (x, .812, .318), (x+.028, .80, .471),
          (-.571, .765, .565), (-.421, .731, .595), (-.302, .684, .57),
          (-.221, .634, .50)], .018, _HONEY, smooth=True)
    for z in (-.01, .029):
        rod((x, .812, z), (x, .812, z+.015), .023, 'brass')
    hub = (-.221, .634, .343)
    ball((-.221, .634, .50), (.052, .052, .052), 'oak')
    wire([(-.221, .634, .498), hub], .0031, 'rope')
    rod((-.489, .667, .362), (.047, .601, .324), .009, _CHERRY)
    ball(hub, (.042, .042, .042), _HONEY)
    thread_end = _leviathan()
    wire([hub, thread_end], .0023, 'rope')
    for z, r, mat in ((.238, .014, _MARINE), (.208, .013, 'brass'), (.055, .009, 'ash')):
        ball((hub[0], hub[1], z), (2*r, 2*r, 2*r), mat)
    for x, y, z, h, radius, shade in ((-.484, .667, .362, .142, .071, 'ash:#d49146'),
                                      (.041, .601, .324, .09, .084, 'paint:#b76940')):
        wire([(x, y, z), (x, y, h+.86*radius)], .0027, 'rope')
        ball((x, y, z), (.031, .031, .031), 'brass')
        star = []
        for i in range(10):
            r = radius*(.46 if i % 2 else 1.)
            star.append((x+r*sin(i*pi/5), h+r*cos(i*pi/5)))
        _cut(star, y, .018, shade, .0026)
        rod((x, y-.009, h), (x, y-.013, h), .012, 'brass')


def _mat():
    # A wool mat with nested borders and two blocks to rest the runners.
    box((_X, _Y, -.989), (1.485, .707, .022), _INDIGO, .010)
    for inset, mat in ((.031, _COTTON), (.044, _MADDER), (.081, _COTTON),
                       (.091, 'linen:#96715c')):
        box((_X, _Y, -.978+inset*.026), (1.485-2*inset, .707-2*inset, .0025), mat, .001)
    for y in (.564, .786):
        box((_X, y, -.948), (.369, .084, .058), 'oak:#5b3b2d', .008)
        box((_X, y, -.919), (.334, .078, .009), 'leather', .003)


def _linen_press():
    x, y, h = -.601, 1.298, 1.644
    dresser((x, y, -1), .552, .302, h, 'paint:#52706a', style=2)
    for level, shades in ((.37, (_COTTON, _INDIGO, _COTTON, _MADDER)),
                         (.77, (_MADDER, 'linen', 'linen:#d2ad81'))):
        z = -1+level*h
        for i, shade in enumerate(shades):
            shift = .021*sin(4*i + level)
            tilt = .032*cos(i*4)
            box((x+shift, y, z+.026), (.363-.012*i, .205, .056), shade, .024, (0, 0, tilt))
            wire([(x+shift-.14, y-.101-.14*tilt, z+.027),
                  (x+shift+.14, y-.101+.14*tilt, z+.027)], .0023, 'linen:#c39f73')
            z += .055
    z = -1+.58*h
    vessel((x-.111, y, z), 'bottle', .228, 'glaze:#64857d')
    vessel((x+.035, y, z), 'jar', .168, 'pottery')
    vessel((x+.151, y-.054, z), 'tin', .105, 'copper')


def _toys():
    # Five turned rings stacked on a loose dowel, one still on the chest.
    x, y, z = .361, 1.284, -.258
    lathe((x, y, z), [(0, 0), (.115, 0), (.119, .014), (.112, .031),
                       (.02, .031), (.014, .299), (0, .299)], _HONEY)
    for i, mat in enumerate((_MARINE, 'paint:#aa5141', _HONEY, 'paint:#98a396', _CHERRY)):
        r = .098-.012*i
        lathe((x, y, z+.031+.042*i), [(.021, 0), (r-.011, 0), (r, .011),
              (r, .029), (r-.011, .042), (.021, .042), (.021, 0)], mat)
    ball((x, y, z+.284), (.067, .067, .067), _MARINE)
    lathe((.529, 1.214, z), [(.021, 0), (.046, 0), (.057, .01), (.057, .027),
          (.046, .04), (.021, .04), (.021, 0)], 'paint:#a15940')
    for i, (dx, dy, shade) in enumerate(((.644, 1.264, 'oak'), (.754, 1.302, _MARINE),
                                         (.671, 1.276, _HONEY))):
        box((dx, dy, z+.05+.1*(i//2)), (.1, .1, .1), shade, .006, (0, 0, (.09, -.14, .18)[i]))


def _measure():
    # Pencil marks and shallow cuts recording a child's height on the jamb.
    box((.979, .586, .137), (.038, .115, 1.053), 'endwood:#ae7947', .005)
    for z, length in ((-.197, .043), (-.138, .053), (-.099, .065), (.015, .049),
                      (.126, .08), (.159, .054), (.285, .039), (.381, .068), (.432, .085)):
        box((.959, .532+length*.5, z), (.002, length, .005), 'darkwood', .0005)
    for z in (-.353, .624):
        rod((.959, .586, z), (.954, .586, z), .009, 'iron')


def build():
    _mat()
    _linen_press()
    dresser((.525, 1.302, -1), .71, .310, .742, 'oak', style=0)
    _toys()
    picture((.381, 1.499, .449), .634, .412, 'islet', tilt=-.033)
    hanging((-.999, .643, .526), .457, .701, 'linen:#b6b4a3', seed=19, wall='left')
    _measure()
    with middle():
        _rockers()
        _hull()
        _quilt()
        _mobile()
