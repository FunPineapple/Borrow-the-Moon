"""Painter's garret, aperture 49. A red sail coming over the harbour bar.

Original painting, easel, thumb-hole palettes and tools for Borrow the Moon.
Paint marks are drawn here on the project’s panel primitives. No textures,
fonts, pre-existing pictures or imported models. Coordinates in metres.
"""

from math import atan2, cos, hypot, pi, sin, tau
from random import Random

from gallery import _Panel, _Wall
from shapes import ball, box, lathe, mesh, rod, wire


_ASH = "ash:#ae7445"
_RED = "#b74329"
_GOLD = "#e0a555"
_LIGHT = "#fff0c7"
_TURQ = "#377780"
_BLUE = "#20425d"
_INK = "#232635"
_MILK = "#b8d6c7"
_PAINTS = (_LIGHT, _GOLD, _RED, "#773338", _TURQ, _BLUE, _INK)


def _over_the_bar():
    """Low afternoon sun behind a close, salt-streaked fishing smack."""
    rng = Random(90047)
    b = _Wall((-.08, .867, .065), "back")
    a = _Panel(b, 1.079, .801, .00035)
    fill, line = a.fill, a.line
    fill("linen:#6993a3", 0, [(0,0),(100,0),(100,100),(0,100)])
    fill("linen:#a8b9b1", 1, [(0,29),(100,29),(100,76),(84,72),(64,70),
         (51,75),(36,71),(19,76),(7,74),(0,77)])
    fill("linen:#e5bb83", 2, [(0,31),(100,31),(100,57),(91,60),(70,58),
         (58,63),(34,60),(23,64),(7,61),(0,65)])
    # Broken cloud. Long, dry strokes high above the horizon.
    for i in range(51):
        x = rng.uniform(0, 91)
        z = rng.uniform(51, 98)
        length = min(99-x, rng.uniform(7, 32))
        colour = rng.choice((_LIGHT, _MILK) if z < 72 else (_MILK, "#819999"))
        line(colour, 3+i*.05, (x,z), (x+length, z+rng.uniform(-1.6,1.6)),
             rng.uniform(.35,2.2), .06)
    a.oval(_LIGHT, 6, 21, 61, 7.4, 10, n=28)
    fill("#788885", 7, [(0,33),(0,53),(11,50),(18,47),(32,46),
         (38,44),(55,46),(70,43),(78,48),(88,51),(100,50),(100,33)])
    fill(_BLUE, 8, [(0,39),(0,48),(5,47),(9,44),(23,43),(31,38)])
    fill(_BLUE, 9, [(62,37),(73,42),(81,44),(94,51),(100,53),(100,34)])
    fill("linen:"+_TURQ, 10, [(0,0),(100,0),(100,40),(0,40)])
    fill("linen:"+_BLUE, 11, [(0,0),(100,0),(100,24),(84,21),
         (77,24),(42,19),(27,22),(17,19),(0,26)])
    for i in range(96):
        x, z = rng.uniform(0,94), rng.uniform(2,39)
        length = min(99-x, rng.uniform(4,24))
        tone = rng.choice((_TURQ, _INK) if z < 21 else (_MILK, _BLUE))
        if 9 < x < 25 and z > 16:
            tone = _GOLD if i%2 else _LIGHT
        line(tone, 12+i*.05, (x,z), (x+length,z+rng.uniform(-2,.6)),
             rng.uniform(.35,2.2), .1)
    # Two gulls in the lee of the russet mainsail.
    for x,z,u in ((76,80,1.),(87,85,.63)):
        fill(_INK, 18, [(x-5*u,z+1*u),(x-2*u,z+1*u),(x,z-u),
             (x+3*u,z+3*u),(x+5*u,z+3*u),(x+3*u,z+1.8*u),(x,z-3*u)])
    line(_INK,19,(50,29),(43,94),1.7,.62)
    line(_INK,20,(43,90),(15,35),.61,.45)
    fill("linen:"+_LIGHT,21,[(18,39),(43,87),(39,68),(42,42),(30,39)])
    fill("#deba80",22,[(18,39),(43,87),(29,55),(27,44)])
    fill("linen:"+_RED,23,[(46,80),(59,89),(69,66),(85,39),(51,35)])
    fill("#833636",24,[(59,89),(69,66),(85,39),(51,35),(65,40),
         (73,45),(68,60)])
    fill("#df6638",25,[(46,80),(58,87),(50,79),(51,61),(53,42),(50,47)])
    for i in range(5):
        line("#833636",26+i*.1,(49+i*.3,75-i*8),(60+i*3,81-i*9),.54,.21)
    line(_INK,27,(44,80),(60,90),1.22,.84)
    line(_INK,28,(48,34),(86,39),1.64,.76)
    fill(_RED,29,[(43,94),(59,93),(44,89)])
    fill(_INK,30,[(13,36),(44,31),(70,30),(83,33),(78,23),
         (61,19),(33,20),(24,25)])
    fill(_RED,31,[(24,27),(49,24),(78,26),(76,23),(57,21),(33,22)])
    line(_GOLD,32,(15,36),(41,32),1.34,.48)
    fill(_LIGHT,33,[(8,23),(18,28),(23,27),(27,29),(27,25),(37,21),
         (53,20),(28,19),(21,23),(18,22),(19,25)])
    for i in range(20):
        x = rng.uniform(12,87)
        z = 15+abs(x-48)*.14+rng.uniform(-4,3)
        line(_MILK if i%3 else _LIGHT,34+.11*i,(x,z),
             (x+rng.uniform(2,10),z+rng.uniform(-1,2)),rng.uniform(.6,1.5),.08)
    b.finish()


