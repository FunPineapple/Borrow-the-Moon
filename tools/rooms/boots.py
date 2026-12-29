"""No. 56, cold dormer. A sailor's oilskin drying above a sea chest.

Original cut cloth, boot lasts, cap and carpentry for Borrow the Moon.
All silhouettes and folds are modelled here, with no imported assets.
"""

from math import cos, pi, sin, tau

from shapes import ball, box, lathe, mesh, rod, wire


_OIL = "leather:#efaa2f"
_FACING = "leather:#ce8122"
_BIND = "leather:#b66d22"
_HORN = "leather:#452e1f"
_TAR = "leather:#263035"
_SOLE = "leather:#1c1918"
_LID = -.502


def _cloth(rows, mat, loop=False, reverse=False, cap=False):
    """Lay strips from hem to shoulder, counterclockwise around a closed form."""
    n = len(rows[0])
    verts = [point for row in rows for point in row]
    faces = []
    for k in range(0, len(verts) - n, n):
        for i in range(n if loop else n - 1):
            a, b = k + i, k + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap:
        faces.extend((tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))))
    if reverse:
        faces = [f[::-1] for f in faces]
    mesh(verts, faces, mat, smooth=True)


def _pegs():
    box((0, 1.47, .634), (1.662, .06, .124), "oak:#835934", .009)
    box((0, 1.439, .677), (1.626, .012, .015), "ash:#a77848", .004)
    for x in (-.779, -.142, .232, .78):
        rod((x, 1.444, .622), (x, 1.437, .622), .009, "iron", n=10)
    for x in (-.651, -.301, .047, .39, .688):
        lathe((x, 1.444, .612), [
            (0, 0), (.039, 0), (.039, .008), (.036, .013), (.024, .022),
            (.017, .047), (.018, .114), (.027, .124), (.029, .139),
            (.025, .145), (.018, .149), (0, .15),
        ], "endwood:#ba8251", n=16, rot=(1.36, 0, 0))
    wire([(.007, 1.313, .551), (.022, 1.337, .635),
          (.047, 1.339, .657), (.072, 1.335, .639), (.093, 1.31, .542)],
         .009, _BIND, smooth=True)


# Rise, left and right selvages, fall across grain, depth of gathered cloth.
# The whole coat slides down to the right of its hanging tape. One sleeve
# is underneath it, the nearer sleeve has fallen diagonally over the front.
_CUT = (
    (-.413, -.157, .491, -.058, .117),
    (-.387, -.152, .485, -.056, .120),
    (-.321, -.152, .477, -.048, .114),
    (-.249, -.144, .476, -.041, .121),
    (-.164, -.133, .464, -.042, .115),
    (-.098, -.135, .457, -.048, .105),
    (-.034, -.132, .443, -.049, .107),
    ( .047, -.130, .431, -.054, .111),
    ( .128, -.119, .421, -.066, .100),
    ( .201, -.116, .408, -.073, .089),
    ( .265, -.108, .390, -.081, .102),
    ( .332, -.101, .366, -.085, .108),
    ( .391, -.083, .327, -.087, .096),
    ( .445, -.065, .271, -.074, .084),
    ( .492, -.037, .186, -.045, .065),
    ( .543, -.006, .119, -.012, .044),
    ( .559,  .006, .095, -.006, .035),
)


def _cut(k, u, lift=0, back=False):
    z, left, right, skew, depth = _CUT[k]
    t = k / (len(_CUT) - 1)
    x = left + (right - left) * u
    z += skew * (u - .5) + .024 * sin(tau * (2.4*u + .31)) * (1 - t)**4
    bow = sin(pi * u) ** .55
    phase = tau * (4.45*u + .24*t + .093*sin(7*t + 4*u))
    gathers = .043*sin(phase) + .014*sin(2*phase - .4) + .008*cos(42*u - 15*t)
    if back:
        y = 1.321 + .068*bow
    else:
        y = 1.321 - (depth + gathers*(1 - .6*t**3)) * bow - lift
    return x, y, z


def _facing(spec, mat, height):
    rows = []
    for k, a, b in spec:
        rows.append([_cut(k, a+(b-a)*i/12, height+.007*sin(pi*i/12))
                     for i in range(13)])
    _cloth(rows, mat)
    return rows


