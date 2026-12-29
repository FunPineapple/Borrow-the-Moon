"""Borrow the Moon • a harbour's crockery, bottles and hand-bound volumes.

Original metric turnings, pulled handles, slip decoration and bindings designed
here for the workshop interiors. No scanned models, external maps or fonts.

All origins rest on the supporting surface. Approximate clearance *radii* in
units of h, before spin, with extra horizontal reach in parentheses

    jug .34 (+.52)    bottle .16    tin .38       jar .38
    mug .40 (+.70)    bowl .98      vase .28      plate 2.65
    teapot .57 (-.99,+.88)          amphora .30 (+/-.39)
    spool .38         decanter .28

Book dimensions include covers. A positive lean inclines the head to +X.
Three volumes laid down together fit within the given w by d by h.
"""

from math import cos, hypot, pi, sin, tau
from random import Random

from shapes import ball, box, lathe, mesh, wire
from pigments import material


_CLAY = "pottery:#aa603b"
_BISCUIT = "pottery:#c18f64"
_SLIP = "glaze:#e1c99e"
_INK = "glaze:#334e61"
_KELP = "glaze:#315954"
_BRONZE = "brass:#936a3c"
_FOXED = "paper:#cdab73"
_DEFAULT = {
    "jug": "glaze:#9b552f", "bottle": "glass:#394f35",
    "tin": "paint:#395658", "jar": "pottery:#d3b381",
    "mug": "glaze:#577979", "bowl": "glaze:#c8b894",
    "teapot": "glaze:#47645b", "vase": "glaze:#788f8a",
    "plate": "glaze:#d3c6a7", "amphora": "pottery:#ae5731",
    "spool": "linen:#b69b6d", "decanter": "glass:#638584",
}


def _colour(obj, strips, n):
    """Assign one finish per strip of n faces without separate decal objects."""
    slots = list(obj.data.materials)
    indices, used = [], {}
    for finish in strips:
        if finish not in used:
            m = material(finish)
            if m not in slots:
                slots.append(m)
                obj.data.materials.append(m)
            used[finish] = slots.index(m)
        indices.extend([used[finish]] * n)
    obj.data.polygons.foreach_set("material_index", indices)


def _pull(p, h, spin, path, finish, lip=False):
    """Sweep a flattened strap in the XZ plane, or return inside a spout.

    Each node carries x, z, half thickness in the bend, and half breadth.
    The return uses the original transverse axes so the bore faces inwards.
    """
    n = 16 if lip else 10
    rings = []
    for i, (x, z, a, b) in enumerate(path):
        prev = path[max(0, i - 1)]
        nxt = path[min(i + 1, len(path) - 1)]
        dx, dz = nxt[0] - prev[0], nxt[1] - prev[1]
        length = hypot(dx, dz)
        rings.append((x, z, a, b, dz / length, -dx / length))
    if lip:
        rings.extend((x, z, a - .018, b - .018, nx, nz)
                     for x, z, a, b, nx, nz in reversed(rings[:]))
    verts, faces = [], []
    for x, z, a, b, nx, nz in rings:
        for j in range(n):
            angle = tau * j / n
            r = a * cos(angle)
            verts.append((h * (x + nx * r), h * b * sin(angle), h * (z + nz * r)))
    for i in range(len(rings) - 1):
        for j in range(n):
            a = i * n + j
            b = i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    if not lip:
        faces.append(tuple(reversed(range(n))))
        faces.append(tuple(range(len(verts)-n, len(verts))))
    obj = mesh(verts, faces, finish, smooth=True)
    obj.location = p
    obj.rotation_euler.z = spin
    if lip:
        count = len(path)
        _colour(obj, [finish] * (count - 2) + [_SLIP] * 2 + [_KELP] * (count - 1), n)


