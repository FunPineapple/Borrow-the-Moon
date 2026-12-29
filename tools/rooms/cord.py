"""Borrow the Moon, east chandlery. A rigger is re-seizing a float.

Original metric geometry for this shop, drawn from analytic sections and
laid strands. Uses only the project’s shared shapes and surface recipes.
"""

from bisect import bisect_right
from math import cos, dist, exp, hypot, pi, sin, tau
from random import Random

import shapes
from shapes import ball, box, lathe, mesh, middle, rod, wire


def _mount(anchor, scale, *primitives):
    """Reduce a fitting and all its hardware about its actual bearing."""
    def mounted(primitive):
        def part(*args, **kwargs):
            obj = primitive(*args, **kwargs)
            obj.location = tuple(a + (v - a) * scale for a, v in zip(anchor, obj.location))
            obj.scale *= scale
            return obj
        return part
    return tuple(mounted(p) for p in primitives)


def _peg(x, y, z, length, scale=1.):
    lathe, rod = _mount((x, y, z), scale, shapes.lathe, shapes.rod)
    # The collar at the free end keeps the line on the peg.
    lathe((x, y, z), [(0, 0), (.026, 0), (.022, .018),
          (.018, length - .018), (.029, length - .014),
          (.028, length - .006), (.021, length), (0, length)],
          'ash', rot=(pi / 2, 0, 0))
    rod((x, y - length, z), (x, y - length - .003, z), .009, 'darkwood')


def _hank(x, y, z, scale):
    """Six loose turns of three-strand manila, bound under the pin."""
    wire, rod = _mount((x, y, z), scale, shapes.wire, shapes.rod)
    for i, (width, length, lean, turns) in enumerate((
            (.080, .421, -.008, 17), (.091, .441, .008, 18),
            (.105, .435, -.015, 19), (.102, .447, -.004, 19),
            (.091, .409, .014, 17), (.076, .396, -.024, 16))):
        def path(a):
            t = .5 - .5 * cos(a)
            # Pinch under the seizing, then let the bottom spread under
            # its own weight. Each turn hangs a little differently.
            spread = (.57 + .42 * (1 - exp(-12 * t * t))
                      - .27 * exp(-((t - .17) / .118) ** 2) + .13 * t)
            return (x + t * lean + width * sin(a) * spread,
                    y + .024 * i + .005 * t * sin(2 * a + i),
                    z + .031 - length * t + .004 * sin(3 * a + i) * t)

        # Sample by distance so the twist does not tighten up on bends.
        # Integer lay counts close each strand smoothly at the pin.
        guide = [path(j * tau / 192) for j in range(193)]
        arc = [0.]
        for p, q in zip(guide, guide[1:]):
            arc.append(arc[-1] + dist(p, q))
        yarns = ([], [], [])
        for j in range(turns * 12):
            d = arc[-1] * j / (turns * 12)
            m = bisect_right(arc, d) - 1
            a = tau * (m + (d - arc[m]) / (arc[m + 1] - arc[m])) / 192
            u, v, w = path(a)
            before, after = path(a - .001), path(a + .001)
            dx, dz = after[0] - before[0], after[2] - before[2]
            normal = .00595 / hypot(dx, dz)
            for k, strand in enumerate(yarns):
                theta = j * tau / 12 + k * tau / 3 + i * .83
                strand.append((u - dz * normal * cos(theta),
                               v + .00595 * sin(theta),
                               w + dx * normal * cos(theta)))
        for strand, tint in zip(yarns, ('rope:#65533d', 'rope:#8a774f', 'rope:#3d352b')):
            wire(strand, .00615, tint, closed=True)

    # A dark whipping, with a last diagonal tuck and two loose lengths.
    def shoulder(v):
        return (1 if v >= 0 else -1) * abs(v) ** .46
    for i in range(7):
        span = .059 - .0027 * i
        wire([(x + span * shoulder(cos(a)), y + .060 + .073 * shoulder(sin(a)),
               z - .067 + i * .0073 - .003 * cos(a))
              for a in (tau * j / 32 for j in range(32))],
             .0039, 'rope:#423325' if i != 2 else 'rope:#bfa37c', closed=True)
    wire([(x - .039, y - .012, z - .025), (x + .033, y - .020, z - .066),
          (x + .042, y - .009, z - .082), (x + .019, y, z - .133)],
         .005, 'rope:#49372a', smooth=True)
    wire([(x + .038, y + .016, z - .054), (x + .101, y - .012, z - .128),
          (x + .127, y - .019, z - .215), (x + .105, y - .021, z - .339),
          (x + .109, y - .019, z - .398)], .011, 'rope:#875229', smooth=True)
    for i in range(6):
        rod((x + .109, y - .019, z - .398 + i * .004),
            (x + .109, y - .019, z - .394 + i * .004), .012, 'rope:#3e3029')
    for j in range(5):
        wire([(x + .109, y - .019, z - .398),
              (x + .107 + j * .001, y - .022 + j * .002, z - .410),
              (x + .096 + j * .006, y - .019 + .003 * cos(j), z - .42 + .004 * sin(j))],
             .0025, 'rope', smooth=True)


