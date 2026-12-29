"""Quayside grocer, shop 23. An open sack of sugar and the day's last order.

Original turned stoneware, folded cloth, joinery and hand mill drawn here in
metric coordinates. No external art. The window owns the lamp and steelyard.
"""
from math import cos, sin, tau

from shapes import ball, box, lathe, mesh, middle, rod, wire


_INK = "glaze:#203c40"
_CREAM = "glaze:#efd8ac"
_RUSSET = "glaze:#a44228"
_GREEN = "paint:#315a53"
_RED = "paint:#893528"


def _turn(p, h, profile, mat, n=24):
    lathe(p, [(r*h, z*h) for r, z in profile], mat, n)


def _ring(x, y, z, radius, section, mat):
    wire([(x + radius*cos(i*tau/24), y + radius*sin(i*tau/24), z)
          for i in range(24)], section, mat, closed=True)


def _crock(x, y, z, h, body, lid):
    p = x, y, z
    _turn(p, h, [(0,0),(.244,0),(.26,.014),(.26,.038),(.252,.046),
                 (.288,.11),(.32,.31),(.33,.54),(.322,.63),(.30,.68),
                 (.242,.73),(.211,.746),(.214,.77),(.24,.774),(.24,.81),
                 (.224,.822),(0,.822)], body, 32)
    _turn(p, h, [(0,.82),(.233,.82),(.245,.835),(.242,.854),(.207,.866),
                 (.15,.896),(.056,.913),(.047,.936),(0,.936)], lid)
    _turn(p, h, [(0,.932),(.052,.932),(.059,.948),(.043,.985),
                 (.026,1),(0,1)], "brass", 16)
    _ring(x, y, z+h*.782, h*.236, h*.008, "brass")


def _flask(x, y, z, h, mat, wax):
    p = x,y,z
    _turn(p, h, [(0,0),(.159,0),(.17,.017),(.171,.075),(.173,.46),
                 (.17,.54),(.154,.578),(.088,.636),(.065,.68),(.055,.85),
                 (.06,.893),(.07,.897),(.07,.926),(0,.926)], mat)
    _turn(p, h, [(0,.85),(.06,.85),(.075,.907),(.071,.945),(.044,.958),
                 (.046,1),(0,1)], wax, 16)
    _ring(x, y, z+.135*h, .17*h, .006*h, mat)


def _sack(x, y, z, h):
    # Alternate the creases of the turned cuff and the gathered base.
    profile = [(.28,0),(.369,.04),(.433,.23),(.402,.55),(.36,.74),
               (.385,.93),(.443,.868),(.441,.76),(.412,.745),
               (.396,.845),(.36,.865),(.314,.813),(.310,.65)]
    verts, faces = [], []
    n = 36
    for k,(r,t) in enumerate(profile):
        for j in range(n):
            a = tau*j/n
            radius = r + .027*sin(7*a+.7*t) + .015*sin(11*a-2.1*t) + .03*cos(3*a)
            v = t + t*t*(.066*sin(3*a) + .026*cos(7*a))
            verts.append((x+h*(radius*cos(a)-.053*t), y+h*.90*radius*sin(a), z+h*v))
            if k:
                b, c = (k-1)*n+j, (k-1)*n+(j+1)%n
                faces.append((b,c,c+n,b+n))
    mesh(verts, faces, "linen:#948a74", smooth=True)
    ball((x-.04*h,y,z+.765*h),(.661*h,.556*h,.321*h),"chalk:#af9f81")
    # Brass scoop half buried, with a worn dark handle.
    a = x+.09*h, y-.117*h, z+.829*h
    b = x+.372*h, y-.03*h, z+1.123*h
    c = x+.699*h, y+.071*h, z+1.457*h
    ball(a,(.051,.049,.064),"brass:#81633e",rot=(0,.54,0))
    rod(a,b,.005,"brass:#81633e")
    rod(b,c,.006,"darkwood",.01)
    ball(c,(.021,.021,.019),"darkwood")


def _packet(x, y, z, h, paper, stripe):
    # A folded grocer's packet with a rolled closure and two narrow bands.
    box((x,y,z+.36*h),(.083,.052,.72*h),paper,.006)
    verts = [(x+u,y+v,z+w*h) for u,v,w in
             ((-.041,-.026,.67),(.041,-.026,.67),(.041,.026,.67),(-.041,.026,.67),
              (-.037,-.006,.96),(.036,-.006,.96),(.036,.002,.96),(-.037,.002,.96))]
    mesh(verts,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],paper)
    box((x,y-.002,z+.955*h),(.077,.014,.09*h),paper,.002)
    for k in (.18,.29):
        box((x,y,z+k*h),(.084,.053,.006 if k<.2 else .003),stripe,.001)


