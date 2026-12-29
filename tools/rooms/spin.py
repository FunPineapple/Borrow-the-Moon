"""No. 26, the spinner's room after dusk. A Saxony wheel, fleece and hanks.

Original measured profiles, wicker, yarn paths and sculpted wool made for
Borrow the Moon with the shared geometry primitives. No imported assets.
"""

from math import cos, pi, sin, sqrt, tau
from random import Random

from shapes import ball, box, lathe, mesh, rod, wire


WALNUT = "darkwood:#5d3221"
PLUM = "oak:#8b4c2d"
FLAX = "linen:#e2d4b3"
WILLOW = "ash:#be8655"
HUB = .012
SPINDLE = -.545
Y = 1.17
RIM = .346
WHORL = .071
AXLE = (-pi/2, 0, 0)


def _baluster(a, b, r, wood):
    from mathutils import Vector

    delta = Vector(b)-Vector(a)
    rot = Vector((0, 0, 1)).rotation_difference(delta).to_euler()
    lathe(a, [(d*r, f*delta.length) for d, f in
              ((0, 0), (.79, 0), (.88, .03), (.85, .066), (.58, .118),
               (.5, .155), (.72, .22), (.74, .25), (.59, .26),
               (.51, .58), (.62, .72), (.93, .8), (.91, .833),
               (.78, .85), (.98, .86), (1, .91), (.78, .97),
               (.78, 1), (0, 1))], wood, n=16, rot=rot)


def _wheel():
    # The stepped rim has two thin lips holding the drive band.
    profile = [(.308, -.026), (.311, -.035), (.339, -.035),
               (.351, -.028), (.351, -.012), (RIM, -.006),
               (RIM, .006), (.351, .012), (.351, .028), (.339, .035),
               (.311, .035), (.308, .026), (.308, -.026)]
    lathe((HUB, Y, 0), profile, WALNUT, n=64, rot=AXLE)
    for radius, mat, thickness in ((.338, PLUM, .005), (.318, "ash", .002)):
        wire([(HUB+radius*cos(i*tau/64), Y-.035, radius*sin(i*tau/64))
              for i in range(64)], thickness, mat, closed=True)
    for i in range(8):
        a = tau*(i+.35)/8
        _baluster((HUB+.041*cos(a), Y, .041*sin(a)),
                  (HUB+.312*cos(a), Y, .312*sin(a)), .022, PLUM)
    lathe((HUB, Y, 0), [(0, -.077), (.044, -.077), (.05, -.065),
                        (.045, -.059), (.061, -.037), (.068, -.019),
                        (.068, .019), (.061, .037), (.045, .059),
                        (.05, .065), (.044, .077), (0, .077)],
          PLUM, n=28, rot=AXLE)
    rod((HUB, Y-.16, 0), (HUB, Y+.15, 0), .017, "iron")
    rod((HUB, Y-.15, 0), (HUB, Y-.131, 0), .033, "brass")
    # Pitman between the crank and the outer end of the footboard.
    rod((HUB, Y-.15, 0), (HUB+.067, Y-.15, .045), .015, "iron")
    rod((HUB+.067, Y-.19, .045), (HUB+.067, Y-.14, .045), .016, "brass")
    _baluster((HUB+.067, Y-.17, .045), (.102, Y-.17, -.872), .018, PLUM)


def _frame():
    box((-.238, Y, -.425), (.974, .285, .102), PLUM, .024)
    box((-.238, Y, -.456), (.937, .292, .02), WALNUT, .007)
    for x, foot, reach in ((-.567, -.663, .19), (.139, .226, .18),
                           (-.069, -.034, -.245)):
        _baluster((foot, Y-reach, -.995), (x, Y-reach*.43, -.459),
                  .053, WALNUT)
        ball((foot, Y-reach, -.977), (.09, .084, .046), PLUM)
    # Treadle hinge mounted between the legs.
    rod((-.65, Y-.17, -.902), (.21, Y-.17, -.902), .018, WALNUT)
    box((-.138, Y-.17, -.872), (.55, .145, .033), PLUM, .01)
    for x in (-.349, .081):
        box((x, Y-.17, -.897), (.031, .074, .06), "iron", .007)
    # The uprights straddle the large wheel, each ending in a turned cap.
    for dy in (-.106, .106):
        _baluster((HUB, Y+dy, -.383), (HUB, Y+dy, .028), .04, WALNUT)
        ball((HUB, Y+dy, .032), (.063, .061, .084), PLUM)