def _block(x, y, z, scale):
    """A single-sheave block in a seized eye, with carved ash cheeks."""
    lathe, rod, box, wire, ball = _mount((x, y, z), scale, shapes.lathe, shapes.rod,
                                         shapes.box, shapes.wire, shapes.ball)
    outline = [(0, -.133), (.035, -.129), (.061, -.110), (.078, -.069),
               (.081, -.017), (.070, .045), (.056, .084), (.039, .100), (0, .104)]
    for side in (-1, 1):
        # Carving follows the long grain. The two halves leave the throat
        # open above the sheave for a fall to be reeved.
        cheek = lathe((x, y + side * .037, z), outline, 'endwood:#884326')
        cheek.scale.y *= .29
    for height in (.074, -.110):
        box((x, y, z + height), (.086, .060, .053), 'darkwood', bevel=.016)
    rod((x, y - .016, z - .031), (x, y + .016, z - .031), .066, 'brass', n=24)
    rod((x, y - .062, z - .031), (x, y + .062, z - .031), .024, 'iron', n=20)
    for dy, radius, mat in ((-.062, .020, 'brass'), (-.066, .010, 'steel')):
        rod((x, y + dy, z - .031), (x, y + dy - .004, z - .031), radius, mat)
    box((x, y - .070, z - .031), (.014, .002, .0025), 'iron', rot=(0, -.63, 0))
    wire([(x + dx, y, z + dz) for dx, dz in (
        (0, .204), (.031, .178), (.019, .127), (.072, .064), (.087, -.023),
        (.068, -.111), (0, -.147), (-.068, -.111), (-.087, -.023),
        (-.072, .064), (-.019, .127), (-.031, .178))],
        .012, 'rope:#6f4526', closed=True, smooth=True)
    for i in range(5):
        wire([(x + .033 * cos(a), y + .016 * sin(a), z + .118 + i * .005)
              for a in (tau * j / 16 for j in range(16))],
             .003, 'rope:#d2af73', closed=True)
    # Recessed rabbets and plugged fastenings flank the spindle.
    for side in (-1, 1):
        wire([(x + side * r * .67, y - .037 - r * .219, z + h)
              for r, h in outline[1:-1]], .0025, 'darkwood', smooth=True)
    for dx, dz in ((0, .065), (-.021, -.099), (.021, -.099)):
        ball((x + dx, y - .054, z + dz), (.018, .008, .018), 'darkwood')
        ball((x + dx, y - .058, z + dz), (.011, .005, .011), 'brass')