def _ink_tin(x, y, z):
    lathe((x,y,z),[(0,0),(.032,0),(.034,.004),(.033,.061),(.035,.064),
                   (.035,.072),(.032,.074),(0,.074)],"paint:#344b4c",20)
    _ring(x,y,z+.064,.035,.0015,"pewter:#7e6e58")


def _water_jar(x, y, z):
    lathe((x,y,z),[(0,0),(.041,0),(.044,.008),(.056,.067),(.056,.092),
                   (.052,.118),(.044,.136),(.023,.149),(.02,.163),(.021,.18),
                   (.024,.182),(.024,.19),(0,.19)],"pottery:#883d28",24)
    rod((x,y,z+.188),(x,y,z+.201),.015,"endwood",.016)
    wire([(x-.02,y,z+.17),(x-.054,y,z+.159),(x-.063,y,z+.138),
          (x-.051,y,z+.112)],.006,"pottery:#743624",smooth=True)


def _drawer(x, y, z, w, h, timber):
    box((x,y,z),(w,.024,h), timber, .006)
    box((x,y-.016,z),(w-.04,.012,h-.029),timber,.005)
    box((x,y-.024,z),(.074,.007,.029),"brass",.002)
    ball((x,y-.033,z),(.039,.024,.025),"brass")


def _bill():
    # The grocer's duplicate slip lies over the lip of the desk. The pencil
    # still pins it down. Only the ruled columns and a wax thumbprint show.
    verts, faces = [], []
    for i,(y,z) in enumerate(((.646,-.403),(.584,-.403),(.522,-.403),
                              (.511,-.404),(.505,-.411),(.503,-.427),
                              (.501,-.451),(.505,-.491),(.507,-.506))):
        for j in range(4):
            curl = ((i-4)/4)**2 if i>4 else 0
            verts.append((.533+.045*j-.002*i,y-.003*curl*j,
                          z+curl*(.003,.005,.009,.021)[j]))
            if i and j:
                a = i*4+j
                faces.append((a-5,a-1,a,a-4))
    mesh(verts,faces,"paper:#e3cfaa",smooth=True)
    for k in range(3):
        wire([(.536-.001*k,.498,-.446-.012*k),
              (.628-.008*k,.499-.001*k,-.442-.012*k)],.00085,"paper:#987754")
    ball((.548,.499,-.48),(.023,.004,.018),"wax:#9e3020",rot=(0,-.2,0))
    rod((.547,.585,-.397),(.683,.545,-.397),.006,_RED,n=6)
    rod((.547,.585,-.397),(.527,.591,-.397),.006,"ash",.001,n=6)


def _counter():
    # Tightly cropped through the sill. Even the pulls stay behind y=.495.
    box((.38,.675,-.699),(.639,.275,.426),_GREEN,.008)
    box((.38,.675,-.467),(.658,.293,.041),"darkwood",.005)
    box((.38,.675,-.426),(.702,.334,.042),"ash",.008)
    box((.38,.508,-.434),(.689,.009,.009),"oak")
    for x in (.224,.536):
        _drawer(x,.547,-.565,.295,.136,"oak")
        box((x,.537,-.774),(.295,.023,.242),_GREEN,.006)
        box((x,.524,-.774),(.237,.012,.195),"paint:#456861",.007)
        u = x+.11 if x<.38 else x-.11
        rod((u,.519,-.703),(u,.51,-.703),.012,"brass",.008)
        ball((u,.507,-.703),(.025,.018,.025),"brass")
    # A tall, thin preserve flask reads in the gap above the working
    # counter even at the most oblique end of the street.
    _flask(.097,.704,-.405,.303,"glass:#143d32","wax:#4f4125")
    _ink_tin(.115,.588,-.405)
    _water_jar(.231,.722,-.405)
    _packet(.236,.6,-.405,.094,"paper:#9a724c","paper:#632b1c")
    _sack(.349,.639,-.405,.118)
    _packet(.421,.747,-.405,.138,"paper:#774739","paper:#ae794c")
    _flask(.501,.709,-.405,.196,"glass:#463616","wax:#64251e")
    _bill()


