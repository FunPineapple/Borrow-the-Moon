"""No. 25 at blue hour. The water has been brought up for the night.

Freshly folded linen, a sea sponge and an enamel ewer for the draining
board basin at the sash. Original wheel profiles, bent spout, textiles and
fittings drawn for Borrow the Moon with the common kit. No external assets.
"""

from math import copysign, cos, pi, sin, tau

from drapery import drape, hanging
from furniture import shelf, table
from pigments import material
from shapes import ball, box, lathe, mesh, middle, rod, wire
from vessels import vessel


_MILK = "glaze:#ecebdd"
_COBALT = "glaze:#1b3651"
_CHESTNUT = "darkwood:#543a30"
_LATEN = "brass:#926739"
_TOP = -.254


def _enamel(p, profile, bands):
    # Put the blue slip on the same continuous surface as the white enamel.
    pot = lathe(p, profile, _MILK, n=56)
    pot.data.materials.append(material(_COBALT))
    for face in pot.data.polygons:
        if any(a < face.center.z < b for a, b in bands):
            face.material_index = 1
    return pot


def _linen(p, w, d, h, spin, cloth, roll=False):
    # The folded pieces flatten under each other. Leave a soft crown on the
    # top roll and carry both woven selvage stripes around the same surface.
    x, y, z = p
    c, s = cos(spin), sin(spin)

    def at(u, v, rise):
        return x + c*u - s*v, y + s*u + c*v, z + rise

    sections = [(-.50, .84), (-.493, .95), (-.477, 1), (-.39, 1),
                (-.27, 1), (-.12, 1), (0, 1), (.14, 1), (.265, 1),
                (.31, 1), (.342, 1), (.358, 1), (.385, 1), (.47, 1),
                (.493, .95), (.50, .84)]
    verts, faces = [], []
    n = 32
    for k, (u, taper) in enumerate(sections):
        for i in range(n):
            a = tau*i/n
            v, rise = cos(a), sin(a)
            if not roll:
                v = copysign(abs(v)**.26, v)
                rise = copysign(abs(rise)**.45, rise)
            fullness = taper * (1 + .026*sin(9*u + 3*a) + .017*cos(19*u - a))
            verts.append(at(w*u, d*.5*fullness*v, h*.5*fullness*rise))
            if k:
                j, l = (k-1)*n+i, (k-1)*n+(i+1)%n
                faces.append((j, l, l+n, j+n))
    faces.append(tuple(reversed(range(n))))
    faces.append(tuple(range(len(verts)-n, len(verts))))
    textile = mesh(verts, faces, cloth, smooth=True)
    if roll:
        textile.data.materials.append(material("linen:#354c63"))
        for row in (8, 10):
            for i in range(n):
                textile.data.polygons[row*n+i].material_index = 1
        # The slightly raised return shows which end the towel unrolls from.
        path = []
        for i in range(70):
            a, r = .24*i, .047+.0055*i
            path.append(at(.50*w, r*d*cos(a), r*h*sin(a)))
        wire(path, .0031, "linen:#bdb6a1")


def _towels():
    for x, y, rise, w, d, spin, cloth in (
        (-.085, .69, .010, .258, .214, .033, "linen:#c1beb0"),
        (-.087, .69, .029, .25, .208, .042, "linen:#c1beb0"),
        (-.079, .688, .047, .232, .202, -.063, "linen:#eee5d1"),
        (-.076, .691, .065, .229, .196, -.04, "linen:#eee5d1"),
    ):
        _linen((x, y, _TOP+rise), w, d, .020, spin, cloth)
    _linen((-.084, .682, _TOP+.122), .208, .114, .10, -.54,
           "linen:#ede8d9", roll=True)


def _ewer():
    x, y, z = .149, .693, _TOP
    turn = .19
    pot = _enamel((x, y, z), [
        (0, .005), (.043, .005), (.047, 0), (.056, 0), (.060, .003),
        (.062, .007), (.062, .012), (.059, .016), (.05, .021),
        (.051, .03), (.069, .048), (.078, .072), (.082, .104),
        (.080, .127), (.074, .148), (.058, .177), (.049, .198),
        (.047, .206), (.047, .211), (.045, .214), (.043, .236),
        (.044, .256), (.048, .269), (.056, .285), (.061, .29),
        (.062, .295), (.062, .300), (.059, .303), (.056, .303),
        (.054, .3), (.054, .295), (.049, .287), (.041, .268),
        (.037, .255), (.036, .228), (.04, .198), (.05, .175),
        (.067, .145), (.074, .104), (.07, .074), (.06, .054), (0, .049),
    ], ((.007, .012), (.206, .211), (.2949, .3031)))
    # Draw both sides of the open lip into a pouring point, bending the
    # enamel stripe with the spout.
    for point in pot.data.vertices:
        u, v, height = point.co
        if height > .235:
            pull = ((height-.235)/.068)**2 * max(0, -u/(u*u+v*v)**.5)**6
            point.co.x -= .045*pull
            point.co.z += .022*pull
    pot.data.update()
    pot.rotation_euler.z = turn

    def at(reach, rise):
        return x+reach*cos(turn), y+reach*sin(turn), z+rise

    wire([at(a, b) for a, b in (
        (.043, .244), (.081, .267), (.115, .273), (.137, .254),
        (.14, .218), (.128, .182), (.084, .132), (.077, .115),
    )], .012, _MILK, smooth=True)
    ball(at(.049, .247), (.027, .035, .047), _MILK, (0, -.26, turn))
    ball(at(.079, .119), (.022, .03, .042), _MILK, (0, .31, turn))


