"""Original orthographic scenery for the physical attic windows of No. 13.

Brass rose, star atlas, shelves and cabinet use only our tools/rooms kit.
No external artwork, type or models. Run in background Blender, -- --out DIR.
"""

import argparse
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy

sys.dont_write_bytecode = True
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--out", type=Path, required=True)
parser.add_argument("--kit", type=Path, default=Path(__file__).resolve().parent)
parser.add_argument("--size", type=int, default=448)
parser.add_argument("--samples", type=int, default=12)
rooms = ("cheek", "east", "west")
parser.add_argument("--rooms", choices=rooms, nargs="+", default=rooms)
parser.add_argument("--check", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
if not 128 <= args.size <= 1024 or not 1 <= args.samples <= 64:
    parser.error("Use size 128–1024 and 1–64 samples.")
if not bpy.app.background or bpy.data.filepath:
    parser.error("Use a fresh background process.")
sys.path.insert(0, str(args.kit.resolve()))

import bake
from furniture import dresser, shelf
from gallery import _Panel, _Wall, picture
from shapes import ball, box, lathe, mesh, rod, wire
from vessels import book, stack, vessel


GOLD = "brass:#c3924d"
BRONZE = "brass:#805734"
NUT = "oak:#6b432e"
INK = "#403026"
WINE = "leather:#873a2d"
SAIL = "paper:#ead4a6"
SEA = "paper:#385c63"


def wall_scene(name):
    # X to the right across the wall, Z up. Wall surface at Y=0.
    # Rear UV = ((x+.79)/1.58, (.789-y)/1.58) in game sash coordinates.
    # West cheek UV = ((-z-.134)/.846, (.417-y)/.846).
    scene = bake.prepare("weigh", args.size, args.samples)
    for obj in tuple(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)
    side = name == "cheek"
    span, center = (.846, -.006) if side else (1.58, -.001)
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = span
    scene.camera.location = (0, -2, center)
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGB"
    lime = "plaster:#d1b894" if name == "east" else "plaster:#cdb69a"
    box((0,.030,center), (span+.12,.060,span+.12), lime, 0)

    # The existing physical surrounds are included for indirect light only.
    ceiling = .417 if side else .789
    box((0,-.24,ceiling+.026), (2,.56,.052), "oak:#886348").visible_camera = False
    box((0,-.23,-.347 if side else -.797), (2,.53,.054), NUT).visible_camera = False
    if not side:
        for sign in (-1,1):
            box((sign*.815,-.25,0), (.050,.50,1.7), lime).visible_camera = False
    if side:
        eye, power = (-.197,-.165,.17), 3.8
    elif name == "west":
        eye, power = (-.175,-1.34,.17), 74
    else:
        eye, power = (.04,-1.475,.035), 86
    bake.softbox("Sash lamp", eye, power, (1,.58,.295), .084 if side else .145)
    bake.softbox("Low sky", (-.56,-.74,.36) if side else (.32,-1.42,.54),
                 3.4 if side else 11, (.43,.62,1), .40, (0,0,.03))
    bake.softbox("Warm return", (.43,-.39,.14) if side else (-.56,-.65,.48),
                 1.8 if side else 6.8, (1,.65,.37), .32, (0,0,.10))
    return scene


def cheek():
    # Folded brass points on an open mariner's rose, set clear of the wall.
    # Short vanes are verdigris on their trailing side.
    x, z = -.076, .047
    def at(angle, r, d, u=0):
        return x+.54*(r*sin(angle)+u*cos(angle)), -d*.67, z+.54*(r*cos(angle)-u*sin(angle))
    for r, w, tint in ((.138,.008,BRONZE),(.128,.002,GOLD)):
        wire([at(tau*j/64,r,.013) for j in range(64)],w,tint,closed=True)
    for j in range(8):
        a = j*pi/4+.31
        r = .209 if j%2==0 else .143
        side = .042 if j%2==0 else .029
        base = at(a,.016,.026)
        nose = at(a,r,.023)
        l, h = at(a,.060,.021,-side), at(a,.060,.021,side)
        ridge = at(a,.059,.054)
        mesh([base,h,nose,ridge],[(0,1,3),(1,2,3)],GOLD)
        mesh([base,ridge,nose,l],[(0,1,3),(1,2,3)],"paint:#385956" if j%2 else BRONZE)
        if j%2:
            rod(at(a,.134,0),at(a,.134,.022),.007,BRONZE)
        else:
            ball(at(a,.186,.026),(.009,)*3,GOLD)
    rod((x,0,z),(x,-.034,z),.021,"darkwood",n=32)
    ball((x,-.034,z),(.033,.016,.033),GOLD,n=24)
    rod((x,-.039,z),(x,-.052,z),.005,"iron")


def east():
    # A little view of the crossing above a row of pilot books.
    picture((-.265,-.004,.518),.512,.310,"islet",tilt=.021)
    dresser((-.255,-.162,-.77),.811,.304,.841,NUT,1)
    for i, (x,w,h,mat) in enumerate((
            (-.578,.071,.267,WINE),(-.508,.061,.244,"linen:#41575a"),
            (-.438,.073,.276,"leather:#81522e"),(-.375,.048,.215,WINE))):
        book((x,-.166+.009*sin(i*5),.071),w,h*.707,h,mat)
    book((-.228,-.163,.071),.059,.175,.256,"leather:#54332b",lean=-.37)
    stack((-.041,-.163,.071),.247,.195,.139,seed=131)
    vessel((.014,-.177,.210),"bottle",.142,"glass:#476057")

    # Dried sea holly kept in a glazed vase on a narrow shelf.
    shelf((.313,0,.109),.306,.173,"oak")
    vessel((.279,-.085,.109),"vase",.241,"glaze:#416360")
    rng = Random(417)
    for i in range(9):
        s = i/4-1
        peak = (.279+.141*s,-.084+.038*cos(i*5),.632-.14*s*s+rng.uniform(-.035,.035))
        wire([(.279,-.085,.327),(.279+.051*s,-.083,.424),peak],.0027,"leaf",smooth=True)
        a = .52*s
        for sign in (-1,1):
            ball((peak[0]+sign*.018,peak[1],peak[2]-.047),(.014,.012,.084),
                 "leaf:#726b3b",rot=(0,a+.63*sign,0),n=10)
        ball(peak,(.039,.034,.054),"linen:#67716b",rot=(0,a,0),n=12)


def atlas():
    # An imagined northern sky on rag paper, suspended between two
    # boxwood rollers. The broad blue field survives through the tiny sash.
    x, z = -.152,.273
    paper = _Wall((x,-.009,z),"back")
    chart = _Panel(paper,.302,.302,.004)
    chart.fill(SAIL,0,[(-12,5),(112,5),(112,95),(-12,95)])
    for i, (r, shade) in enumerate(((42,INK),(41,"#c99f61"),(39,"#83583a"),
                                     (38,SEA),(32,"#999776"),(31.5,SEA),
                                     (21,"#999776"),(20.5,SEA),(10,"#999776"),(9.5,SEA))):
        chart.oval(shade,i+1,50,50,r,r,n=72)
    def pt(a, r):
        return 50+r*sin(a),50+r*cos(a)
    for i in range(24):
        a = i*tau/24
        chart.line("#aa956e",11,pt(a,4),pt(a,38),.23)
        chart.line(INK,12,pt(a,39),pt(a,41),.42)
    rng = Random(1318)
    for j in range(12):
        line = []
        for k in range(5):
            angle = j*tau/12+.23*sin(k*4+j)
            line.append(pt(angle, 12+5*k+rng.uniform(-2.9,2.9)))
        for a,b in zip(line,line[1:]):
            chart.line("#a4b3a1",13,a,b,.28)
        for k,(u,v) in enumerate(line):
            r = 1.12 if k==1 else .57
            chart.oval("#f6dda2",14,u,v,r,r,n=10)
    for i in range(108):
        u,v = pt(rng.random()*tau,rng.uniform(2,37))
        chart.oval(SAIL,15,u,v,.22,.22,n=6)
    # Two smaller insets at the lower corners.
    for u in (3,97):
        chart.oval("#825838",16,u,19,10,10,n=32)
        chart.oval(SAIL,17,u,19,9,9,n=32)
        chart.oval(SEA,18,u,19,7,7,n=32)
        chart.oval("#b19057",19,u,19,6,1.9,.41,n=24)
        for i in range(4):
            chart.line("#ae9058",20,(u-8,36+i*3),(u+8,36+i*3),.58)
    paper.finish()
    for h in (z-.136,z+.136):
        rod((x-.197,-.016,h),(x+.197,-.016,h),.010,NUT,n=20)
        for sign in (-1,1):
            ball((x+sign*.196,-.016,h),(.017,)*3,GOLD)
    for side in (-1,1):
        wire([(x+side*.131,-.012,z+.136),(x,-.012,.502)],.003,"rope")
    rod((x,0,.50),(x,-.019,.50),.007,BRONZE)


def west():
    atlas()
    dresser((-.080,-.156,-.77),1.230,.289,.696,NUT,0)
    stack((-.244,-.153,-.074),.329,.202,.112,seed=9)
    # A bundle of tightly rolled charts in a leather chart case.
    for x, h, r in ((-.622,.50,.035),(-.553,.384,.032),(-.485,.438,.031)):
        lathe((x,-.161,-.074),[(0,0),(r,0),(r,h),(r-.007,h),(r-.009,h-.14),(0,h-.14)],SAIL)
        rod((x,-.161,h-.182),(x,-.161,h-.164),r+.001,WINE)
    box((-.554,-.160,.048),(.248,.130,.244),WINE,.011)
    for h in (-.054,.155):
        box((-.554,-.160,h),(.251,.134,.011),BRONZE)
    # A pair of long brass plotting dividers hangs beside the chart.
    x = .478
    rod((x,0,.576),(x,-.054,.576),.011,BRONZE)
    wire([(x-.025,-.036,.493),(x,-.035,.585),(x+.025,-.036,.493)],.004,"leather")
    for sign in (-1,1):
        rod((x,-.030,.496),(x+sign*.124,-.030,.171),.021,GOLD,.008,n=12)
        rod((x+sign*.124,-.030,.171),(x+sign*.157,-.030,.080),.008,"steel",.001)
    rod((x,-.014,.496),(x,-.049,.496),.036,BRONZE,n=24)
    ball((x,-.050,.496),(.035,.014,.035),GOLD)
    rod((x-.081,-.043,.312),(x+.081,-.043,.312),.005,"steel")
    box((x+.085,-.043,.312),(.016,.020,.031),GOLD)


if not args.check:
    args.out.mkdir(parents=True, exist_ok=True)
for name in args.rooms:
    scene = wall_scene(name)
    {"west": west, "east": east, "cheek": cheek}[name]()
    bpy.context.view_layer.update()
    print(f"{name}: {len(scene.objects)} objects", flush=True)
    if not args.check:
        dest = (args.out / (name+".png")).resolve()
        scene.render.filepath = str(dest)
        if "FINISHED" not in bpy.ops.render.render(write_still=True) or not dest.is_file():
            raise RuntimeError(f"Unfinished wall plate {name}")
