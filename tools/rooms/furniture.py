"""Joinery for Borrow the Moon's working households, in metres.

Original cut profiles, turnings and fittings drawn here for this village.
No external models, textures, scanned or traced parts. The tables and cabinets
occupy w by d by h from bottom centre, including overhang and pull clearance.
The wall shelf occupies w by d, dropping .80d below its top. Three-legged
stools fit in a cylinder of radius .42h, including the splayed feet.
"""

from math import cos, pi, sin, tau

from shapes import ball, box, lathe, mesh, rod, wire


_BRONZE = "brass:#956236"
_PEG = "endwood:#65412d"
_TURN = (
    (0, 0), (.55, 0), (.63, .018), (.69, .052), (.63, .082),
    (.46, .115), (.43, .18), (.6, .23), (.6, .29), (.45, .315),
    (.48, .33), (.39, .35), (.34, .48), (.40, .55), (.53, .595),
    (.72, .625), (.86, .67), (.88, .71), (.81, .75), (.55, .79),
    (.62, .805), (.62, .825), (.47, .85), (.52, .91), (.84, .97),
    (.84, 1), (0, 1),
)


def _upright(mat):
    if isinstance(mat, str):
        kind, _, tint = mat.partition(":")
        if kind in ("oak", "ash", "darkwood"):
            if not tint:
                tint = {"oak": "#8c5031", "ash": "#ad7a50", "darkwood": "#583426"}[kind]
            return "endwood:" + tint
    return mat


def _turn(p, r, h, mat, profile=_TURN, rot=(0, 0, 0)):
    lathe(p, [(a * r, b * h) for a, b in profile], _upright(mat), n=16, rot=rot)


def _cut(p, path, thickness, mat, spin=0):
    """Saw a solid from a counterclockwise XZ pattern and ease its edges."""
    n = len(path)
    verts = [(x, side * thickness, z) for side in (-.5, .5) for x, z in path]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2*n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i+n, j+n, j))
    board = mesh(verts, faces, mat)
    board.location = p
    board.rotation_euler = (0, 0, spin)
    bevel = board.modifiers.new("Eased arris", "BEVEL")
    bevel.width = min(.0025, thickness * .11)
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = .58
    bevel.use_clamp_overlap = True


def _curve(path, b, c, d):
    a = path[-1]
    for i in range(1, 7):
        t = i / 6
        u = 1 - t
        path.append(tuple(u**3*v + 3*u*u*t*w + 3*u*t*t*x + t**3*y
                          for v, w, x, y in zip(a, b, c, d)))


def _apron(p, w, d, h, mat, arch=False):
    # Mirrored saw cut, a little drop at the centre on the low furniture.
    half = [(0, -.30 if arch else -.78)]
    _curve(half, (.08, half[0][1]), (.13, -.38), (.20, -.38))
    _curve(half, (.275, -.38), (.28, -.62), (.345, -.56))
    _curve(half, (.425, -.49), (.39, -1), (.48, -1))
    path = [(-.5, 0), (-.5, -1)] + [(-x, z) for x, z in half[:0:-1]]
    path.extend(half + [(.5, -1), (.5, 0)])
    _cut(p, [(x*w, z*h) for x, z in path], d, mat)


def shelf(p, w, d, mat="oak", wall="back"):
    """Top at p, running along the wall and projecting d into the room."""
    x, y, z = p
    angle = {"back": 0, "left": pi/2, "right": -pi/2}[wall]
    c, s = cos(angle), sin(angle)
    rot = (0, 0, angle)

    def at(u, reach, drop):
        return x + c*u + s*reach, y + s*u - c*reach, z - drop

    t = min(.13*d, .048*w, .033)
    box(at(0, .5*d, t/2), (w, d, t), mat, .19*t, rot)
    box(at(0, .94*d, 1.07*t), (.98*w, .084*d, .45*t), mat, .19*t, rot)
    # Each corbel is one sawn ogee, with its own heel block and drawbore pin.
    path = [(-.88, 0), (-.88, -.065)]
    _curve(path, (-.88, -.18), (-.65, -.125), (-.59, -.21))
    _curve(path, (-.46, -.39), (-.57, -.42), (-.34, -.49))
    _curve(path, (-.19, -.53), (-.26, -.67), (-.09, -.67))
    path.append((-.09, 0))
    for u in (-.34*w, .34*w):
        box(at(u, .05*d, .40*d+.5*t), (1.6*t, .1*d, .80*d-t), _upright(mat), .13*t, rot)
        _cut(at(u, 0, t), [(a*d, b*d) for a, b in path], 1.17*t, mat, angle + pi/2)
        rod(at(u-.61*t, .44*d, t+.14*d), at(u+.61*t, .44*d, t+.14*d), .16*t, _PEG, n=10)