def _stand():
    # The real basin sits on the draining board in front of this stand.
    table((-.032, .698, -.916), .806, .312, .662, _CHESTNUT)
    drape((-.319, .542, _TOP), .153, .291, .306, "linen:#e5e3d9", seed=83)
    _towels()
    _ewer()
    # An oval pewter dish and a salt-stained, irregular natural sponge.
    dish = lathe((-.312, .631, _TOP+.002), [
        (0, 0), (.044, 0), (.052, .004), (.061, .018), (.06, .022),
        (.056, .023), (.046, .011), (.037, .008), (0, .008),
    ], "pewter:#524d47", n=28, rot=(0, 0, -.2))
    dish.scale.y = .723
    sponge = ball((-.313, .632, _TOP+.033), (.088, .056, .05),
                  "rope:#c79555", (0, 0, -.27), n=32)
    for pt in sponge.data.vertices:
        u, v, q = pt.co
        pt.co *= 1 + .10*sin(119*u+87*v)*cos(196*q) + .07*sin(291*v+399*q-163*u)
    sponge.data.update()


def _mirror():
    # Tarnished oval plate backed by walnut. Broad, rough pewter keeps its
    # pale reflection diffuse even under an oblique window light.
    x, y, z = .009, 1.487, .063
    stretch = 1.233

    def oval(profile, finish):
        piece = lathe((x, y, z), profile, finish, n=64, rot=(pi/2, 0, 0))
        piece.scale.y = stretch

    wire([(-.187, 1.487, .359), (x-.008, 1.473, .601),
          (.205, 1.487, .359)], .005, "leather:#5f4e3b")
    rod((x-.008, 1.50, .597), (x-.008, 1.464, .597), .006, "iron")
    ball((x-.008, 1.463, .597), (.023, .013, .023), _LATEN)
    oval([(0, 0), (.338, 0), (.346, .005), (.348, .016), (.344, .029),
          (.337, .032), (.333, .029), (.325, .039), (.315, .042),
          (.305, .039), (.294, .027), (.291, .021), (0, .021)], _CHESTNUT)
    oval([(.286, .022), (.292, .024), (.298, .03), (.298, .034),
          (.294, .036), (.29, .035), (.286, .031), (.286, .022)], _LATEN)
    oval([(0, .021), (.289, .021), (.289, .025), (.282, .028),
          (.264, .0286), (.159, .029), (0, .0292)], "pewter:#675e53")
    # A little foxing around the bottom where water has reached the silver.
    for angle, width in ((3.76, .015), (3.84, .009), (4.2, .037),
                         (4.41, .012), (4.49, .006), (5.35, .019), (.54, .01)):
        for j in range(3):
            a, r = angle+j*width, .282-.003*sin(j+angle)
            ball((x+r*cos(a), y-.028, z+stretch*r*sin(a)),
                 (.004+.1*width, .0016, width/(1+j)), "pewter:#473d39",
                 (0, -a, 0), n=8)


def _pegs():
    box((.63, 1.486, .326), (.488, .028, .088), "oak:#815938", .009)
    for x in (.454, .625, .799):
        lathe((x, 1.477, .32), [
            (0, 0), (.021, 0), (.018, .012), (.01, .018), (.009, .048),
            (.015, .059), (.017, .064), (.015, .071), (.008, .075), (0, .076),
        ], "endwood:#966b47", n=14, rot=(1.394, 0, 0))
    # The towel rail sits below the coat pegs, away from the bright pitcher.
    hanging((.624, 1.5, .185), .362, .548, "linen:#c1b498", seed=19)
    # Short bath brush suspended by its leather thong.
    wire([(.42, 1.428, .211), (.421, 1.425, .268), (.451, 1.424, .341),
          (.472, 1.425, .317), (.455, 1.427, .272), (.424, 1.43, .211)],
         .0034, "leather", smooth=True)
    rod((.421, 1.428, .224), (.387, 1.427, -.055), .012, "oak", .016)
    ball((.38, 1.426, -.085), (.079, .029, .143), "oak", (0, .137, 0))
    ball((.38, 1.447, -.085), (.076, .033, .138), "rope:#997858", (0, .137, 0))


def _toiletries():
    shelf((-.632, 1.50, -.097), .468, .174, "oak:#80573b")
    vessel((-.753, 1.403, -.097), "bottle", .222, "glass:#5c4928")
    vessel((-.65, 1.427, -.097), "tin", .081, "pewter")
    vessel((-.528, 1.391, -.097), "bottle", .144, "glass:#3d6564")
    # A shaving mug, turned away from the other vessels.
    vessel((-.629, 1.364, -.097), "mug", .074, "glaze:#82958c", spin=-.28)


def _duckboard():
    # Top at -.916, under all four feet of the near stand.
    for x in (-.476, -.024, .428):
        box((x, .807, -.974), (.062, .742, .052), "endwood:#73563d", .005)
    for i in range(8):
        box((-.024, .474+.095*i, -.932), (1.083, .087, .032),
            "oak:#8b6b50" if i in (2, 6) else "oak:#806149", .004)


def build():
    _mirror()
    _pegs()
    _toiletries()
    _duckboard()
    with middle():
        _stand()
