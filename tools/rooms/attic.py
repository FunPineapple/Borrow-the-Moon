"""Sash 30. The provisioner has put away a child's rocker for another winter.

Keep the animal's profile in the little unlit opening, framed by hanging
stores and folded bedding. Original carving stations, textiles, hardware and
botanical forms drawn here for Borrow the Moon with the project’s own kit.
"""

from math import cos, pi, sin, tau
from random import Random

from drapery import drape, hanging
from shapes import ball, box, mesh, middle, rod, wire


_Y = .675
_BAY = 'paint:#52332c'
_FLAX = 'paint:#e7ce99'
_TACK = 'leather:#793728'
_BONE = 'paint:#f2e3bf'
_GOLD = 'brass:#dfab58'


def _carve(rows, mat):
    # Cross sections along a stroke in the xz plane. The second radius
    # follows a tilted normal, allowing the stock to bend through the neck.
    n = 16
    verts, faces = [], [tuple(reversed(range(n)))]
    for j, (x, y, z, w, nx, nz) in enumerate(rows):
        for i in range(n):
            t = tau * i / n
            verts.append((x + nx*sin(t), y + w*cos(t), z + nz*sin(t)))
            if j:
                a, b = (j-1)*n + i, (j-1)*n + (i+1) % n
                faces.append((a, b, b+n, a+n))
    faces.append(tuple(range(len(verts)-n, len(verts))))
    mesh(verts, faces, mat, smooth=True)


def _face():
    # A dark bay with a flaxen mane. The eye falls on the main sight line.
    _carve([(x, _Y, z, w, -.60*r, .80*r) for x, z, w, r in (
        (-.114, -.058, .013, .011), (-.110, -.055, .023, .024),
        (-.097, -.046, .029, .029), (-.073, -.028, .024, .025),
        (-.054, -.014, .026, .031), (-.032, .002, .037, .040),
        (-.011, .018, .043, .049), (.009, .033, .038, .043),
        (.024, .044, .030, .030), (.036, .053, .012, .012))], _BAY)
    _carve([((a+b)/2, _Y, z, w, (a-b)/2, 0) for a, b, z, w in (
        (.109, .183, -.215, .051), (.090, .207, -.178, .061),
        (.076, .192, -.127, .056), (.068, .159, -.082, .048),
        (.050, .137, -.041, .043), (.016, .120, -.004, .039),
        (-.003, .103, .024, .034), (-.006, .082, .048, .028),
        (.007, .059, .060, .023), (.024, .043, .065, .012))], _BAY)
    for s in (-1, 1):
        # Two alert pointed ears with slightly different rake.
        _carve([(x, _Y+s*w, z, d, -r, 0) for x, w, z, d, r in (
            (.026, .018, .044, .012, .014), (.017, .023, .073, .014, .019),
            (.014+.006*s, .027, .094, .010, .015),
            (.005+.011*s, .032, .116, .006, .007),
            (-.001+.013*s, .034, .123, .001, .001))], _BAY)
        ball((.009+.006*s, _Y+s*.038, .091), (.015, .003, .040),
             _TACK, (0, -.33, 0), n=12)
        for off, span, mat in ((.042, .026, _GOLD), (.044, .020, 'glass:#211913')):
            ball((-.016, _Y+s*off, .020), (span, .009, .87*span), mat)
        ball((-.020, _Y+s*.049, .024), (.005, .002, .005), 'chalk')
        ball((-.106, _Y+s*.026, -.042), (.016, .006, .010),
             'iron', (0, -.36, 0), n=12)
        wire([(-.118, _Y+s*.014, -.068), (-.102, _Y+s*.027, -.061),
              (-.084, _Y+s*.026, -.055)], .002, 'darkwood', smooth=True)
        # Bit, noseband and cheekpiece.
        wire([(-.097, _Y, -.010), (-.088, _Y+s*.023, -.025),
              (-.075, _Y+s*.028, -.041), (-.062, _Y+s*.018, -.057),
              (-.057, _Y, -.059)], .005, _TACK, smooth=True)
        wire([(-.079, _Y+s*.028, -.050), (-.044, _Y+s*.038, -.021),
              (.009, _Y+s*.046, .011), (.035, _Y+s*.037, .047),
              (.043, _Y+s*.021, .068)], .005, _TACK, smooth=True)
        ball((.008, _Y+s*.051, .010), (.013, .005, .013), _GOLD)
        wire([(-.08+.013*cos(tau*i/18), _Y+s*.031, -.052+.013*sin(tau*i/18))
              for i in range(18)], .003, _GOLD, closed=True)
        wire([(-.073, _Y+s*.032, -.061), (-.007, _Y+s*.058, -.131),
              (.061, _Y+s*.067, -.155), (.136, _Y+s*.081, -.137),
              (.213, _Y+s*.050, -.098)], .0034, 'leather', smooth=True)
    # The maker left one long forelock, carved over the white star.
    wire([(.009, _Y-.012, .069), (-.019, _Y-.019, .071),
          (-.047, _Y-.022, .054), (-.057, _Y-.019, .034)],
         .009, _FLAX, smooth=True)
    wire([(-.041, _Y-.014, .046), (-.063, _Y-.012, .017),
          (-.086, _Y-.007, -.006), (-.106, _Y, -.024)], .0065, _BONE, smooth=True)
    # Each lock meets the next at the neck, opening into a scalloped edge.
    for i, (x, z, end_x, end_z) in enumerate((
            (.035, .067, .087, .048), (.060, .062, .116, .034),
            (.078, .053, .131, .012), (.093, .037, .147, -.012),
            (.105, .018, .163, -.033), (.117, -.002, .177, -.057),
            (.129, -.022, .191, -.078), (.144, -.046, .205, -.099),
            (.158, -.067, .214, -.116))):
        _carve([(x+(end_x-x)*t, _Y-.017*t, z+(end_z-z)*t+.013*sin(pi*t),
                 r*1.25, .61*r, .88*r)
                for t, r in ((0, .011), (.32, .020), (.65, .017), (1, .0015))],
               _FLAX if i % 3 else 'paint:#c69a5f')