def _plinth(x, y, w, d, h, finish):
    # A broad foot and high returned moulding catch the side light even
    # when the recessed toe below the big drawers is in full shade.
    box((x,y,-1+h*.50),(w-.032,d-.024,h),finish,.004)
    box((x,y,-1+h*.19),(w,d,h*.38),"oak",.005)
    box((x,y,-1+h*.855),(w+.006,d+.006,h*.29),finish,.004)


def _flagon(x, y, z):
    # The firing line separates the salt glaze from the dipped shoulder.
    lathe((x,y,z),[(0,0),(.084,0),(.094,.009),(.11,.082),(.111,.138),
                   (.108,.158),(0,.158)],"pottery:#c98859")
    lathe((x,y,z),[(0,.158),(.108,.158),(.103,.175),(.085,.199),
                   (.045,.224),(.034,.237),(.034,.265),(.04,.268),
                   (.04,.279),(.034,.282),(0,.282)],"glaze:#653224")
    wire([(x+.032,y,z+.249),(x+.092,y,z+.255),(x+.134,y,z+.233),
          (x+.129,y,z+.19),(x+.101,y,z+.155)],.014,"glaze:#653224",smooth=True)
    _ring(x,y,z+.114,.111,.003,"glaze:#6c4b36")
    _ring(x,y,z+.102,.111,.002,"glaze:#6c4b36")
    rod((x,y,z+.28),(x,y,z+.309),.022,"endwood",.025)


def _order(x, y, z):
    # A customer's parcel with overlapping triangular ends and crossed twine.
    box((x,y,z+.065),(.302,.171,.13),"paper:#b88553",.012)
    mesh([(x+u,y-.086-.001*(j>=6),z+w) for j,(u,w) in enumerate(
          ((-.146,.009),(-.146,.12),(-.066,.061),(.146,.01),(.146,.121),
           (.048,.076),(-.14,.128),(.139,.128),(.051,.062),(-.067,.052)))],
         [(0,2,1),(3,4,5),(6,9,8,7)],"paper:#cca16c")
    for u in (-.086,.089):
        wire([(x+u,y+v,z+w) for v,w in
              ((-.086,.007),(-.086,.123),(-.081,.131),(.083,.131),
               (.086,.123),(.086,.006),(.078,.003),(-.081,.003))],
             .003,"rope",closed=True)
    wire([(x+u,y+v,z+.132) for u,v in
          ((-.151,-.013),(-.09,-.009),(.087,.004),(.151,.009))],.003,"rope")
    wire([(x-.086,y-.009,z+.134),(x-.131,y-.034,z+.15),
          (x-.089,y-.012,z+.137),(x-.049,y+.012,z+.161),
          (x-.086,y-.009,z+.134),(x-.054,y-.035,z+.135)],
         .003,"rope",smooth=True)
    box((x+.076,y-.015,z+.137),(.074,.109,.004),"paper",.001,(0,0,.38))
    ball((x+.086,y-.001,z+.14),(.036,.032,.009),"wax:#a13820")


def _caddy(x, y, z):
    # Small unmarked oxblood tea tin with a pair of rolled seams.
    for dz,w,d,h,mat in ((.004,.121,.101,.008,"brass:#755034"),
                         (.056,.115,.095,.104,"paint:#583128"),
                         (.11,.122,.101,.016,"paint:#583128"),
                         (.103,.123,.102,.004,"brass:#755034")):
        box((x,y,z+dz),(w,d,h),mat,.014)


def _shelf(x, y, z, w, d, side=0):
    # side is the wall normal sign reversed. x,y are the shelf centre.
    box((x,y,z-.017),(d,w,.034) if side else (w,d,.034),"oak",.005)
    for s in (-1,1):
        u,v = s*.38*w, .41*d
        a = (x+side*v,y+u,z-.034) if side else (x+u,y+v,z-.034)
        b = a[0], a[1], a[2]-.57*d
        c = (x-side*.3*d,y+u,z-.034) if side else (x+u,y-.3*d,z-.034)
        rod(a,b,.014,"darkwood")
        rod(b,c,.013,"oak")