def _float(x, y, z, s, color, net=False):
    """Turned wooden net buoy. Origin at foot. A tarred cord passes through."""
    rings = ((0, 0), (.044, 0), (.066, .019), (.097, .058), (.115, .123),
             (.116, .155), (.11, .193), (.098, .225), (.068, .265),
             (.042, .281), (.033, .297), (.033, .319), (.027, .325), (0, .325))
    for start, stop, mat in ((0, 5, color), (5, 7, 'paint:#d6c293'),
                             (7, 13, color)):
        lathe((x, y, z), [(r * s, h * s) for r, h in rings[start:stop + 1]], mat)
    for i in range(3):
        rod((x, y, z + s * (.3 + i * .006)),
            (x, y, z + s * (.306 + i * .006)), .036 * s, 'rope:#694326')
    if net:
        for j in range(6):
            a = j * tau / 6
            wire([(x + (r + .003) * s * cos(a), y + (r + .003) * s * sin(a),
                   z + h * s) for r, h in rings[1:-2]], .004 * s, 'rope', smooth=True)
        for r, h in ((.104, .069), (.118, .154)):
            wire([(x + (r + .005) * s * cos(a), y + (r + .005) * s * sin(a),
                   z + s * h) for a in (tau * j / 30 for j in range(30))],
                 .004 * s, 'rope', closed=True)
        wire([(x - .014 * s, y, z + .315 * s), (x, y, z + .380 * s),
              (x + .017 * s, y, z + .315 * s)], .006 * s, 'rope', smooth=True)


def _bench():
    for x in (-.712, .451):
        for y in (.575, .789):
            box((x, y, -.672), (.074, .068, .490), 'endwood', bevel=.006)
        box((x, .682, -.820), (.058, .238, .059), 'oak')
    box((-.13, .689, -.798), (1.17, .041, .065), 'darkwood')
    box((-.13, .577, -.514), (1.165, .061, .123), 'paint')
    for x in (-.426, .151):
        box((x, .538, -.512), (.535, .021, .093), 'paint:#42645a', bevel=.005)
        rod((x, .535, -.512), (x, .505, -.512), .012, 'iron')
        ball((x, .507, -.512), (.034, .017, .034), 'brass')
    for y in (.605, .767):
        box((-.13, y, -.430), (1.332, .161, .060), 'oak', bevel=.007)
    # A single oak post with a braced, projecting pin rail.
    box((-.523, .769, -.141), (.075, .071, .518), 'endwood', bevel=.006)
    box((-.226, .768, .057), (.794, .073, .082), 'oak', bevel=.006)
    rod((-.523, .765, -.134), (-.292, .765, .052), .032, 'oak', n=6)
    for h in (.057, -.131, -.345):
        rod((-.523, .734, h), (-.523, .723, h), .013, 'iron')
    # The end of the pin rail split some time ago. A folded copper repair
    # runs over its nose, with a pair of hammered nails in the face.
    for x in (-.584, .153):
        box((x, .769, .057), (.024, .079, .086), 'copper', bevel=.003)
        for h in (.034, .078):
            ball((x, .728, h), (.010, .006, .009), 'iron')
    for x, dx, z in ((-.401, .078, .074), (-.391, .039, .069),
                     (-.09, .048, .025), (-.101, .022, .032), (.082, .04, .038)):
        wire([(x, .7312, z), (x + dx * .59, .731, z + .002),
              (x + dx, .7318, z - .001)], .0012, 'darkwood')
    _peg(.017, .735, .058, .185, .47)
    _hank(.017, .735 - .153 * .47, .058, .47)
    _peg(-.129, .735, .058, .129, .61)
    _block(-.129, .735 - .076 * .61, .058 - .171 * .61, .61)
    # A short offcut of the cork line on the last pin.
    _peg(.119, .735, .058, .160, .55)
    wire([(.107, .677, .046), (.119, .677, .073), (.132, .677, .054),
          (.121, .677, .022), (.119, .677, -.154)], .0037, 'rope', smooth=True)
    _float(.119, .677, -.046, .212, 'paint:#435b51')
    _float(.119, .677, -.151, .254, 'paint:#394135')
    ball((.119, .677, -.156), (.015, .014, .014), 'rope')

    # Cradle and splicing fid beside the buoy. The free working end
    # comes off the binding, curls over the board, and rests by the fid.
    for x in (.073, .178):
        box((x, .671, -.386), (.020, .125, .028), 'darkwood', bevel=.004)
    _float(.125, .675, -.398, .602, 'paint:#225951', net=True)
    _float(.265, .72, -.400, .475, 'paint:#9d5031')
    wire([(.183, .640, -.303), (.212, .650, -.332), (.209, .672, -.397),
          (.160, .730, -.398), (.045, .749, -.398), (.003, .660, -.398),
          (.042, .618, -.398), (.013, .609, -.398), (-.030, .649, -.398)],
         .0025, 'rope', smooth=True)
    rod((-.244, .554, -.383), (.055, .60, -.396), .018, 'ash', r2=.003, n=16)
    rod((-.233, .555, -.383), (-.215, .558, -.384), .018, 'brass')
    # Mallet laid across the far end of the bench.
    rod((-.679, .646, -.362), (-.405, .573, -.384), .016, 'ash', .020)
    rod((-.709, .572, -.355), (-.666, .733, -.355), .046, 'darkwood', .043, bevel=.005)
    for i in (.013, .125):
        rod((-.709 + .266 * i, .572 + i, -.355),
            (-.706 + .266 * i, .584 + i, -.355), .046, 'copper')
    # Board cuts left by the chandler's knife. The grain underneath
    # the scar is a little paler than the edges stained by the work.
    rng = Random(5942)
    for _ in range(13):
        u, v = rng.uniform(-.365, -.087), rng.uniform(.530, .560)
        end = (u + rng.uniform(-.024, .017), v + rng.uniform(.014, .045), -.3998)
        wire([(u, v, -.3998), end], .0007, rng.choice(('ash', 'darkwood')))
    for x in (-.715, .451):
        for y in (.574, .791):
            rod((x, y, -.401), (x, y, -.399), .010, 'endwood')