def stool(p, h, mat="ash", spin=0.0):
    """Tripod with a worn dished seat, through tenons and foot rails."""
    x, y, z = p
    profile = [(0, .882), (.283, .882), (.313, .897), (.356, .908),
               (.37, .93), (.37, .972), (.355, .993), (.325, 1),
               (.29, .998), (.17, .984), (0, .98)]
    lathe(p, [(a*h, b*h) for a, b in profile], mat, n=40, rot=(0, 0, spin))
    rails = []
    for i in range(3):
        angle = spin + tau*i/3 - pi/2
        c, s = cos(angle), sin(angle)
        foot = (x + c*.369*h, y + s*.369*h, z + .55*.071*h*sin(.172))
        _turn(foot, .071*h, .938*h, mat, rot=(0, -.172, angle))
        rails.append((x + c*.329*h, y + s*.329*h, z + .246*h))
        u, v = x + c*.208*h, y + s*.208*h
        rod((u, v, z+.96*h), (u, v, z+.991*h), .031*h, _PEG)
    for i in range(3):
        rod(rails[i-1], rails[i], .021*h, mat, n=10)


def table(p, w, d, h, mat="oak"):
    """Planked work table, pinned aprons and a low H stretcher."""
    x, y, z = p
    t = min(.060*h, .12*d, .08*w)
    r = min(.066*h, .094*d, .05*w)
    a, b = .5*w - 1.42*r, .5*d - 1.48*r
    shoulder = h - t - .14*h
    # Unequal board widths. Shallow joints only, to keep the top usable.
    for start, end in ((-.5, -.10), (-.10, .213), (.213, .5)):
        box((x, y + d*(start+end)/2, z+h-t/2),
            (w, (end-start)*d, t), mat, min(.004, .13*t))
    for u in (x-a, x+a):
        for v in (y-b, y+b):
            _turn((u, v, z), r, shoulder, mat)
            box((u, v, z+shoulder+.07*h), (1.75*r, 1.75*r, .14*h), _upright(mat))
        box((u, y, z+shoulder+.087*h), (r, 2*b, .106*h), mat)
        rod((u, y-b-.9*r, z+shoulder+.095*h), (u, y-b, z+shoulder+.095*h),
            .155*r, _PEG, n=10)
        rod((u, y-b, z+.26*shoulder), (u, y+b, z+.26*shoulder), .38*r, mat)
    rod((x-a, y, z+.26*shoulder), (x+a, y, z+.26*shoulder), .34*r, mat)
    box((x, y+b, z+shoulder+.087*h), (2*a, r, .106*h), mat)
    _apron((x, y-b, z+h-t), 2*a, 1.1*r, .139*h, mat)


def _drawers(p, w, d, h, mat):
    x, y, z = p
    # Graduated drawers with hanging bails and twin top tills.
    for lo, hi in ((0, .407), (.407, .743), (.743, 1)):
        for side in ((-1, 1) if hi == 1 and w > .9*h else (0,)):
            u = x + side*.25*w
            a, b = (.488 if side else .99)*w, (hi-lo-.015)*h
            v = z + .5*(hi+lo)*h
            box((u, y-.392*d, v), (a, .048*d, b), mat, .007)
            box((u, y-.421*d, v), (.92*a, .021*d, .77*b), mat, .006)
            e = min(.156*a, .205*d, .43*b)
            r = min(.046*d, .106*b, .37*e)
            for sign in (-1, 1):
                ball((u + sign*e, y-.436*d, v+.07*b), (2*r, .035*d, 2*r), _BRONZE)
            wire([(u+i*e, y-j*d, v+k*b) for i, j, k in
                  ((-1, .444, .07), (-.89, .464, -.11), (0, .473, -.195),
                   (.89, .464, -.11), (1, .444, .07))], .29*r, "brass", smooth=True)