def _palette(p, rx, rz, tilt, support):
    """One solid, rounded kidney of wood around an off-centre thumb hole."""
    c, s = cos(tilt), sin(tilt)

    def pt(x, z, forward=0):
        a, b = rx*x, rz*z
        return (p[0]+c*a-s*b, p[1]-forward, p[2]+s*a+c*b)

    n = 36
    verts, faces = [], []
    for i in range(n):
        a = tau*i/n
        x, z = cos(a), sin(a)
        edge = (x*(.96-.20*z)-.078*z, z*(.97+.05*x))
        hole = (.18*x,.42+.14*z)
        verts.extend((pt(*edge,.007), pt(*hole,.007),
                      pt(*hole,-.007), pt(*edge,-.007)))
    for i in range(n):
        a, b = i*4, ((i+1)%n)*4
        for j in range(4):
            k = (j+1)%4
            faces.append((a+j,b+j,b+k,a+k))
    mesh(verts, faces, "ash:#b78855")
    # Peg seated under the rim of the oval. The far end bites into the rail.
    x,y,z = pt(.104*s,.42+.085*c)
    rod((x,support,z), (x,y-.020,z), .008, "iron")
    ball((x,y-.023,z), (.029,.019,.029), "brass")
    for i, finish in enumerate(_PAINTS):
        a = 2.7+i*.55
        x,z = .72*cos(a), .71*sin(a)
        rot = (0, -a-tilt, 0)
        ball(pt(x,z,.008), (.23*rx,.011,.218*rz), finish, rot, n=10)
        if i in (1,2,4,5):
            ball(pt(.66*x,.66*z,.007), (.48*rx,.004,.083*rz), finish, rot, n=10)
    ball(pt(-.08,.0,.008), (.46*rx,.003,.15*rz), "#988674", (0,-.47,0))


def _easel():
    x = -.08
    # Front trestle, raked prop and hinge. Leg corners are cut at the floor.
    for sign in (-1,1):
        angle = atan2(-sign*.352, 1.61)
        box((x+sign*.248,.973,-.192),
            (.061,.057,hypot(.352,1.61)), "endwood:#945734", .006,(0,angle,0))
    box((x,1.202,-.224), (.069,.057,hypot(.38,1.544)),
        "endwood:#734428", .005, (atan2(.38,1.544),0,0))
    rod((x-.15,1.008,.542),(x+.15,1.008,.542),.021,"iron")
    box((x,.921,.081),(.086,.039,1.459),"endwood:#bc834b",.005)
    for z,w in ((-.534,.756),(.556,.291)):
        box((x,.972,z),(w,.061,.071),"oak",.004)
        for side in (-1,1):
            rod((x+side*(w/2-.067),.945,z),(x+side*(w/2-.067),.931,z),
                .013,"brass")
    wire([(x,.974,-.551),(x,1.116,-.656),(x,1.275,-.545)],.007,"rope",smooth=True)
    # Cut-down canvas fixed with tacks. No gallery frame on a work in progress.
    box((x,.884,.065),(1.102,.034,.821),"linen:#d4bc95",.005)
    _over_the_bar()
    box((x,.876,-.371),(.988,.167,.051),_ASH,.005)
    box((x,.799,-.346),(.991,.021,.049),"oak:#a4683e",.004)
    for dx in (-.36,-.268,.041,.237,.31):
        ball((x+dx,.788,-.349),(.041,.003,.008), _PAINTS[round(dx*37)%7])
    box((x,.891,.501),(.235,.113,.051),_ASH,.005)
    box((x,.844,.482),(.177,.022,.043),"oak",.004)
    rod((x,.864,.509),(x,.864,.601),.010,"iron")
    rod((x-.056,.864,.59),(x+.056,.864,.59),.011,"brass")
    for z in (.637,.699,.761):
        rod((x,.903,z),(x,.898,z),.007,"darkwood",n=9,bevel=0)
    # Slim rear batten doubles as a palette rack.
    box((-.50,1.014,.169),(.68,.037,.051),"oak",.004)
    _palette((-.790,.903,.056),.146,.203,-.07,1.022)
    # A loaded brush laid across the tray.
    rod((-.31,.833,-.338),(.018,.833,-.338),.006,"darkwood",.010)
    rod((.018,.833,-.338),(.082,.833,-.338),.011,"pewter")
    rod((.082,.833,-.338),(.136,.833,-.338),.010,_RED,.003)