def _flyer():
    box((SPINDLE, Y, -.345), (.209, .259, .076), WALNUT, .012)
    _baluster((SPINDLE, Y, -.309), (SPINDLE, Y, -.176), .063, PLUM)
    box((SPINDLE, Y, -.169), (.085, .422, .063), PLUM, .013)
    for dy in (-.173, .173):
        _baluster((SPINDLE, Y+dy, -.164), (SPINDLE, Y+dy, .026), .03, WALNUT)
        ball((SPINDLE, Y+dy, .045), (.058, .057, .058), PLUM)
    rod((SPINDLE, Y-.259, 0), (SPINDLE, Y+.212, 0), .015, "brass")
    # Flanges, flyer hooks and a bobbin filling with newly spun yarn.
    lathe((SPINDLE, Y, 0), [(0, -.144), (.058, -.144), (.058, -.132),
                            (.022, -.128), (.022, -.039), (.055, -.036),
                            (.058, -.023), (.072, -.016), (WHORL, .016),
                            (.041, .019), (0, .019)], WALNUT, rot=AXLE)
    rod((SPINDLE, Y-.127, 0), (SPINDLE, Y-.037, 0), .046, FLAX, .039)
    wire([(SPINDLE+s*.091, Y-.146, 0) for s in (-1, 1)], .013, PLUM)
    for s in (-1, 1):
        rod((SPINDLE+s*.09, Y-.146, 0), (SPINDLE+s*.09, Y-.017, 0),
            .014, WALNUT, .01)
        for k in range(3):
            y = Y-.112+.038*k
            rod((SPINDLE+s*.09, y, 0), (SPINDLE+s*.074, y, .014), .004, "brass")
    # The two straight stretches of the band meet the wheels tangentially.
    c = -(RIM-WHORL)/(HUB-SPINDLE)
    for s in (-1, 1):
        t = s*sqrt(1-c*c)
        rod((SPINDLE+c*WHORL, Y, t*WHORL), (HUB+c*RIM, Y, t*RIM),
            .005, "rope:#9d753e")


def _tuft(p, size, phase):
    # A low, uneven cloud with crimped edges. Separate locks catch the light.
    x, y, z = p
    a, b, c = size
    n = 20
    verts = [(x, y, z-c)]
    for j in range(1, 12):
        lat = pi*(j/12-.5)
        for i in range(n):
            lon = tau*i/n
            bend = .11*sin(5*lon+phase-4*lat)+.072*cos(8*lat+phase+3*lon)
            r = cos(lat)*(1+bend)
            verts.append((x+a*r*cos(lon), y+b*r*sin(lon),
                          z+c*sin(lat)*(1+bend*cos(lat))))
    verts.append((x, y, z+c))
    faces = []
    for i in range(n):
        k = (i+1) % n
        faces.append((0, 1+k, 1+i))
        for j in range(10):
            start = 1+n*j
            faces.append((start+i, start+k, start+n+k, start+n+i))
        faces.append((1+10*n+i, 1+10*n+k, len(verts)-1))
    mesh(verts, faces, "velvet:#eee3c9", True)


def _basket():
    x, y, z = -.604, .71, -.51
    # Low three-legged stand. Keep the seat in contact with the basket.
    for a in (.53, 2.63, 4.72):
        _baluster((x+.18*cos(a), y+.18*sin(a), -.999),
                  (x+.124*cos(a), y+.124*sin(a), z-.041), .032, PLUM)
    rod((x, y, z-.058), (x, y, z), .19, WALNUT, n=32, bevel=.011)
    lathe((x, y, z), [(0, 0), (.158, 0), (.212, .158), (.222, .297),
                      (.203, .297), (.189, .171), (.131, .02), (0, .02)],
          "rope:#986138", n=32)
    for i in range(24):
        a = tau*i/24
        wire([(x+r*cos(a), y+r*sin(a), z+t)
              for t, r in ((.014, .161), (.154, .21), (.3, .221))], .007, WILLOW)
    for i in range(16):
        h = .014+.0185*i
        r = min(.16+.345*h, .203+.07*h)
        pts = []
        for j in range(72):
            a = tau*j/72
            radius = r+.008*cos(12*a+pi*i)
            pts.append((x+radius*cos(a), y+radius*sin(a), z+h))
        wire(pts, .008, WILLOW if i % 4 else "oak", closed=True)
    wire([(x+.22*cos(tau*i/48), y+.22*sin(tau*i/48), z+.298)
          for i in range(48)], .016, "oak", closed=True)
    rand = Random(226)
    _tuft((x, y, z+.166), (.19, .19, .09), 0)
    for i in range(7):
        a = tau*i/7
        _tuft((x+.127*cos(a), y+.127*sin(a), z+rand.uniform(.234, .293)),
              (.087, .087, rand.uniform(.083, .118)), 2*i)
    _tuft((x-.022, y, z+.3), (.133, .117, .112), 1.7)
    # A tapered draw of wool twists into the brass orifice.
    for i in range(2):
        points = []
        for j in range(24):
            t = j/23
            angle = pi*i+11*t
            r = .016*(1-t)
            points.append((x+(SPINDLE-x)*t+.071*sin(pi*t)+r*cos(angle),
                           y+(Y-.258-y)*t+r*sin(angle), -.144+.144*t))
        wire(points, .007, FLAX)


def _hanks():
    box((.671, 1.476, .477), (.441, .048, .082), "oak", .01)
    for x, h, mat in ((.573, .651, "velvet:#994730"), (.772, .479, "linen:#395e57")):
        rod((x, 1.467, .484), (x, 1.332, .494), .015, WALNUT)
        ball((x, 1.323, .494), (.046, .048, .044), WILLOW)
        for j in range(5):
            pts = []
            for i in range(48):
                t = i*tau/48
                f = .5-.5*cos(t)
                angle = 5*f+j*tau/5
                pts.append((x+.059*sin(t)*cos(4*f)+.018*cos(angle),
                            1.385+.055*sin(t)*sin(4*f)+.018*sin(angle),
                            .521-h*f+.008*sin(j)))
            wire(pts, .015, mat, closed=True)
        for f in (.173, .823):
            wire([(x+.075*cos(i*tau/24), 1.385+.061*sin(i*tau/24), .521-f*h)
                  for i in range(24)], .008, "rope", closed=True)


def build():
    _frame()
    _wheel()
    _flyer()
    _basket()
    _hanks()