def vessel(p, kind, h, mat=None, spin=0.0):
    """Build one pot at bottom centre p. mat overrides its principal finish."""
    m = _DEFAULT[kind] if mat is None else mat
    rot = (0, 0, spin)
    c, s = cos(spin), sin(spin)

    def at(x, y, z):
        return (p[0] + h * (c * x - s * y), p[1] + h * (s * x + c * y), p[2] + h * z)

    def turn(rows, n=28):
        # Third entries start a new material at this ring. The continuous
        # wall has an actual inner surface and rolled edge on all open pots.
        finish = m
        strips = []
        for row in rows[:-1]:
            if len(row) == 3:
                finish = row[2]
            strips.append(finish)
        obj = lathe(p, [(row[0] * h, row[1] * h) for row in rows], strips[0], n, rot)
        if any(f != strips[0] for f in strips):
            _colour(obj, strips, n)
        return obj

    if kind == "jug":
        body = turn([
            (0,.026,_CLAY), (.176,.026), (.184,0), (.222,0), (.236,.017),
            (.236,.044), (.222,.059,m), (.242,.079), (.286,.135),
            (.326,.221), (.339,.317), (.335,.416), (.315,.509),
            (.296,.553,_SLIP), (.289,.567,m), (.281,.583,_SLIP),
            (.251,.633,m), (.210,.691), (.183,.759), (.182,.835),
            (.203,.898), (.218,.928,_SLIP), (.219,.946), (.205,.954),
            (.191,.947,m), (.188,.924), (.161,.846), (.159,.752),
            (.181,.686), (.263,.563), (.303,.441), (.312,.314),
            (.289,.209), (.218,.108), (.174,.086), (0,.086),
        ], 36)
        # Pull just the front of the wet rim into a triangular pouring lip.
        for v in body.data.vertices:
            x, y, z = v.co
            if x < 0 and z > .81 * h:
                pull = (-x / hypot(x, y)) ** 8 * ((z / h - .81) / .144) ** 2
                v.co.x -= .110 * h * pull
                v.co.y *= 1 - .20 * pull
                v.co.z += .046 * h * pull
        body.data.update()
        _pull(p, h, spin, [
            (.171,.845,.040,.071), (.231,.858,.036,.057),
            (.333,.879,.033,.049), (.409,.869,.032,.047),
            (.464,.821,.034,.047), (.480,.740,.036,.046),
            (.462,.648,.034,.045), (.416,.574,.027,.041),
            (.343,.504,.028,.044), (.301,.473,.043,.067),
        ], m)
        ball(at(.324,0,.469), (.085*h,.113*h,.090*h), m, rot)

    elif kind == "bottle":
        turn([
            (0,.047), (.066,.042), (.107,0), (.136,0), (.151,.015),
            (.156,.048), (.155,.491), (.151,.548), (.135,.586),
            (.100,.622), (.068,.642), (.054,.678), (.051,.844),
            (.062,.850), (.062,.865), (.053,.874), (.054,.899),
            (.070,.908), (.070,.945), (.064,.957), (.042,.957),
            (.038,.932), (.038,.670), (.074,.622), (.126,.563),
            (.139,.499), (.139,.066), (.116,.042), (.070,.070), (0,.076),
        ], 24)
        turn([(0,.882,"endwood:#936139"), (.039,.882), (.044,.989),
              (.041,1), (0,1)], 12)
        # Parchment covers part of the circumference, leaving the glass visible.
        verts = []
        for i in range(13):
            a = (i - 6) * tau / 28
            r = .158
            z = .212 + .017 * sin(a) + .003 * sin(9 * a)
            for k in (0,1):
                verts.append(at(r*sin(a), -r*cos(a), z + .195*k))
        mesh(verts, [(j,j+2,j+3,j+1) for j in range(0,24,2)], _FOXED, smooth=True)
        ball(at(0,-.157,.317), (.058*h,.005*h,.084*h), "flat:#875034", rot)

    elif kind == "tin":
        turn([
            (0,.014,"pewter"), (.326,.014), (.343,0), (.365,0),
            (.378,.013), (.378,.036), (.365,.049,m), (.358,.054),
            (.358,.129,_BRONZE), (.358,.147,m), (.358,.736,_BRONZE),
            (.358,.752,m), (.358,.841,"iron"), (.367,.85), (0,.85),
        ], 32)
        turn([
            (0,.838,"pewter"), (.363,.838), (.377,.847), (.378,.868),
            (.371,.885,m), (.371,.967,"pewter"), (.363,.982),
            (.342,.987), (.326,.972,m), (.277,.972), (.267,.986),
            (.261,1), (.248,1), (.242,.987), (0,.987),
        ], 32)
        for y, w, t, finish in [(-.336,.34,.070,_BRONZE), (-.348,.285,.055,_FOXED),
                                (-.374,.067,.011,"paint:#76503b")]:
            ball(at(0,y,.45), (w*h,t*h,w*h*1.15), finish, rot)

    elif kind == "jar":
        turn([
            (0,.018,_BISCUIT), (.256,.018), (.269,0), (.316,0),
            (.333,.023), (.339,.074,m), (.365,.19), (.377,.365),
            (.372,.564,_INK), (.37,.595,m), (.368,.614,_INK),
            (.358,.668,m), (.344,.704), (.311,.738), (.272,.750),
            (.264,.78,_KELP), (.27,.8), (0,.8),
        ], 32)
        turn([
            (0,.789,_INK), (.293,.789), (.311,.797), (.315,.820),
            (.304,.836,m), (.281,.844), (.224,.876), (.127,.891),
            (.081,.894,_INK), (.054,.913), (.054,.936),
            (.084,.959), (.082,.983), (.065,1), (0,1),
        ])

    elif kind == "mug":
        turn([
            (0,.035,_BISCUIT), (.239,.035), (.251,0), (.299,0),
            (.318,.027), (.323,.094,m), (.345,.118), (.364,.228),
            (.353,.709), (.369,.843,_SLIP), (.376,.879,m),
            (.383,.916), (.398,.945,_INK), (.398,.973),
            (.384,.995), (.366,1,_SLIP), (.35,.990), (.341,.963),
            (.312,.702), (.318,.241), (.298,.153), (.263,.117), (0,.117),
        ])
        _pull(p, h, spin, [
            (.336,.815,.069,.091), (.440,.849,.053,.072),
            (.545,.850,.046,.063), (.619,.796,.046,.062),
            (.648,.706,.047,.059), (.630,.588,.042,.057),
            (.570,.460,.042,.052), (.481,.358,.035,.057),
            (.350,.308,.057,.089),
        ], m)

    elif kind == "bowl":
        turn([
            (0,.068,_BISCUIT), (.325,.068), (.34,0), (.413,0),
            (.431,.026), (.425,.098,m), (.434,.143), (.575,.231),
            (.732,.381), (.844,.583), (.887,.708,_INK),
            (.897,.747,m), (.909,.789,_INK), (.934,.883,m),
            (.946,.919), (.976,.950,_INK), (.978,.982),
            (.959,1), (.931,.995,m), (.909,.967), (.846,.761),
            (.777,.591), (.661,.398), (.516,.291), (.439,.252,_INK),
            (.390,.238,m), (.323,.227), (0,.227),
        ], 36)

    elif kind == "plate":
        turn([
            (0,.145,_BISCUIT), (1.22,.145), (1.28,0), (1.43,0),
            (1.49,.057), (1.49,.157,m), (1.63,.229), (1.89,.367),
            (2.24,.626), (2.50,.783), (2.62,.852,_INK), (2.65,.919),
            (2.62,.976), (2.56,1,m), (2.39,.929,_KELP), (2.31,.88,m),
            (2.06,.716), (1.82,.565), (1.66,.504,_INK), (1.60,.488,m),
            (1.38,.47), (0,.47),
        ], 40)

    elif kind == "teapot":
        turn([
            (0,.036,_BISCUIT), (.286,.036), (.299,0), (.363,0),
            (.381,.018), (.378,.062,m), (.454,.101), (.522,.178),
            (.562,.273), (.569,.373), (.55,.478), (.519,.544),
            (.488,.589,_SLIP), (.467,.614,m), (.451,.633,_SLIP),
            (.438,.646,m), (.368,.691), (.315,.715), (.303,.734),
            (.317,.747,_BRONZE), (.317,.765), (.299,.778),
            (.269,.775,_KELP), (.256,.749), (0,.749),
        ], 36)
        turn([
            (0,.748,_KELP), (.267,.748), (.291,.773,m), (.285,.794),
            (.262,.803), (.205,.841), (.136,.863), (.085,.864),
            (.075,.877,_BRONZE), (.052,.881), (.052,.919),
            (.084,.932,m), (.094,.958), (.083,.981),
            (.051,1), (0,1),
        ])
        _pull(p, h, spin, [
            (-.440,.282,.158,.139), (-.571,.318,.124,.116),
            (-.670,.401,.090,.086), (-.739,.512,.067,.068),
            (-.791,.625,.056,.058), (-.835,.701,.052,.057),
            (-.886,.748,.055,.059), (-.940,.776,.077,.074),
            (-.951,.782,.076,.074),
        ], m, lip=True)
        # A wide band under the thumb, fine lower end with a turned-in tail.
        _pull(p, h, spin, [
            (.343,.669,.062,.082), (.460,.706,.043,.063),
            (.612,.769,.041,.061), (.727,.779,.041,.058),
            (.795,.743,.043,.057), (.829,.674,.041,.054),
            (.822,.578,.039,.052), (.782,.481,.037,.048),
            (.722,.397,.030,.042), (.658,.346,.028,.045),
            (.540,.312,.048,.073),
        ], m)
        ball(at(.601,0,.791), (.135*h,.096*h,.068*h), m, rot)

    elif kind == "vase":
        turn([
            (0,.024,_BISCUIT), (.123,.024), (.133,0), (.184,0),
            (.194,.018,_KELP), (.190,.044), (.159,.061,m),
            (.166,.089), (.227,.160), (.269,.249), (.279,.349),
            (.266,.439), (.230,.518), (.178,.579), (.121,.624,_KELP),
            (.104,.645,m), (.095,.668,_KELP), (.089,.703,m),
            (.087,.789), (.107,.883), (.151,.949), (.177,.972,_KELP),
            (.176,.99), (.166,1), (.149,.995,m), (.128,.964),
            (.083,.884), (.065,.791), (.068,.691), (.088,.629),
            (.168,.551), (.24,.432), (.258,.337), (.235,.226),
            (.160,.128), (.110,.096), (0,.096),
        ], 32)

    elif kind == "amphora":
        turn([
            (0,.021,_CLAY), (.124,.021), (.136,0), (.172,0),
            (.185,.013), (.181,.042,_INK), (.143,.054), (.131,.076,m),
            (.15,.115), (.223,.236), (.275,.373), (.297,.501),
            (.296,.563,_INK), (.292,.591,m), (.288,.611,_INK),
            (.267,.667,m), (.241,.705), (.164,.752), (.128,.779),
            (.114,.825), (.116,.902), (.137,.944,_INK), (.167,.959),
            (.171,.98), (.159,1), (.126,1,m), (.117,.981),
            (.095,.905), (.092,.805), (.126,.753), (.221,.689),
            (.267,.581), (.271,.486), (.244,.364), (.19,.224),
            (.11,.123), (0,.123),
        ], 32)
        for sign in (-1, 1):
            _pull(p, h, spin, [(sign*x,z,a,b) for x,z,a,b in (
                (.106,.903,.031,.055), (.172,.913,.025,.036),
                (.248,.935,.026,.036), (.317,.914,.029,.037),
                (.353,.858,.030,.038), (.348,.785,.028,.034),
                (.305,.712,.026,.037), (.244,.665,.036,.053),
            )], m)

    elif kind == "spool":
        wood = "endwood:#925734"
        turn([
            (0,.025,"darkwood"), (.086,.025), (.091,0,wood),
            (.342,0), (.372,.014), (.379,.049), (.377,.085),
            (.349,.110), (.170,.110), (.170,.890), (.348,.890),
            (.376,.907), (.38,.956), (.371,.983), (.344,1),
            (.101,1,"darkwood"), (.078,.974), (.078,.891), (0,.891),
        ], 24)
        rows = [(0,.108), (.262,.108), (.307,.129)]
        # A single turning carries the individual ridges of the winding.
        for i in range(12):
            z = .151 + .060*i
            r = .324 + .009*cos(1.1*i)
            rows.extend([(r,z), (r+.001,z+.027), (r-.011,z+.043)])
        turn(rows + [(.288,.89), (0,.89)], 24)
        wire([at(.340*sin(a), -.340*cos(a), .556-.223*a)
              for a in [(i-10)*.135 for i in range(21)]], .011*h, m)

    elif kind == "decanter":
        body = turn([
            (0,.032), (.166,.032), (.202,0), (.248,0), (.274,.016),
            (.274,.059), (.261,.086), (.269,.272), (.277,.397),
            (.271,.474), (.231,.531), (.143,.571), (.101,.605),
            (.084,.656,_BRONZE), (.088,.663), (.088,.680,m),
            (.076,.693), (.073,.755), (.102,.792), (.107,.816),
            (.095,.834), (.064,.834), (.056,.806), (.056,.656),
            (.086,.591), (.212,.515), (.25,.461), (.248,.317),
            (.233,.104), (.208,.085), (0,.085),
        ], 12)
        for face in body.data.polygons:
            if 6 <= face.index // 12 <= 11:
                face.use_smooth = False
        stopper = turn([
            (0,.759), (.052,.759), (.060,.842), (.117,.904),
            (.114,.949), (.068,1), (0,1),
        ], 10)
        stopper.data.shade_flat()