def _rocker():
    # Pair of bent ash rockers. Heel and toe boards tie the two sides.
    def height(x):
        return -.491 + .458*(x-.221)**2

    for side in (-1, 1):
        y = _Y + .092*side
        verts, faces = [], []
        for i in range(33):
            x = -.139+.721*i/32
            for d, h in ((-.016, .004), (-.012, 0), (.012, 0), (.016, .004),
                         (.016, .027), (.012, .031), (-.012, .031), (-.016, .027)):
                verts.append((x, y+d, height(x)+h))
            if i:
                for k in range(8):
                    a, b = 8*(i-1)+k, 8*(i-1)+(k+1) % 8
                    faces.append((a, b, b+8, a+8))
        faces.extend((tuple(reversed(range(8))), tuple(range(len(verts)-8, len(verts)))))
        mesh(verts, faces, 'ash')
        wire([(x, y+side*.016, height(x)+.016) for x in
              (-.134+.711*i/28 for i in range(29))], .002, 'paint:#7d3224')
        for x in (-.139, .582):
            ball((x, y, height(x)+.016), (.034, .036, .034), _GOLD)
        for x in (.012, .455):
            ball((x, y+side*.017, height(x)+.016), (.013, .005, .013), 'brass')
    for x in (.012, .455):
        box((x, _Y, height(x)+.038), (.081, .221, .020), 'oak', .005)
        for side in (-1, 1):
            box((x, _Y+side*.065, height(x)+.063), (.053, .046, .036),
                'darkwood', .008, (0, -.09, 0))
    # Taper the bent knees and fetlocks into the hoof blocks.
    for side in (-1, 1):
        for leg in (((.019, -.400, .020), (.026, -.383, .017),
                     (.029, -.363, .013), (.065, -.302, .018),
                     (.067, -.284, .020), (.095, -.245, .026),
                     (.120, -.198, .037), (.128, -.156, .029)),
                    ((.452, -.395, .018), (.440, -.374, .016),
                     (.424, -.352, .013), (.406, -.307, .019),
                     (.409, -.290, .020), (.381, -.272, .027),
                     (.351, -.223, .050), (.349, -.165, .044))):
            _carve([(x, _Y+side*(.065-.022*i/7), z, r*.85, -r, 0)
                    for i, (x, z, r) in enumerate(leg)], _BAY)
            x, z, _ = leg[0]
            rod((x, _Y+side*.065, z-.001), (leg[1][0], _Y+side*.062, z+.022),
                .021, _BONE, r2=.017)
    _carve([(x, _Y, z, w, 0, r) for x, z, w, r in (
        (.076, -.194, .031, .034), (.091, -.193, .054, .055),
        (.134, -.195, .073, .079), (.183, -.197, .071, .082),
        (.250, -.202, .071, .074), (.302, -.192, .064, .073),
        (.358, -.184, .073, .085), (.392, -.181, .060, .074),
        (.420, -.174, .038, .044), (.431, -.169, .016, .020))], _BAY)
    _face()
    # Tail carved in three swept sections with a few exposed ridges.
    for i in range(3):
        _carve([(x+.012*i, _Y+.020*(i-1), z-.005*i, r*.73, r, 0)
                for x, z, r in ((.386, -.142, .018), (.433, -.151, .027),
                                (.452, -.183, .030), (.463, -.222, .024),
                                (.487, -.259, .029), (.521, -.274, .018),
                                (.555, -.279-.012*i, .002))],
               _FLAX if i != 1 else 'paint:#bb8848')
    _saddle()


