"""The luthier has gone home. A small bowed instrument waits in blue dusk.

Original half-mould, arch, soundholes, fittings, bench tools and bentwood
chair drafted here in metres. No imported art, models, notation or audio.
Only the bench, its contents and the viol belong to the middle layer.
"""

from math import cos, pi, sin, sqrt, tau

from drapery import drape, hanging
from furniture import dresser, table
from gallery import picture
from pigments import material
from shapes import ball, box, lathe, mesh, middle, rod, wire
from vessels import vessel


_EBONY = 'endwood:#261c19'
_RIB = 'endwood:#8e4020'
_GOLD = 'brass:#b57e41'
_ECRU = 'chalk:#e2cf9d'
_WALNUT = 'darkwood:#58382a'
_BENCH = -.320


def _at(x, h, d):
    """Local x, height above saddle, distance toward player. Roll, lean, yaw."""
    roll, lean, yaw = .154, .081, .18
    u, v = x*cos(roll) - h*sin(roll), x*sin(roll) + h*cos(roll)
    n, z = d*cos(lean) - v*sin(lean), d*sin(lean) + v*cos(lean)
    return (.110 + u*cos(yaw) + n*sin(yaw), .657 + u*sin(yaw) - n*cos(yaw), -.269 + z)


def _lacquer(spec):
    # A thin polished oil coat over the kit's vertical timber grain.
    finish = material(spec).copy()
    bsdf = next(n for n in finish.node_tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    bsdf.inputs['Coat Weight'].default_value = .51
    bsdf.inputs['Coat Roughness'].default_value = .135
    return finish


def _outline():
    """C-bouts with projecting corners. Express each half as (width, height)."""
    path = [(.001, 0)]
    for b, c, d, n in [
        ((.098, .001), (.141, .042), (.141, .105), 18),
        ((.141, .146), (.101, .166), (.118, .184), 20),
        ((.086, .186), (.074, .209), (.074, .238), 18),
        ((.074, .262), (.085, .280), (.106, .285), 13),
        ((.092, .298), (.116, .324), (.116, .357), 11),
        ((.116, .420), (.081, .462), (.001, .464), 17)
    ]:
        a = path[-1]
        for i in range(1, n+1):
            t, u = i/n, 1-i/n
            path.append(tuple(u**3*x + 3*u*u*t*y + 3*u*t*t*z + t**3*w
                              for x, y, z, w in zip(a, b, c, d)))
    return path


def _arch(x, h, w):
    return .028 + .024*sin(pi*h/.464)*max(0, 1-(x/w)**2)**1.6


def _belly(path, varnish):
    """Carve two open S-shaped slots in a crowned spruce top, with dark linings."""
    for side in (-1, 1):
        verts, faces, inner, rims = [], [], [], []
        for i, (w, h) in enumerate(path):
            # The rounded eyes open out just before the two end cuts.
            t = max(0, min(1, (h-.142)/.122))
            center = min(.79*w, .069 - .029*t + .008*sin(tau*t))
            eye = sqrt(max(0, 1-((min(t,1-t)-.067)/.069)**2))
            radius = min(.09*w, .0016 + .0026*sin(pi*t) + .0069*eye)
            left, right = center-radius, center+radius
            xs = [left*j/6 for j in range(7)] + [right+(w-right)*j/7 for j in range(8)]
            stride = len(xs)
            verts.extend(_at(side*x, h, _arch(x, h, w)) for x in xs)
            if not i:
                continue
            row = i*stride
            cut = .142 < (path[i-1][1]+h)/2 < .264
            for j in range(stride-1):
                k = row+j
                if j == 6 and cut:
                    # At this resolution a recessed, nearly black cavity retains
                    # the f-hole silhouette even if the back catches skylight.
                    last = len(inner)
                    for index in (k-stride, k-stride+1, k+1, k):
                        a, b, c = verts[index]
                        inner.extend([(a,b,c), (a-.002,b+.012,c-.001)])
                    for quad in [(0, 1, 7, 6), (2, 4, 5, 3), (1, 3, 5, 7)]:
                        rims.append(tuple(last+n for n in quad[::side]))
                    continue
                faces.append((k-stride, k-stride+1, k+1, k)[::side])
        mesh(verts, faces, varnish, smooth=True)
        mesh(inner, rims, '#1b0d09')


def _body():
    path = _outline()
    edge = path + [(-x, z) for x, z in reversed(path)]
    maple, spruce = _lacquer(_RIB), _lacquer('endwood:#e9a451')
    # Projecting plates, a recessed rib, rounded outside edges.
    rings = [(1, -.026), (1, -.022), (.97, -.021), (.97, .022), (1, .023), (1, .028)]
    verts = [_at(x*s, .232+(z-.232)*s, d) for s, d in rings for x, z in edge]
    n = len(edge)
    faces = [tuple(reversed(range(n)))]
    for layer in range(len(rings)-1):
        for i in range(n):
            a, b = layer*n+i, layer*n+(i+1)%n
            faces.append((a, b, b+n, a+n))
    mesh(verts, faces, maple)
    _belly(path, spruce)
    wire([_at(x, z, .0275) for x,z in edge], .00255, 'oak:#b25824', closed=True)
    # Inset purfling follows the actual carved surface near the rim.
    for fraction, depth, mat in [(.951, .00125, _EBONY), (.932, .00072, _ECRU)]:
        wire([_at(x*fraction, z, _arch(x*fraction, z, abs(x)))
              for x,z in edge], depth, mat, closed=True)


def _carve(rows, mat, radius=.001):
    """Solid tapered fittings from rows (height, half width, back, front)."""
    verts, faces = [], [(3, 2, 1, 0)]
    for h, w, back, front in rows:
        verts.extend(_at(x, h, d) for x, d in [(-w, front), (w, front), (w, back), (-w, back)])
        k = len(verts)-4
        if k:
            for j in range(4):
                a, b = k+j, k+(j+1)%4
                faces.append((a-4, b-4, b, a))
    faces.append(tuple(range(k, k+4)))
    obj = mesh(verts, faces, mat)
    if radius:
        mod = obj.modifiers.new('Worn corners', 'BEVEL')
        mod.width, mod.segments = radius, 2
        mod.limit_method = 'ANGLE'


def _fittings():
    _carve([(.427,.025,-.021,.023), (.463,.024,-.019,.042),
            (.503,.022,.011,.044), (.629,.017,.015,.041)], _RIB, .007)
    _carve([(.294,.031,.060,.074), (.480,.023,.041,.057),
            (.634,.017,.039,.048)], _EBONY, .003)
    _carve([(.627,.017,.039,.050), (.636,.017,.039,.050)], _ECRU)
    # Hollowed peg box and a hand-turned head with a spiral on either cheek.
    _carve([(.632,.017,.011,.045), (.669,.020,-.003,.034),
            (.736,.023,-.012,.028), (.766,.017,-.016,.028)], _RIB, .004)
    _carve([(.640,.010,.037,.043), (.675,.012,.025,.036), (.736,.014,.021,.029)],
           'darkwood:#331c13')
    head = .766
    rod(_at(-.031,head,.007), _at(.031,head,.007), .031, 'oak:#a3532a', n=28, bevel=.006)
    for s in (-1, 1):
        spiral = []
        for i in range(55):
            a = tau*1.57*i/54
            r = .026-.023*i/54
            spiral.append(_at(s*(.031+.006*i/54), head+r*sin(a), .007+r*cos(a)))
        wire(spiral, .0041, 'ash:#bf7834')
    for j, s in enumerate([-1, 1, -1, 1]):
        h, z = .654+.024*j, .027-.004*j
        rod(_at(-s*.029,h,z), _at(s*.047,h,z), .004, _EBONY, r2=.007)
        rod(_at(.037*s,h,z), _at(.041*s,h,z), .009, _GOLD)
        ball(_at(.054*s,h,z), (.027,.016,.029), _EBONY, rot=(0,-.12*s,.18))
        ball(_at(.054*s,h,z+.008), (.007,.003,.007), _ECRU)
    # Tailgut, ebony tailpiece, two feet supporting a blond maple bridge.
    rod(_at(0,-.005,.003), _at(0,.009,.003), .008, _EBONY)
    for s in (-1, 1):
        wire([_at(0,0,.002), _at(s*.005,.001,.030), _at(s*.009,.030,.046)], .002, _EBONY)
        rod(_at(s*.021,.202,.047), _at(s*.021,.202,.068), .006, 'ash:#edca83')
    _carve([(.023,.015,.037,.049), (.074,.013,.049,.061),
            (.120,.027,.054,.069), (.129,.025,.055,.069)], _EBONY, .002)
    rod(_at(-.026,.12,.069), _at(.026,.12,.069), .0015, _ECRU)
    _carve([(.197,.030,.060,.083), (.206,.030,.060,.084)], 'ash:#efca87')
    for i in range(4):
        q = i-1.5
        ball(_at(q*.012,.114,.070), (.006,.004,.009), _GOLD)
        wire([_at(q*.012,.114,.070), _at(q*.012,.120,.072),
              _at(q*.014,.202,.085), _at(q*.008,.632,.051),
              _at((i/3-.5)*.014,.654+.024*i,.030-.004*i)],
             .00091-.00013*i, 'pewter:#ead4a7')


def _cradle():
    # The lower bouts sit on leather-padded projecting arms, the neck in a fork.
    box((.148,.690,-.307), (.456,.18,.026), _WALNUT, .009)
    box((.148,.690,-.292), (.432,.16,.011), 'oak', .005)
    for s in (-1, 1):
        x = s*.062
        u, v, _ = _at(x,.004,-.036)
        rod((u,v,-.288), _at(x,.006,-.036), .0095, _WALNUT)
        rod(_at(x,.006,-.04), _at(x,.006,.036), .0105, 'leather')
        rod(_at(x,.006,.036), _at(x,.028,.040), .008, 'leather')
        ball(_at(x,.028,.040), (.017,)*3, _GOLD)
        rod(_at(0,.487,-.037), _at(.037*s,.487,.008), .008, _WALNUT)
        rod(_at(.037*s,.487,.008), _at(.037*s,.487,.038), .010, 'leather')
    rod((.098,.726,-.289), _at(0,.488,-.050), .017, _WALNUT, r2=.014)
    rod(_at(0,.477,-.052), _at(0,.496,-.042), .018, _WALNUT)


def _bow():
    """Cambered bow with pearl eye, ebony frog and unbroken hair ribbon."""
    def p(t, inset=0):
        return (.325-.100*t-inset, .685+.032*t, -.285+.781*t)
    # Ferrule and spring clip at the foot of the bow.
    rod(p(0), p(.043), .014, _GOLD)
    rod(p(.038), p(.18), .007, 'leather:#47281c')
    rod(p(.15), p(.185), .0076, 'pewter')
    wire([p(t/28, .011*sin(pi*t/28)) for t in range(29)], .0051, 'endwood:#a55025')
    box(p(.077,.010), (.026,.018,.061), _EBONY, .004, (0,-.128,0))
    ball((.306,.677,-.224), (.009,.004,.009), _ECRU)
    rod(p(.99), p(1,.023), .0064, 'ash')
    rod(p(1,.023), p(.982,.023), .0049, _ECRU)
    wire([p(.11,.023), p(.985,.023)], .00295, 'linen:#eddbb1')
    rod((.32,.753,-.290), p(.15,-.005), .007, _WALNUT)
    ball(p(.15,-.005), (.022,.024,.010), _GOLD)


def _chair():
    # An unoccupied spindle-back chair. The bent crest describes a second
    # soft silhouette over the left end of the workbench.
    cx, cy = -.630, 1.21
    seat = -.543
    def pt(x,y,z):
        return (cx + .98*x-.20*y, cy + .20*x+.98*y, z)
    lathe(pt(0,0,seat-.047), [(0,0), (.165,0), (.19,.012), (.19,.038),
                                (.177,.048), (.14,.048), (0,.038)], 'oak', n=40)
    for s in (-1,1):
        for t in (-1,1):
            rod(pt(s*.139,t*.139,-.997), pt(s*.096,t*.096,seat-.02),
                .018, 'endwood', r2=.025, n=14)
            ball(pt(s*.119,t*.119,-.795), (.048,.048,.067), _WALNUT)
        rod(pt(.119*s,-.119,-.796), pt(.119*s,.119,-.796), .010, _WALNUT)
    rod(pt(-.119,0,-.796), pt(.119,0,-.796), .010, _WALNUT)
    loop = [pt(-.147,.076,seat-.027), pt(-.176,.124,-.212)]
    loop += [pt(-.166*cos(pi*i/16),.153,-.125+.153*sin(pi*i/16)) for i in range(17)]
    loop += [pt(.176,.124,-.212), pt(.147,.076,seat-.027)]
    wire(loop, .018, 'endwood:#976640', smooth=True)
    for i in range(-2,3):
        x = i*.052
        rod(pt(x*.79,.116,seat-.017), pt(x,.153,-.125+.153*sqrt(1-(x/.166)**2)),
            .008, 'endwood', r2=.010)
    drape((-.628,1.021,seat-.001), .169,.274,.203, 'linen:#806d5b', seed=420)


def _tools():
    # Chisels and a worn gouge in a split rail. Different grinds and handles.
    box((.615,1.473,.183), (.522,.054,.074), _WALNUT)
    box((.615,1.411,.178), (.522,.022,.035), 'oak')
    for s in (-1,1):
        x = .615+s*.241
        box((x,1.423,.177), (.031,.064,.043), 'oak')
        ball((x,1.398,.177), (.011,.006,.011), _GOLD)
    for i, (x,h,w) in enumerate([(.423,.128,.021),(.506,.169,.014),
                                 (.599,.18,.021),(.689,.113,.015),(.80,.148,.025)]):
        lathe((x,1.432,.195),
              [(0,0),(.012,0),(.015,.014),(.012,.032),
               (w,.50*h),(w*1.12,.79*h),(w,.93*h),(.75*w,h),(0,h)],
              ['ash','endwood','leather','endwood','oak'][i])
        rod((x,1.432,.184), (x,1.432,.212), .0155, _GOLD)
        box((x,1.432,.185-.58*h), (.83*w,.010,h*1.16), 'steel')
        box((x,1.431,.185-1.12*h), (1.18*w,.011,h*.11), 'pewter')
    # Wide drawers separate glue, resins and clamps.
    dresser((.610,1.298,-1), .552,.302,.719, 'paint:#344345')
    vessel((.753,1.299,-.281), 'jug', .177, 'glaze:#8f7761', spin=-.48)
    vessel((.50,1.26,-.281), 'tin', .113, 'copper')


def _bench_top():
    drape((-.33,.543,_BENCH), .31,.266,.225, 'linen:#637474',seed=51)
    # Soft flat brushes standing in the lip of a crock, small stoppered
    # varnish bottle and a turned box for the rosin cake.
    p = (-.389,.719,_BENCH+.002)
    lathe(p, [(0,0),(.054,0),(.057,.016),(.051,.055),(.053,.105),
              (.061,.118),(.06,.128),(.053,.130),(.048,.119),(.044,.022),(0,.022)],
          'glaze:#415e5b')
    for i, (dx,dz,handle) in enumerate([(-.082,.262,'endwood'),(-.026,.287,'ash'),
                                          (.026,.224,'endwood'),(.074,.259,'darkwood')]):
        def brush(t):
            return p[0]+dx*t, p[1]+(i%2-.5)*.025, p[2]+dz*t
        rod(brush(.095), brush(.85), .005, handle, r2=.009)
        rod(brush(.805), brush(.907), .0094, _GOLD, r2=.012)
        rod(brush(.9), brush(1.037), .011, 'rope:#cfb588', r2=.005)
    lathe((-.248,.637,_BENCH+.002),
          [(0,0),(.042,0),(.048,.008),(.048,.074),(.044,.09),
           (.022,.101),(.021,.128),(.026,.131),(.025,.139),(0,.139)],
          'glass:#894b26', n=12)
    rod((-.248,.637,-.18),(-.248,.637,-.159),.018,'ash',r2=.021)
    lathe((.485,.632,_BENCH),[(0,0),(.058,0),(.064,.006),(.064,.025),
                                (.060,.032),(.052,.032),(.052,.009),(0,.009)], 'oak')
    rod((.485,.632,-.31),(.485,.632,-.265),.045,'wax:#c67f2e',n=20,bevel=.006)
    # A small plane, with an inclined iron and turned palm knob.
    box((.504,.757,-.299),(.170,.062,.042), 'oak', .009)
    box((.520,.757,-.279),(.012,.046,.081), 'steel', .002,(0,.55,0))
    box((.502,.757,-.277),(.021,.039,.064), _WALNUT,.003,(0,.55,0))
    ball((.45,.757,-.265), (.036,.035,.044), _WALNUT)


def build():
    # Folded wool hung to protect the instruments from cold masonry.
    hanging((-.042,1.497,.698), .765,1.105,'velvet:#283747',seed=71)
    picture((-.996,.772,.259), .601,.408,'dusk',wall='left',tilt=-.029)
    hanging((.994,.784,.408), .341,.683,'leather:#744b37',seed=30,wall='right')
    _chair()
    _tools()
    # Two shallow runners carry the bench feet down to the floorboards.
    for s in (-1,1):
        box((.022+s*.583,.693,-.9575), (.098,.292,.085), _WALNUT, .009)
    with middle():
        table((.022,.693,-.915), 1.246,.300,.595,'oak:#754429')
        _bench_top()
        _cradle()
        _body()
        _fittings()
        _bow()