def book(p, w, d, h, mat="leather", spin=0.0, lean=0.0):
    """Upright book, curved spine to -Y. Pivot at the foot, seated after tilt."""
    c, s, u, v = cos(spin), sin(spin), cos(lean), sin(lean)
    z0 = p[2] + .5 * w * abs(v)
    rot = (0, lean, spin)

    def place(x, y, z):
        a = x * u + z * v
        return (p[0] + a*c - y*s, p[1] + a*s + y*c, z0 + z*u - x*v)

    board = min(w*.106, d*.021, h*.016)
    margin = board * .82
    rise = min(w*.323, d*.085)
    depth = d - .86 * rise
    for sign in (-1, 1):
        box(place(sign*(w-board)*.5, (d-depth)*.5, .5*h),
            (board, depth, h), mat, bevel=.36*board, rot=rot)
    box(place(0, .5*(d-depth-margin), .5*h),
        (w-2*board, depth-margin, h-2*margin), "paper", bevel=.25*board, rot=rot)

    # Sewn supports under stretched leather. The label and impressed rules
    # follow the curved back and share the surface of the hide.
    foil = "brass:#ad793c"
    label = "leather:#42261d" if w < .24*d else "leather:#693426"
    rows = [(0,.80,mat), (.012,.95,mat)]
    for center in (.074,.286,.606,.889):
        rows.extend([
            (center-.027,.87,mat), (center-.012,.97,mat),
            (center-.005,1,foil), (center+.005,1,mat),
            (center+.012,.97,mat), (center+.026,.87,mat),
        ])
        if center == .606:
            rows.extend([(.658,.87,foil), (.668,.87,label), (.842,.87,foil),
                         (.852,.87,mat)])
    rows.extend([(.949,.87,foil), (.959,.87,mat), (.986,.95,mat), (1,.80,mat)])
    n = 12
    verts, faces, finishes = [], [], []
    for z, swell, _ in rows:
        for i in range(n+1):
            a = pi*(i/n-1)
            verts.append((.5*w*cos(a), -.5*d+rise*(1+swell*sin(a)), h*z))
    for k, (_, _, finish) in enumerate(rows[:-1]):
        for i in range(n+1):
            j = k*(n+1)+i
            q = k*(n+1)+(i+1)%(n+1)
            faces.append((j,q,q+n+1,j+n+1))
            finishes.append(mat if i == n or (finish == label and i in (0,n-1)) else finish)
    faces.extend([tuple(reversed(range(n+1))), tuple(range(len(verts)-n-1, len(verts)))])
    finishes.extend([mat, mat])
    spine = mesh(verts, faces, mat, smooth=True)
    spine.location = (p[0], p[1], z0)
    spine.rotation_euler = rot
    spine.data.polygons[-1].use_smooth = False
    spine.data.polygons[-2].use_smooth = False
    _colour(spine, finishes, 1)