def _saddle():
    cols = 17

    def p(u, v):
        # The wool cloth lies over the barrel, extending below its widest part.
        return (.165+.162*u+.006*v, _Y+.086*sin(1.69*v),
                -.191+.083*cos(1.69*v)-.024*abs(v)**4+.013*(2*u-1)**2)

    rows = [[p(i/12, j/8-1) for j in range(cols)] for i in range(13)]
    mesh([v for row in rows for v in row],
         [(a, a+cols, a+cols+1, a+1) for i in range(12) for j in range(cols-1)
          for a in (i*cols+j,)], 'velvet:#95342b', smooth=True)
    for edge in (rows[0], rows[-1], [r[0] for r in rows], [r[-1] for r in rows]):
        wire(edge, .004, 'rope:#d8ad67')
    ball((.250, _Y, -.105), (.139, .112, .032), _TACK)
    for x, z in ((.196, -.091), (.304, -.087)):
        ball((x, _Y, z), (.036, .111, .044), _TACK)
    for s in (-1, 1):
        wire([(.24, _Y+s*.040, -.10), (.238, _Y+s*.080, -.151),
              (.229, _Y+s*.094, -.247)], .006, 'leather', smooth=True)
        wire([(.229+dx, _Y+s*.094, z) for dx, z in
              ((0, -.246), (.016, -.258), (.018, -.284), (-.018, -.284),
               (-.016, -.26))], .003, _GOLD, closed=True)


def _chest(x, y, base, w, d, h, wood, band):
    z = base+h
    front = y-d*.5
    seam = z-.089
    box((x, y, base+.5*(h-.089)), (w, d, h-.089), wood, .010)
    box((x, y, z-.045), (w+.009, d+.005, .090), wood, .009)
    box((x, y, base+.015), (w+.011, d+.012, .030), 'darkwood', .005)
    for s in (-1, 1):
        # A pair of wraparound bands, tacked down at their ends.
        u = x+s*.352*w
        box((u, front-.002, base+.5*h), (.038, .009, h), band, .003)
        box((u, y, z+.001), (.038, d+.010, .008), band, .003)
        box((u, front-.009, seam-.040), (.045, .006, .038), 'brass', .003)
        for level, offset in ((base+.039, .007), (seam-.042, .012), (z-.022, .007)):
            ball((u, front-offset, level), (.010, .005, .010), _GOLD, n=10)
        for level in (base+.047, z-.034):
            box((x+s*(w/2-.025), front-.002, level),
                (.055, .009, .051), 'brass', .004)
        # A hinged iron bail recessed at each end.
        a = x+s*(w/2+.004)
        b = base+.51*h
        box((a, y, b), (.009, .134, .047), 'iron', .005)
        wire([(a, y-.049, b), (a+s*.013, y-.047, b-.044),
              (a+s*.016, y, b-.060), (a+s*.013, y+.047, b-.044),
              (a, y+.049, b)], .006, 'brass', smooth=True)
    box((x, front-.003, seam-.011), (.077, .014, .090), 'brass', .007)
    box((x, front-.010, seam+.016), (.042, .012, .080), band, .005)
    rod((x-.026, front-.017, seam-.005), (x+.026, front-.017, seam-.005),
        .007, _GOLD)
    ball((x, front-.012, seam-.036), (.011, .006, .013), 'iron')


