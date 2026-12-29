"""Baker's window, no. 7. The last batch cools on the floured workbench.

Original geometry for this village. Scored bread, bent willow, linen, oven
peel and trestles are modelled here from sections, with no external assets.
"""
from math import cos, pi, sin, tau

from pigments import material
from shapes import ball, box, lathe, mesh, rod, wire


def _oven_finish():
    """One finish for the batch. Blend how far each patch baked with
    centimetre-scale browning and the finer blistered skin of the crust."""
    crust = material("flat:#ae5c23").copy()
    crust.name = "Baker's stone oven"
    tree = crust.node_tree
    link = tree.links.new
    def node(kind, x, y):
        n = tree.nodes.new("ShaderNode"+kind)
        n.location = (x,y)
        return n
    surface = next(n for n in tree.nodes if n.bl_idname=="ShaderNodeBsdfPrincipled")
    surface.inputs["Roughness"].default_value = .69
    coords = node("TexCoord",-1480,0)
    field = node("Attribute",-1170,380)
    field.attribute_name = "toast"
    tone = field.outputs["Fac"]
    for j,(size,strength) in enumerate(((19,.95),(126,.73))):
        grain = node("TexNoise",-1140,-30-385*j)
        link(coords.outputs["Object"],grain.inputs["Vector"])
        grain.inputs["Scale"].default_value = size
        grain.inputs["Detail"].default_value = 3.5
        grain.inputs["Roughness"].default_value = .69
        centered = node("Math",-930,-95-350*j)
        centered.operation = "SUBTRACT"
        link(grain.outputs["Fac"],centered.inputs[0])
        centered.inputs[1].default_value = .5
        mix = node("Math",-880+j*213,290)
        mix.operation = "MULTIPLY_ADD"
        link(centered.outputs[0],mix.inputs[0])
        mix.inputs[1].default_value = strength
        link(tone,mix.inputs[2])
        tone = mix.outputs[0]
    ramp = node("ValToRGB",-434,314)
    link(tone,ramp.inputs["Fac"])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = .235,(.082,.018,.005,1)
    stops[1].position, stops[1].color = .942,(.927,.806,.623,1)
    for p,c in ((.431,(.308,.078,.016,1)),(.577,(.520,.193,.041,1)),
                (.708,(.676,.330,.112,1)),(.812,(.812,.561,.318,1))):
        stops.new(p).color = c
    link(ramp.outputs["Color"],surface.inputs["Base Color"])
    relief = node("Bump",-420,-288)
    relief.inputs["Strength"].default_value = .61
    relief.inputs["Distance"].default_value = .0039
    link(grain.outputs["Fac"],relief.inputs["Height"])
    link(relief.outputs["Normal"],surface.inputs["Normal"])
    return crust


def _loaf(p, length, depth, height, spin, crust, cuts, seed, tilt=0):
    """Along the loaf, bend successive sections around the cuts. The deep
    side of each cut exposes crumb and one side curls up into a crust ear."""
    n, m = (82,42) if cuts else (76,56)
    toast = {1:.464,2:.516,3:.41,4:.468,8:.499,11:.535}[seed]
    verts, faces, finish = [(-length/2,0,0)], [], [toast-.08]
    for i in range(1,n):
        u = i*2/n - 1
        shoulder = (1-abs(u)**(2.9 if tilt else 2.44))**.54
        for j in range(m):
            a = j*tau/m
            if cuts:
                cut = min(cuts,key=lambda c: abs(u-c))
                axis = (.66 if tilt else .411)+.29*sin(4*cut+seed)
                opening = max(0.,1.73*(cos(a-axis)-.415))
                width = (.082 if tilt else .109)*(1+.21*sin(6*a+seed+cut*5))
                split = (u-cut+.018*cos(7*a+seed+cut*4))/width
                slant = (.402 if tilt else (-.36 if seed==3 else .324))
                diagonal = slant*sin(a-.73+.074*sin(u*5+seed))*(1-u*u)
            else:
                # The large boule tears along its length rather than across it.
                axis = .829-.486*u+.083*sin(6*u)+.036*cos(29*u)
                opening = max(0.,1-(u/.886)**2)
                width = .304+.055*sin(11*u)+.037*sin(32*u)
                split = sin(a-axis)/width if cos(a-axis)>0 else 3
                diagonal = 0
            x = u + diagonal + .015*shoulder*sin(5*a+9*u+seed)
            t = split/max(.05,opening)
            lip = max(0.,1-1.46*abs(t-1.08))*opening
            burst = max(0.,1-abs(t))*opening
            flour = max(0.,1-.83*abs(t+.98))*opening
            pore = sin(55*u+seed+4*a)*sin(13*a+u)+.34*sin(66*u-11*a+seed)
            blister = max(0.,pore-.49)
            broken = .023*sin(27*u+seed+5*a)+.017*sin(8*a-6*u)+.079*blister
            r = shoulder*(1+.129*lip-.174*burst+broken+.024*sin(3*a+seed))
            y = -.5*depth*r*sin(a)
            z = r*height*cos(a)*(.5 if tilt else .65)
            if not tilt:
                z = max(-.35*height,z)
            verts.append((x*length/2,y,z))
            baked = toast-.093*abs(u)**3+.044*cos(a)+.052*sin(8*u+3*a+seed)
            dust = max(0.,sin(14*u+a+seed)+.52*cos(4*a+9*u)-.67)
            finish.append(baked+.236*burst-.22*lip+.127*flour+.119*dust-.088*blister)
            if i>1:
                b, c = 1+(i-2)*m+j, 1+(i-2)*m+(j+1)%m
                faces.append((b,c,c+m,b+m))
    end = len(verts)
    verts.append((length/2,0,0))
    finish.append(toast-.08)
    for j in range(m):
        a, b = 1+j, 1+(j+1)%m
        faces.extend(((0,b,a),(a+(n-2)*m,b+(n-2)*m,end)))
    loaf = mesh(verts,faces,crust,smooth=True)
    field = loaf.data.attributes.new("toast","FLOAT","POINT")
    field.data.foreach_set("value",finish)
    loaf.rotation_euler = (0,tilt,spin)
    loaf.location = p if tilt else (p[0],p[1],p[2]+.35*height)