def _coat():
    for back in (False, True):
        rows = [[_cut(k, i/48, back=back) for i in range(49)] for k in range(len(_CUT))]
        _cloth(rows, _FACING if back else _OIL, reverse=back)
        wire(rows[0], .0045, _BIND)
    # A folded placket with a line of broad horn buttons and brass centres.
    def seam(k):
        return .615 + .03*sin(.4*k) - .055*(k/15)**3

    strip = _facing([(k, seam(k)-.04, seam(k)+.04) for k in range(15)], _FACING, .009)
    wire([row[-1] for row in strip], .003, _BIND)
    for k in (2, 4, 6, 8, 10, 12):
        x, y, z = _cut(k, seam(k), .018)
        ball((x, y, z), (.035, .015, .035), _HORN, n=12)
        ball((x, y-.007, z), (.012, .006, .012), "brass", n=8)
    # Pocket bellows, with the flap turned out at one corner.
    pocket = _facing([(2, .735, .923), (3, .69, .96), (4, .69, .955),
                      (5, .692, .949), (6, .695, .944)], "leather:#dc9023", .012)
    wire([r[0] for r in reversed(pocket)] + pocket[0][1:] + [r[-1] for r in pocket[1:]],
         .0025, _BIND)
    flap = _facing([(5, .682, .965), (6, .68, .958)], _OIL, .031)
    wire(flap[0], .004, _BIND)
    # Inside of the open collar, then its unequal turned-back points.
    _facing([(11, .569, .574), (12, .42, .645), (13, .31, .745),
             (14, .253, .8), (15, .213, .848), (16, .16, .865)], _HORN, .022)
    for spec in (
        [(11, .249, .277), (12, .177, .544), (13, .087, .44),
         (14, .054, .355), (15, .04, .265), (16, 0, .22)],
        [(10, .854, .874), (11, .565, .92), (12, .637, .951),
         (13, .72, .949), (14, .785, .968), (15, .815, .985), (16, .81, 1)],
    ):
        lapel = _facing(spec, "leather:#f5b744", .039)
        wire([r[0] for r in reversed(lapel)] + lapel[0][1:] + [r[-1] for r in lapel[1:]],
             .003, _BIND)
    _sleeve()


def _sleeve():
    # A flattened tube, accordioned at the elbow and twisted at the wrist.
    rows = []
    for z, x, y, w, d, tilt in (
        (-.251, .069, 1.089, .085, .043, -.022),
        (-.239, .066, 1.086, .086, .045, -.022),
        (-.184, .051, 1.092, .086, .045, -.021),
        (-.179, .051, 1.092, .084, .041, -.021),
        (-.166, .044, 1.094, .092, .051, -.016),
        (-.083, .018, 1.105, .094, .052, -.014),
        ( .027,-.022, 1.113, .092, .052, -.014),
        ( .06, -.031, 1.114, .102, .063, -.021),
        ( .081,-.041, 1.111, .09,  .05,  -.016),
        ( .104,-.044, 1.113, .109, .063,  .009),
        ( .127,-.054, 1.126, .10,  .052,  .02),
        ( .173,-.064, 1.139, .107, .073,  .018),
        ( .258,-.062, 1.168, .113, .076,  .017),
        ( .337,-.055, 1.188, .117, .077,  .037),
        ( .392,-.04,  1.225, .112, .074,  .045),
        ( .441,-.021, 1.247, .09,  .066,  .038),
        ( .482, .001, 1.266, .066, .043,  .024),
        ( .497, .022, 1.288, .037, .021,  .012),
    ):
        row = []
        for i in range(24):
            a = tau*i/24
            fold = 1 + .132*cos(4*a+z*6) + .06*sin(7*a-z*9)
            row.append((x + w*cos(a), y + d*fold*sin(a), z + tilt*cos(a)))
        rows.append(row)
    _cloth(rows[:4], _FACING, loop=True)
    _cloth(rows[3:], "leather:#e8a12a", loop=True)
    for row in (rows[0], rows[2]):
        wire(row, .0045, _BIND, closed=True)
    ball((.087, 1.043, -.219), (.031, .013, .031), _HORN, n=12)


def _chest():
    # Low runners on the boards, then the planked chest and its overhanging lid.
    for x in (-.65, .65):
        box((x, 1.03, -.97), (.115, .402, .06), "darkwood", .008)
    box((0, 1.03, -.747), (1.644, .424, .386), "oak:#604332", .005)
    for z, shade in ((-.872, "#865a38"), (-.746, "#946442"), (-.62, "#8e5f39")):
        box((0, .811, z), (1.644, .025, .125), "oak:" + shade, .003)
    box((0, 1.03, -.918), (1.667, .469, .047), "darkwood:#593a2b", .004)
    box((0, 1.03, -.527), (1.70, .48, .05), "oak:#a16e48", .007)
    box((0, .79, -.538), (1.677, .013, .011), "ash:#b38252")
    for x in (-.749, .749):
        box((x, .785, -.744), (.063, .015, .401), "iron:#374041", .004)
        box((x, .778, -.526), (.066, .015, .056), "iron:#374041", .004)
        box((x, 1.025, -.5), (.066, .49, .007), "iron:#374041")
        for z in (-.527, -.587, -.739, -.908):
            ball((x, .774, z), (.016, .014, .016), "pewter:#928164", n=8)
    box((0, .791, -.625), (.122, .018, .129), "iron", .008)
    box((0, .776, -.571), (.067, .017, .126), "brass:#b3864c", .006)
    rod((-.043, .766, -.554), (.043, .766, -.554), .012, "brass")
    wire([(-.012, .775, -.613), (-.012, .741, -.613),
          (.012, .741, -.613), (.012, .775, -.613)], .007, "iron", smooth=True)
    # Salt-stained sailcloth folded double to keep the tar off the lid.
    box((-.462, 1.018, _LID+.009), (.565, .412, .018), "linen:#b8af91", .008)
    rows = []
    for y, z, wave in ((.757, -.591, .009), (.766, -.57, .008), (.779, -.513, .006),
                       (.786, -.49, .004), (.799, -.484, .002), (.828, -.484, 0)):
        rows.append([(-.737+.551*i/20, y+wave*sin(i*1.18), z+wave*sin(i*.43))
                     for i in range(21)])
    _cloth(rows, "linen:#bab396")
    wire(rows[1], .004, "linen:#516870")