def _quilt(p, w, d, h, mat, phase):
    # Flattened, overstuffed courses with eased corners. A raised cord traces
    # the folded edge, following the same dimples as the batting.
    x, y, z = p
    count = 64
    verts, faces = [], []
    seam = []

    for j, (r, t) in enumerate(((.25, .0), (.83, .01), (.95, .10), (1., .41),
                                (.996, .63), (.96, .86), (.88, .97), (.64, 1.),
                                (.30, 1.03))):
        for i in range(count):
            a = tau*i/count
            radius = (abs(cos(a))**6+abs(sin(a))**6)**(-1/6)
            u, v = radius*cos(a), radius*sin(a)
            q = r*(1.+.009*sin(7*a+phase)+.014*cos(4*a-phase))
            loft = .005*sin(11*u+phase+v)+.002*cos(22*u+v+phase)
            pt = (x+w*.5*u*q+.009*(v+t), y+d*.5*v*q+.009*u*sin(phase),
                  z+h*t+loft*r)
            verts.append(pt)
            if j == 3:
                seam.append(pt)
            if j:
                a, b = (j-1)*count+i, (j-1)*count+(i+1) % count
                faces.append((a, b, b+count, a+count))
    faces.extend((tuple(reversed(range(count))), tuple(range(len(verts)-count, len(verts)))))
    mesh(verts, faces, mat, smooth=True)
    wire(seam, .0027, 'linen:#e0c89d', closed=True)


def _bedding():
    _chest(-.542, 1.296, -.999, .671, .295, .432, 'oak:#95633f', 'leather')
    _chest(-.550, 1.284, -.563, .608, .250, .326, 'paint:#385453', 'darkwood')
    drape((-.663, 1.154, -.232), .255, .211, .344, 'linen', seed=30)
    for i, (x, w, mat) in enumerate(((-.529, .557, 'velvet:#733935'),
                                     (-.511, .549, 'linen:#ded5bf'),
                                     (-.541, .510, 'linen:#526f78'),
                                     (-.516, .494, 'linen:#c4a36c'))):
        _quilt((x, 1.282, -.232+.074*i), w, .243, .078, mat, 2.4*i)


def _stores():
    rng = Random(1930)
    # Curing rail slung under the outer two joists. Keep the wall below
    # the centre of the rail open behind the pony's muzzle.
    y = 1.287
    rod((-.807, y, .688), (.746, y, .688), .017, 'oak')
    for x, top in ((-.71, .923), (.62, .921)):
        wire([(x, y+.024, top), (x, y+.023, .69), (x, y, .660),
              (x, y-.023, .69), (x, y-.024, top)], .005, 'iron', smooth=True)
    # Twelve garlic heads braided into straw, each with a dried root tuft.
    x = -.179
    wire([(x, y, .702), (x+.015, y, .577), (x-.010, y, .399),
          (x+.024, y, .241), (x+.021, y, .135)], .012, 'rope', smooth=True)
    for i in range(12):
        z = .138+.029*i
        a = 2.43*i
        u, v = x+.026*cos(a)+.019*cos(5.8*z), y+.026*sin(a)
        r = rng.uniform(.048, .067)
        rod((u, v, z), (x+.019*cos(5.8*z), y, z+.073), .009,
            'rope:#c8af79', r2=.005, n=8)
        for k in range(5):
            t = tau*k/5
            ball((u+.20*r*cos(t), v+.20*r*sin(t), z),
                 (.60*r, .60*r, .86*r), 'linen:#faf0d6', n=10)
        ball((u, v, z-.39*r), (.016, .016, .013), 'rope', n=8)
    foliage = [([], []), ([], [])]
    for x, z, length in ((-.548, .555, .30), (.368, .519, .394), (.57, .597, .256)):
        wire([(x+.015, y, .695), (x, y, z)], .005, 'rope')
        for j in range(7):
            a = tau*j/7
            l = length*rng.uniform(.68, 1.)
            dx, dy = .078*cos(a), .065*sin(a)

            def stem(t):
                return x+dx*sin(1.78*t), y+dy*t, z-l*t

            wire([stem(t) for t in (-.17, .14, .49, .82, 1.)],
                 .0028, 'endwood:#938450', smooth=True)
            # Alternate pointed bay leaves down the curving twig.
            for k in range(6):
                px, py, pz = stem(.18+.15*k)
                theta = a+2.36*k
                size = rng.uniform(.045, .091)
                vx, vy = cos(theta), sin(theta)
                leaves, faces = foliage[k % 2]
                n = len(leaves)
                for t in (0, .28, .63, 1.):
                    for s in ((0,) if t in (0, 1) else (-1, 0, 1)):
                        w = s*size*.16*sin(pi*t)
                        leaves.append((px+.70*vx*size*t-vy*w, py+.70*vy*size*t+vx*w,
                                       pz-size*(.36*t+.49*t*t)+.36*abs(w)))
                faces.extend(tuple(n+i for i in face) for face in (
                    (0, 1, 2), (0, 2, 3), (1, 4, 5, 2), (2, 5, 6, 3), (4, 7, 5), (5, 7, 6)))
        rod((x, y, z-.012), (x, y, z+.012), .020, 'rope')
    for (leaves, faces), mat in zip(foliage, ('leaf:#787549', 'leaf:#59603d')):
        mesh(leaves, faces, mat, smooth=True)