def _brushes(x, y, scale, finish, brushes):
    """Wide stoneware jar with a fan of different ferrules and bristle shapes."""
    h = scale
    p = (x,y,-.24)
    shape = [(0,.05),(.29,.05),(.315,0),(.356,0),(.377,.045),
             (.389,.29),(.371,.68),(.351,.84),(.363,.91),(.390,.938),
             (.389,.979),(.371,1),(.325,1),(.309,.953),(.299,.860),
             (.319,.51),(.312,.21),(.288,.107),(0,.107)]
    lathe(p, [(r*h,z*h) for r,z in shape], finish)
    # Dried colour on the rim.
    for sign,t in ((-1,.76),(1,.41)):
        ball((x+sign*.381*h*sin(t),y-.381*h*cos(t),p[2]+.97*h),
             (.16*h,.11*h,.072*h), _GOLD if sign>0 else _TURQ, (0,0,sign*t))
    for i, (dx, dy, length, radius, colour) in enumerate(brushes):
        # Handles butt against the inside of the pot. Their span at the
        # narrow neck stays inside its bore, with separate tips at the top.
        def point(t):
            return (x+dx*(1.09*t-.09), y+dy*(.74*t+.26),
                    p[2]+h*.112+(length-h*.112)*t)

        rod(point(0),point(.739),radius*.54,
            ("darkwood",_ASH,"paint:#6c3529","oak")[i%4],radius*.77,n=9)
        rod(point(.73),point(.868),radius*.87,
            "pewter" if i%2 else "brass:#ab7542",radius,n=10)
        rod(point(.865),point(.981),radius,"rope:#976a46",
            radius*(.43 if i%2 else .93),n=10)
        rod(point(.965),point(1),radius*(.55 if i%2 else .98),colour,
            radius*(.1 if i%2 else .78),n=9)


def _bench():
    x, y = .702, 1.040
    for sx in (-1,1):
        for sy in (-1,1):
            box((x+sx*.167,y+sy*.167,-.643),(.056,.056,.714),
                "endwood:#805437",.005)
        box((x+sx*.167,y,-.420),(.038,.352,.212),"endwood:#734323",.004)
    # Low rack below the paint drawer.
    box((x,y,-.789),(.354,.353,.038),"darkwood",.004)
    box((x,y,-.503),(.403,.398,.036),"oak",.004)
    box((x,.844,-.382),(.398,.051,.197),"paint:#34645d",.005)
    box((x,.818,-.384),(.342,.018,.145),"paint:#47796e",.004)
    box((x,y,-.263),(.449,.459,.046),_ASH,.006)
    for i in range(3):
        # Ragged splashes along the lip of the board.
        ball((x-.142+.084*i,.810,-.258),(.044+.014*i,.004,.013),
             (_TURQ,_RED,_LIGHT)[i],(0,.108-.083*i,0))
    _palette((x,.784,-.386),.101,.165,1.21,.848)
    _brushes(.608,.947,.220,"glaze:#d3bc8e",[
        (-.126,.027,.470,.015,_TURQ),
        (-.078,-.030,.537,.012,_LIGHT),
        (-.029,.012,.437,.016,_BLUE),
        (.013,-.035,.613,.012,_RED),
        (.068,.053,.503,.014,_LIGHT),
        (.124,-.011,.566,.017,_GOLD),
    ])
    _brushes(.814,1.080,.163,"glaze:#90432f",[
        (-.074,.006,.431,.014,_RED),
        (-.018,-.048,.338,.017,_LIGHT),
        (.037,.028,.447,.012,_BLUE),
        (.103,-.016,.363,.013,_TURQ),
    ])
    # Well of linseed oil and a spare batch of pigment on the low shelf.
    lathe((.824,.891,-.240), [(0,0),(.045,0),(.064,.014),(.072,.058),
          (.063,.059),(.052,.026),(0,.018)],"pewter")
    rod((.824,.891,-.214),(.824,.891,-.206),.056,"glaze:#85582d",n=20)
    for xx, ht, tint in ((.657,.157,"pottery"),(.774,.106,"glaze:#53716a")):
        lathe((xx,.955,-.770), [(0,0),(.042,0),(.051,.023),(.05,ht*.69),
              (.037,ht*.78),(.038,ht*.87),(.041,ht*.91),(.041,ht),(0,ht)],tint)
        rod((xx,.955,-.770+ht),(xx,.955,-.753+ht),.035,"oak",n=16)


def _spares():
    # Unprimed stretchers propped against the lime wall, turned back to front.
    for x,w,h,y,angle in ((-.715,.349,.619,1.393,-.14),
                          (-.721,.302,.542,1.342,-.12)):
        z = -1+.5*h*cos(angle)-.0165*sin(angle)
        box((x,y+.018*cos(angle),z+.018*sin(angle)),(w,.012,h),
            "linen:#a58d71",.004,(angle,0,0))
        for sign in (-1,1):
            box((x+sign*(.5*w-.020),y,z),(.040,.033,h),
                "endwood:#936240",.003,(angle,0,0))
            dz = sign*(.5*h-.021)
            box((x,y-dz*sin(angle),z+dz*cos(angle)),(w-.08,.033,.042),
                _ASH,.003,(angle,0,0))


def build():
    """Single cool room. The caller supplies the architecture and skylight."""
    _easel()
    _bench()
    _spares()