def _boot(x, y, turn, slouch):
    # Sections through a single last, from the welt up through the instep.
    # The top returns into the shaft so its shadow follows the tipped rim.
    def at(u, v, z):
        return (x + u*cos(turn) - v*sin(turn), y + u*sin(turn) + v*cos(turn),
                _LID + .018 + z)

    def ring(h, width, toe, heel, wear=0):
        row = []
        for i in range(28):
            a = tau*i/28
            s, c = sin(a), cos(a)
            v = .5*(heel - toe + (toe + heel)*s)
            u = width*c*(1 - .102*s)
            if h < .10:
                # Round toe and taper behind the ball of the foot.
                u *= 1 - .19*sin(pi*max(0, s))**2
            t = max(0, (h-.15)/.35)
            u += t*slouch*.029 + wear*sin(a*3+30*h)
            v += t*.016 + wear*sin(4*a+28*h)
            z = h - t*slouch*.025 + t*(.012*c + .008*s) + wear*sin(2*a)
            row.append(at(u, v, z))
        return row

    sole = [ring(*station) for station in (
        (0, .071, .24, .078), (.005, .075, .244, .082),
        (.026, .075, .244, .082), (.032, .072, .241, .079),
    )]
    _cloth(sole, _SOLE, loop=True, cap=True)
    wire(sole[-1], .0035, "leather:#765337", closed=True)
    shaft = [ring(*station) for station in (
        (.03, .068, .238, .076), (.058, .067, .233, .074),
        (.080, .064, .211, .071), (.092, .062, .157, .068),
        (.115, .060, .122, .067), (.135, .059, .099, .062, .004),
        (.15, .061, .095, .068, .004), (.161, .055, .081, .059, .004),
        (.178, .065, .083, .068, .005), (.196, .061, .075, .064, .002),
        (.253, .066, .075, .075, .002), (.348, .078, .080, .083, .003),
        (.423, .083, .088, .084, .004), (.447, .085, .089, .082, .004),
        (.451, .09, .092, .086, .004), (.489, .089, .093, .087, .004),
        (.495, .085, .091, .084, .004), (.494, .079, .084, .077, .004),
        (.451, .077, .083, .074, .004), (.372, .068, .071, .069, .002),
    )]
    _cloth(shaft[:14], _TAR, loop=True)
    _cloth(shaft[13:18], "leather:#423931", loop=True)
    _cloth(shaft[17:], _SOLE, loop=True)
    mesh(shaft[-1], [tuple(range(28))], _SOLE)
    wire(shaft[16], .003, "leather:#896649", closed=True)
    wire([row[14] for row in shaft[6:14]], .003, _SOLE)
    # Finger loop folded over the back of each boot.
    a, b, z = shaft[15][7]
    wire([(a-.015, b, z-.013), (a-.014, b, z+.035),
          (a, b, z+.042), (a+.014, b, z+.035), (a+.015, b, z-.013)],
         .006, "leather:#62442d", smooth=True)


def _cap():
    # A flattened wool watch cap, crown creased where it tucks under itself.
    def row(h, w, d, dx, crimp):
        ring = []
        for i in range(32):
            a = tau*i/32
            u, v = dx + w*cos(a), d*sin(a)
            fold = crimp*(.38*sin(3*a) - .56*cos(2*a) - .26*sin(5*a))
            ring.append((.526+u-.24*v, .941+v+.24*u, _LID+h+fold))
        return ring

    band = [row(*station) for station in (
        (0, .137, .086, 0, 0), (.009, .153, .099, 0, .003),
        (.021, .156, .102, 0, .006), (.028, .156, .103, 0, .006),
        (.051, .152, .098, -.005, .008), (.058, .146, .095, -.007, .009),
        (.056, .138, .088, -.007, .009),
    )]
    _cloth(band[:3], "velvet:#97382c", loop=True)
    _cloth(band[2:4], "linen:#d1b893", loop=True)
    _cloth(band[3:], "velvet:#ac4032", loop=True)
    crown = [band[-1]] + [row(*station) for station in (
        (.076, .139, .084, -.018, .015), (.101, .124, .073, -.036, .024),
        (.116, .107, .058, -.05, .022), (.12, .08, .04, -.055, .016),
        (.113, .033, .021, -.059, .006), (.11, .006, .005, -.061, .001),
    )]
    _cloth(crown, "velvet:#9a3c2f", loop=True)
    ball((.464, .926, _LID+.11), (.029, .026, .018), "velvet:#832e24", n=12)


def build():
    _pegs()
    _coat()
    _chest()
    _boot(-.562, 1.094, -.46, .65)
    _boot(-.323, 1.078, -.2, -.39)
    _cap()