def _broom():
    rng = Random(41)
    a, b = (-.777, .50, -.698), (-.980, .909, .645)
    rod(a, b, .022, 'endwood:#93663c', r2=.016)
    ball(b, (.036, .036, .036), 'oak')
    rod((-.755, .440, -.989), a, .086, 'rope:#986732', r2=.025)
    for i in range(31):
        t = tau*i/31
        u, v = cos(t)*rng.uniform(.077, .103), .076*sin(t)
        wire([a, (-.769+.49*u, .488+.50*v, -.801),
              (-.754+.83*u, .459+.83*v, -.914),
              (-.746+u, .437+v, -.999+rng.random()*.021)],
             .007, 'rope:#b3935a' if i % 3 else 'rope:#805434', smooth=True)
    for z, r in ((-.740, .037), (-.783, .048)):
        rod((-.773, .493, z), (-.771, .490, z-.017), r, 'leather', r2=r+.004)


def _rug():
    # A rolled madder rug leans into the right wall. Its woven border follows
    # the circumference and the open end reveals the coil.
    a, b = (.593, 1.277, -.974), (.881, 1.251, .448)

    def along(t):
        return tuple(u+(v-u)*t for u, v in zip(a, b))

    def around(t, r, angle):
        x, y, z = along(t)
        return x+.980*r*cos(angle), y+r*sin(angle), z-.198*r*cos(angle)+.018*r*sin(angle)

    rod(a, b, .119, 'velvet:#813c34', n=32, bevel=.005)
    for t in (.055, .932):
        rod(along(t-.033), along(t+.033), .120, 'linen:#353f45', n=32)
        for d in (-.03, .03):
            rod(along(t+d-.003), along(t+d+.003), .121, 'linen:#d39f63', n=32)
        for i in range(9):
            angle = pi+pi*i/9
            mesh([around(t+dz, .123, angle+da) for da, dz in
                  ((-.125, 0), (0, -.021), (.125, 0), (0, .021))],
                 [(0, 1, 2, 3)], 'linen:#d8bc86')
    for t in (.214, .745):
        rod(along(t-.012), along(t+.012), .122, 'leather', n=32)
        box(around(t, .123, -pi/2), (.047, .010, .037), 'brass', .005, (0, .20, 0))
    wire([around(1.001, .016+.096*i/99, tau*i/19) for i in range(100)],
         .006, 'linen:#bf955d')


def build():
    _bedding()
    _stores()
    _rug()
    _broom()
    hanging((.996, .587, .561), .522, .932, 'linen:#7a5346', seed=83, wall='right')
    # The chest rests on a low fitted plinth. Keep the plinth on the floor
    # layer and inset it under the chest to hide the seam when viewed obliquely.
    box((.227, _Y, -.958), (.773, .267, .084), 'darkwood', .007)
    box((.227, _Y, -.927), (.803, .288, .024), 'oak', .004)
    with middle():
        _chest(.227, _Y, -.915, .811, .286, .424, 'paint:#3b5755', 'leather')
        _rocker()