def _mill(x, y, z):
    # Twin rails on the cherry box, a knurled drum and a side-set crank.
    box((x,y,z+.094),(.226,.194,.187),_RED,.009)
    for h in (.014,.189):
        box((x,y,z+h),(.255,.22,.027),"darkwood",.005)
    _drawer(x,y-.1,z+.102,.198,.111,"oak:#b05a32")
    lathe((x,y,z+.202),[(0,0),(.067,0),(.072,.014),(.046,.032),
                         (.041,.049),(.09,.085),(.113,.13),(.116,.156),
                         (.105,.156),(.094,.127),(.068,.105),(0,.099)],"brass")
    _ring(x,y,z+.356,.114,.006,"brass")
    rod((x,y,z+.3),(x,y,z+.419),.013,"iron")
    wire([(x-.022,y,z+.415),(x+.034,y,z+.415),(x+.1,y-.04,z+.442),
          (x+.169,y-.06,z+.442)],.009,"iron")
    rod((x+.169,y-.06,z+.44),(x+.169,y-.06,z+.497),.009,"brass")
    ball((x+.169,y-.06,z+.492),(.049,.049,.068),"darkwood")


def _braid(y, z):
    # Hanging garlic above the deliveries. Stalk bunches are wound together.
    rod((-.996,y,z),(-.875,y,z),.013,"oak")
    wire([(-.922,y,z+.012),(-.899,y-.018,z-.13),(-.866,y+.018,z-.344),
          (-.873,y,z-.54)],.01,"rope",smooth=True)
    for k in range(8):
        s = 1 if k%2 else -1
        a = -.88+.032*sin(3.7*k), y+s*.042, z-.14-.057*k
        u,v,w = a
        rod(a,(-.89,y,w+.091),.016,"rope",.007)
        for j in range(5):
            t = tau*j/5
            ball((u+.022*cos(t),v+.022*sin(t),w),(.052,.054,.074),
                 "pottery:#e4d1aa",rot=(.2*s,.11*k-.4,0),n=10)
        ball((u,v,w-.034),(.029,.032,.014),"rope",n=8)


def build():
    with middle():
        _counter()
    _plinth(.38,.675,.656,.295,.088,_GREEN)

    # Keep the unbroken field behind the hanging pan and through its stays.
    _shelf(-.357,1.367,.48,1.054,.25)
    _crock(-.755,1.364,.48,.281,_RUSSET,_CREAM)
    _crock(-.548,1.364,.48,.236,_CREAM,_INK)
    _flask(-.279,1.35,.48,.397,"glass:#384d36","wax:#972e21")
    _flask(-.132,1.397,.48,.34,"glass:#664329","wax")
    _crock(.042,1.336,.48,.173,_INK,_RUSSET)
    _shelf(.378,1.351,-.251,.966,.277)
    _mill(.547,1.344,-.251)
    _flask(.797,1.356,-.251,.314,"glaze:#858e77","wax:#903323")
    _caddy(.294,1.344,-.251)
    _crock(.121,1.366,-.251,.195,"glaze:#215348","glaze:#355647")
    _flask(-.022,1.381,-.251,.277,"glass:#35463d","wax:#624431")
    _ink_tin(-.049,1.268,-.251)
    _packet(.212,1.252,-.251,.108,"paper:#a48058","paper:#713b28")
    _shelf(-.862,.77,-.105,.761,.255,-1)
    _crock(-.862,.568,-.105,.32,_RUSSET,_CREAM)
    _flask(-.855,.781,-.105,.387,"glass:#254038","wax")
    _crock(-.856,.983,-.105,.247,_CREAM,_INK)
    _braid(1.083,.804)
    _shelf(.896,.727,.34,.63,.19,1)
    _flask(.887,.511,.34,.348,"glass:#66572d","wax:#752b21")
    _crock(.901,.697,.34,.214,_CREAM,_RUSSET)
    _flask(.89,.879,.34,.285,_RUSSET,"wax")

    # Stock ledge and low pigeonholes beneath the unadorned plaster.
    _plinth(0,1.337,1.785,.316,.062,"oak:#965736")
    box((0,1.337,-.776),(1.766,.298,.324),"darkwood",.008)
    box((0,1.33,-.5975),(1.806,.325,.045),"oak",.007)
    for i in range(5):
        for j in range(2):
            _drawer(.34*(i-2),1.185,-.704-.152*j,.327,.134,"oak" if (i+j)%3 else "endwood")
    _flagon(-.757,1.314,-.575)
    _flask(-.541,1.359,-.575,.341,"glass","wax")
    _crock(-.377,1.33,-.575,.23,_CREAM,_RUSSET)
    _order(.577,1.336,-.575)