def _basket(x, y, z, crust):
    def strand(t, u, r=0):
        spread = u*(1.34-.34*u)
        return (x+(.136+.076*spread+r)*cos(t),
                y+(.128+.059*spread+r)*sin(t),z+.21*u)
    # The withies cross the uprights on alternating sides.
    for i in range(20):
        a = i*tau/20
        wire([strand(a+.045*v,v) for v in (0,.33,.66,1)],.007,"rope:#92522b")
    for i in range(12):
        u = (i+.5)/12
        wire([strand(j*tau/80+.045*u,u,.0058*cos(j*pi/4+i*pi))
              for j in range(80)],.0094,"rope:#b97c41" if i%3 else "rope:#a06230",closed=True)
    for i in range(3):
        def plait(a):
            t = i*tau/3+14*a
            return strand(a,1+.037*sin(t),.008*cos(t))
        wire([plait(j*tau/144) for j in range(144)],.008,"rope:#ce9457",closed=True)
    ball((x,y,z+.014),(.289,.265,.028),"rope:#825130")
    _loaf((.465,1.149,-.06),.62,.124,.125,0,crust,
          (-.53,-.01,.51),8,-1.837)
    _loaf((.707,1.083,-.001),.728,.141,.138,0,crust,
          (-.41,.132,.573),4,-1.326)
    _loaf((.536,.989,-.137),.44,.142,.153,0,crust,
          (-.37,.26),11,-1.708)


def _bench():
    # Twin trestles with a pegged through-stretcher below the apron.
    for side in (-1,1):
        x = side*.69
        box((x,1.072,-.967),(.124,.483,.066),"oak:#754325",.009)
        box((x,1.072,-.689),(.099,.130,.516),"endwood:#603a26",.006)
        box((x,1.072,-.472),(.122,.522,.088),"oak",.009)
        for s in (-1,1):
            rod((x,1.072+s*.043,-.727),(x,1.072+s*.217,-.491),
                .035,"oak:#82512e",.042,n=6)
        box((side*.778,1.068,-.779),(.026,.103,.133),"endwood",.004,(0,side*.09,0))
    box((0,1.07,-.796),(1.654,.067,.077),"oak:#704229",.005)
    box((0,.855,-.492),(1.302,.048,.136),"paint:#344d45",.007)
    for x in (-.594,.594):
        rod((x,.835,-.476),(x,.827,-.476),.011,"endwood",n=10)
    box((0,1.075,-.409),(1.776,.592,.062),"oak:#80401e",.008)
    box((0,.791,-.427),(1.751,.023,.014),"darkwood",.004)


def _linen():
    # Two faded red selvedges. The towel runs under the bread board and
    # turns over the baker's side of the bench.
    verts, faces, lines = [], [], []
    for k, (y,z) in enumerate(((1.241,-.375),(.826,-.375),(.786,-.375),
                               (.776,-.382),(.772,-.415),(.773,-.452),
                               (.766,-.512),(.761,-.585),(.757,-.67))):
        for i in range(27):
            u = i/26
            wave = .014*sin(5*pi*u+.26*k)+.007*cos(11*pi*u-.21*k)
            t = max(0.,(k-3)/5)
            verts.append((-.414+.393*u+.033*t,
                          y + t*wave, z + t*(.087*u+.37*wave)))
            if k and i:
                a = k*27+i
                faces.append((a-28,a-1,a,a-27))
                lines.append(i in (3,4,6,23))
    cloth = mesh(verts,faces,"linen:#e7ce9e",smooth=True)
    cloth.data.materials.append(material("linen:#963c28"))
    for face, line in zip(cloth.data.polygons,lines):
        face.material_index = int(line)