def _doors(p, w, d, h, mat):
    x, y, z = p
    a = .49*w
    rail = min(.13*a, .13*h)
    for side in (-1, 1):
        u, v = x + side*.25*w, z + .5*h
        box((u, y-.389*d, v), (a, .04*d, h), "darkwood")
        box((u, y-.409*d, v), (a-2.43*rail, .042*d, h-2.44*rail), mat, .012)
        for sign in (-1, 1):
            box((u+sign*(a-rail)/2, y-.419*d, v),
                (rail, .044*d, h), _upright(mat), .004)
            box((u, y-.419*d, v+sign*(h-rail)/2), (a-2*rail, .044*d, rail), mat)
            # Blackened pintles at the outer edge of each leaf.
            left = u + side*(a/2-.03*rail)
            rise = v + sign*.33*h
            rod((left, y-.441*d, rise-.048*h), (left, y-.441*d, rise+.048*h),
                min(.019*d, .22*rail), "iron")
        knob = u - side*(a-rail)/2
        r = min(.042*d, .39*rail)
        ball((knob, y-.441*d, v+.09*h), (2.3*r, .033*d, 3.7*r), _BRONZE)
        ball((knob, y-.47*d, v+.09*h), (2*r, .055*d, 2*r), "brass")


def _hutch(p, w, d, h, mat):
    x, y, z = p
    # Beaded backboards sit in shadow behind the open display bays.
    for i in range(5):
        box((x+(i-2)*.18*w, y+.415*d, z+.67*h),
            (.18*w, .077*d, .6*h), _upright(mat), .004)
    for side in (-1, 1):
        u = x + side*.445*w
        box((u, y+.04*d, z+.67*h), (.06*w, .81*d, .60*h), _upright(mat))
        _turn((u, y-.38*d, z+.37*h), min(.036*w, .085*d), .605*h, mat)
    for height in (.58, .77):
        box((x, y, z+(height-.008)*h), (.844*w, .825*d, .016*h), mat, .005)
        box((x, y-.40*d, z+(height-.016)*h), (.84*w, .046*d, .01*h), mat, .004)
    _apron((x, y-.386*d, z+.969*h), .89*w, .067*d, .054*h, mat, arch=True)
    box((x, y, z+.973*h), (.968*w, .942*d, .016*h), mat, .007)
    box((x, y, z+.99*h), (w, d, .02*h), mat, .008)


def dresser(p, w, d, h, mat="oak", style=0):
    """Bun-foot chest (0), panel cupboard (1) or open dresser (2).

    Display surfaces on style 2 are at .37h, .58h and .77h with clear heights
    .18h, .16h and .14h within a centred rectangle .82w by .70d.
    """
    x, y, z = p
    height = .37*h if style == 2 else h
    t = min(.058*height, .093*d, .063*w)
    r = min(.057*w, .102*d, .088*height)
    bun = ((0, 0), (.59, 0), (.63, .13), (.52, .22), (.85, .35), (1, .56),
           (.98, .70), (.85, .8), (.67, .83), (.84, .92), (.84, 1), (0, 1))
    for side in (-1, 1):
        for v in (y-.33*d, y+.33*d):
            _turn((x+side*.40*w, v, z), r, .136*height, mat, bun)
    _apron((x, y-.376*d, z+.14*height), .846*w, .071*d, .097*height, mat)
    box((x, y, z+.15*height), (.95*w, .904*d, .052*height), mat, .009)
    case = .824*height - 1.53*t
    base = z + .176*height
    box((x, y+.035*d, base+.5*case), (.912*w, .82*d, case), "darkwood")
    for side in (-1, 1):
        box((x+side*.438*w, y+.01*d, base+.5*case),
            (.067*w, .891*d, case), _upright(mat), .004)
    front = _drawers if style == 0 else _doors
    front((x, y, base+.009*case), .802*w, d, .982*case, mat)
    box((x, y, z+height-1.265*t), (.959*w, .931*d, .53*t), mat, .008)
    box((x, y, z+height-.5*t), (w, d, t), mat, .007)
    if style == 2:
        _hutch(p, w, d, h, mat)