def _wall_stock():
    # The small cork floats have different boat marks. Individual hitches
    # suspend them at different heights under a single heavy peg shelf.
    box((-.575, 1.468, .342), (.616, .065, .092), 'darkwood', bevel=.006)
    for x, z, s, color in ((-.775, -.207, .58, 'paint:#984431'),
                           (-.539, -.306, .86, 'paint:#295650'),
                           (-.326, -.157, .46, 'paint:#a3652e')):
        _peg(x, 1.447, .342, .185)
        top = z + s * .318
        wire([(x - .013, 1.323, top), (x - .023, 1.325, .343),
              (x, 1.324, .367), (x + .023, 1.326, .343),
              (x + .01, 1.323, top)], .0065, 'rope:#86603e', smooth=True)
        _float(x, 1.323, z, s, color)
    # A short tool batten on the far return, with two marlinespikes
    # hanging by their lanyards and a wooden serving mallet.
    box((.620, 1.47, .159), (.506, .061, .089), 'oak', bevel=.005)
    for x, reach in ((.477, .177), (.596, .219), (.760, 0)):
        _peg(x, 1.451, .163, .112)
        wire([(x - .012, 1.388, .060), (x - .023, 1.389, .171),
              (x, 1.388, .188), (x + .023, 1.389, .171),
              (x + .012, 1.388, .060)], .004, 'rope', smooth=True)
        grip = 'leather' if x < .55 else 'endwood:#73432c' if reach else 'ash'
        lathe((x, 1.388, -.088),
              [(0, 0), (.016, 0), (.016, .027), (.022, .066),
               (.024, .093), (.018, .126), (.025, .134), (.024, .15),
               (.017, .156), (0, .157)], grip)
        rod((x, 1.388, -.067), (x, 1.388, -.088), .019, 'brass')
        for z in (.035, .026):
            rod((x, 1.388, z), (x, 1.388, z + .004), .021, 'darkwood')
        if reach:
            rod((x, 1.388, -.086), (x, 1.388, -.086 - reach), .014, 'steel', .002)
        else:
            rod((x - .077, 1.388, -.092), (x + .077, 1.388, -.092),
                .042, 'oak', .038, bevel=.005)