def _peel():
    # A broad, tapered wooden blade with shoulders flowing into its handle.
    path = [(-.148,0),(-.186,.023),(-.207,.096),(-.206,.254),
            (-.189,.318),(-.143,.365),(-.065,.402),(-.033,.439),
            (-.025,.478),(-.021,.857),(-.028,.878),(-.024,.902),(0,.914)]
    path += [(-x,z) for x,z in reversed(path[:-1])]
    n = len(path)
    verts = [(u,y*min(1.,.27+v*8),v) for y in (-.018,.018) for u,v in path]
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    for i in range(n):
        j = (i+1)%n
        faces.append((i,j,j+n,i+n))
    peel = mesh(verts,faces,"endwood:#82401f")
    peel.location = (-.427,1.442,-.211)
    peel.rotation_euler.y = -.116
    rod((-.53,1.501,.663),(-.53,1.39,.663),.012,"iron")
    ball((-.53,1.389,.663),(.032,.015,.032),"iron")
    for h in (.097,.248,.313):
        for dx in (-.13,.13):
            x = -.427+dx*cos(.116)-h*sin(.116)
            z = -.211+dx*sin(.116)+h*cos(.116)
            rod((x,1.426,z),(x,1.421,z),.006,"oak:#583119",n=10)


def _sieve():
    # Bent beech hoop and a fine, inset wire cloth. Its hanging loop is a
    # little off centre where the ends of the hoop overlap at the join.
    x, y, z = .079,1.47,.409
    rot = (pi/2,0,0)
    lathe((x,y,z),[(.147,0),(.161,0),(.164,.007),(.164,.086),
                   (.16,.091),(.148,.091),(.145,.087),(.145,.008),(.147,0)],
          "ash:#a46738",40,rot)
    for dy in (.008,.081):
        lathe((x,y-dy,z),[(.163,0),(.166,.002),(.166,.007),(.163,.009)],
              "oak:#704127",40,rot)
    for i in range(-12,13):
        offset = i*.0115
        span = (.148**2-offset**2)**.5
        wire([(x+offset,y-.014,z-span),(x+offset,y-.014,z+span)],.0013,"steel:#746450")
        wire([(x-span,y-.016,z+offset),(x+span,y-.016,z+offset)],.0013,"steel:#746450")
    rod((x-.023,1.50,.678),(x-.023,1.385,.678),.012,"endwood")
    wire([(x-.076,y-.041,z+.145),(x-.035,y-.044,.674),
          (x-.026,y-.044,.693),(x-.011,y-.044,.685),
          (x+.043,y-.041,z+.157)],.005,"leather",smooth=True)


def _flour():
    # Hand-pushed mound, broader to the right where the scraper has stopped.
    verts = [(-.679,1.018,-.274)]
    faces = []
    for k,(r,h) in enumerate(((.026,.093),(.052,.07),(.084,.039),(.113,.012),(.139,.001))):
        for j in range(28):
            a = tau*j/28
            spread = r*(1+.13*sin(3*a)+.063*cos(8*a+k*.3))
            verts.append((-.679+.005*k+spread*cos(a),1.018+.93*spread*sin(a),
                          -.378+h*(1+.081*sin(7*a+k))))
            b, c = 1+28*k+j,1+28*k+(j+1)%28
            faces.append((b,c,0) if not k else (b,c,c-28,b-28))
    mesh(verts,faces,"chalk:#e9dabe",smooth=True)
    box((-.74,1.124,-.313),(.181,.004,.126),"pewter",.002,(-.167,0,.21))
    rod((-.836,1.115,-.251),(-.642,1.155,-.251),.019,"darkwood",.02)


def build():
    crust = _oven_finish()
    _bench()
    _peel()
    _sieve()
    _linen()
    _flour()
    box((-.055,1.032,-.357),(.879,.444,.036),"ash:#ca955e",.009)
    _loaf((-.257,1.013,-.339),.435,.349,.214,-.131,crust,(-.42,.086,.512),1)
    _loaf((.17,1.061,-.339),.385,.329,.204,.22,crust,(-.254,.333),3)
    _loaf((-.041,1.048,-.166),.472,.337,.227,.086,crust,(),2)
    _basket(.585,1.071,-.378,crust)