def stack(p, w, d, h, seed=1):
    """Three unevenly shelved volumes, all spines visible, 12 objects total."""
    rng = Random(seed)
    covers = rng.sample([
        "leather:#723326", "leather:#4a5743", "leather:#74472d",
        "leather:#344451", "leather:#7c572f", "linen:#446462",
    ], 3)
    thickness = [.39 + rng.uniform(-.04,.04), .335 + rng.uniform(-.035,.035)]
    thickness.append(1-sum(thickness))
    z = p[2]
    for i, cover in enumerate(covers):
        yaw = rng.uniform(-.03,.03) + (0, .066, -.093)[i]
        c, s = cos(yaw), sin(yaw)
        dx = rng.uniform(-.015,.015) * w * i
        dy = rng.uniform(-.023,.023) * d * i
        length = w*(1-.060*i)
        depth = d*(1-.052*i)
        # Limit the rotated footprint to the actual shelf clearance.
        scale = min(1, (w-2*abs(dx))/(length*c+depth*abs(s)),
                    (d-2*abs(dy))/(length*abs(s)+depth*c))
        length *= scale
        depth *= scale
        foot = (p[0]+dx-c*length*.5, p[1]+dy-s*length*.5, z)
        book(foot, h*thickness[i], depth, length, cover, yaw, pi*.5)
        z += h*thickness[i]