def _net():
    """A small seine drying on its cork line. The leaded foot sags lower."""
    def knot(u, t):
        fold = cos(7 * pi * u + .58 * t)
        sag = 4 * u * (1 - u)
        return (-.904 - (.026 + .018 * t) * fold + .023 * t,
                .285 + .94 * u - .094 * t * (2 * u - 1),
                .493 + .04 * u - .70 * t - (.16 + .14 * t) * sag
                + .022 * sin(17 * u) * t)

    for u in (0, 1):
        x, y, z = knot(u, 0)
        rod((-.999, y, z - .018), (-.839, y, z - .018), .019, 'darkwood')
        ball((-.842, y, z - .018), (.031, .051, .051), 'ash')
        wire([(x, y + .026 * cos(a), z - .018 + .023 * sin(a))
              for a in (tau * j / 14 for j in range(14))], .005, 'rope', closed=True)
    # The two families meet on alternating rows, producing open diamonds.
    for step, color in ((1, 'rope:#3a5346'), (-1, 'rope:#69745a')):
        for offset in range(-20, 41, 2):
            line = [knot((offset + step * j) / 20, j / 20)
                    for j in range(21) if 0 <= offset + step * j <= 20]
            if len(line) > 1:
                wire(line, .0034, color)
    for k in (0, 1):
        wire([knot(i / 60, k) for i in range(61)], .009 if not k else .006,
             'rope:#8d623c' if not k else 'rope:#344438')
        wire([knot(k, j / 20) for j in range(21)], .005, 'rope:#384836')
    for i in range(1, 10, 2):
        a = knot((i - .275) / 10, 0)
        b = knot((i + .275) / 10, 0)
        rod(a, b, .027, 'oak:#b78150', bevel=.009)
        rod(knot((i - .076) / 10, 0), knot((i + .076) / 10, 0),
            .028, 'paint:#6d3e2b')
    for i in range(1, 10):
        ball(knot(i / 10, 1), (.029, .042, .030), 'iron', n=10)


def _boat_gear():
    # Two worn shafts leaning into a keeper screwed to the right return.
    box((.977, .775, .084), (.047, .655, .073), 'darkwood', bevel=.006)
    for y in (.555, 1.002):
        wire([(.955, y - .046, .079), (.843, y - .046, .079),
              (.821, y, .079), (.845, y + .046, .079), (.956, y + .046, .079)],
             .011, 'iron', smooth=True)
        rod((.740, y + .089, -.998), (.898, y - .013, .242), .022, 'ash', .017)
        rod((.739, y + .089, -.998), (.744, y + .086, -.955), .024, 'copper')
        def on_shaft(k):
            return (.740 + .158 * k, y + .089 - .102 * k, -.998 + 1.24 * k)
        for i in range(9):
            h = -.66 + .011 * i
            rod(on_shaft((h + .998) / 1.24), on_shaft((h + 1.009) / 1.24),
                .023, 'rope:#75472d')

    # Ridge down both faces of a narrow skiff paddle, with the boat's
    # green and cream colours on the blade and a sprung copper shoe.
    def strip(z1, r1, z2, r2, mat):
        verts, faces = [], []
        for z, r in ((z1, r1), (z2, r2)):
            for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                verts.append((.898 + .64 * r * dx - .011 * dy,
                              .542 - .77 * r * dx - .009 * dy, z))
        for i in range(4):
            j = (i + 1) % 4
            faces.append((j, i, i + 4, j + 4))
        faces.extend(((0, 1, 2, 3), (7, 6, 5, 4)))
        mesh(verts, faces, mat)

    profile = ((.217, .020), (.290, .052), (.381, .092), (.557, .111),
               (.602, .109), (.699, .103), (.721, .079), (.729, .061))
    for (z1, r1), (z2, r2), mat in zip(profile, profile[1:],
            ('ash', 'ash', 'paint', 'paint:#d8c89d', 'paint', 'paint', 'copper')):
        strip(z1, r1, z2, r2, mat)
    rod((.894, .992, .209), (.925, .973, .450), .020, 'ash', .016)
    rod((.921, .976, .414), (.933, .969, .507), .021, 'iron', .016)
    wire([(.933, .969, .499), (.940, .965, .575), (.913, .949, .627),
          (.853, .929, .642), (.796, .912, .617), (.775, .906, .555)],
         .012, 'iron', smooth=True)
    rod((.775, .906, .555), (.786, .909, .503), .012, 'steel', .001)


def build():
    _wall_stock()
    _net()
    _boat_gear()
    # Low oak runners sit on the actual floor underneath the overlay feet.
    for x in (-.712, .451):
        box((x, .682, -.958), (.104, .341, .085), 'darkwood', bevel=.011)
        box((x, .682, -.924), (.099, .331, .018), 'oak', bevel=.005)
    with middle():
        _bench()
