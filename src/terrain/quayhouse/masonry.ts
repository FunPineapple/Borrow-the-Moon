import {
  BufferAttribute, BufferGeometry, Color, Mesh,
  type DataTexture, type Group,
} from 'three'
import type { Context } from '../../api'
import { masonryMaterial } from './surfaces'

type P=[number,number,number]
const {sin,cos,PI,abs,min,max,sqrt}=Math
const sat=(v:number)=>max(0,min(1,v))

/** Work each block as a welded rounded cuboid. Clip a different corner and
 * cut small, coherent chips into the edges before deforming the entire solid
 * into the final voussoir, battered jamb or worn tread. All faces, including
 * the back and intrados, share the same chipped silhouette. */
export function masonry(ctx:Pick<Context,'sim'|'quality'>,parent:Group,grit:DataTexture) {
  const low=ctx.quality==='low'
  // Allocate for the present loft up front. The buffers can still grow
  // if the layout changes. A welded block uses less than six indices
  // per vertex, including its return faces.
  let size=low?17_600:38_400
  let positions=new Float32Array(3*size), phases=new Float32Array(size)
  let colors=new Uint16Array(3*size), wear=new Uint16Array(2*size)
  let indices:Uint16Array|Uint32Array=new Uint16Array(6*size)
  let nv=0,ni=0
  function reserve(vertices:number) {
    if(nv+vertices<=size)return
    size=max(nv+vertices,2*size)
    const p=new Float32Array(3*size), f=new Float32Array(size)
    const c=new Uint16Array(3*size), w=new Uint16Array(2*size)
    const ix=size>65535?new Uint32Array(6*size):new Uint16Array(6*size)
    p.set(positions)
    f.set(phases)
    w.set(wear)
    c.set(colors)
    ix.set(indices)
    positions=p
    phases=f
    wear=w
    colors=c
    indices=ix
  }
  function face(a:number,b:number,c:number) {
    indices[ni++]=a
    indices[ni++]=b
    indices[ni++]=c
  }
  const color=new Color()
  const pigment=(v:number)=>Math.round(65535*sat(v))
  function point(x:number,y:number,z:number,shade:number,rim:number,cut:number,phase:number) {
    const id=nv++, p=3*id
    positions[p]=x
    positions[p+1]=y
    positions[p+2]=z
    colors[p]=pigment(color.r*shade)
    colors[p+1]=pigment(color.g*shade)
    colors[p+2]=pigment(color.b*shade)
    // Rim is in [0,1]. Corner, chip and breakage sum to at most 2.15.
    // Round these non-negative weights by biasing the integer conversion.
    wear[2*id]=rim*65535+.5
    wear[2*id+1]=cut*(65535/2.25)+.5
    phases[id]=phase
    return id
  }
  let seed=19241
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const pick=(palette:number[])=>palette[Math.floor(rnd()*palette.length)]
  const granite=()=>pick([0x807870,0x646367,0x625b58,0x837971,0x605b56,0x928879,0x786b5e,0x787779])
  const arch=()=>pick([0x957b63,0x99876e,0xb1926d,0xa4937f,0x8d7964,0x967c65])
  const spalls=[.431,-.153,.318,.076]
  // Where each slab has lost a flake to hauling the pot. The first
  // coordinate is measured across the stair at the widest part of the
  // scar. Its rake, depth and width depend on the stone's bedding.
  const scars=[[-.197,.47,.047,.31,.008,.035],[.316,-.64,.054,.23,.021,.061],
    [-.268,-.27,.054,.36,.002,.029],[.544,.73,.052,.28,.027,.069]]
  // Reuse the lattice across stones. Each axis coordinate occurs in
  // many vertices, including the two strips that meet at each edge.
  const gridX:number[]=[], gridY:number[]=[], gridZ:number[]=[], waveY:number[]=[]
  // Preserve the existing deep-core cut, including its waterline limits.
  const cores=[-1.63,.71,.29,5.8,-.72,-.306]
  let lookup=new Int32Array(0)
  type Warp=(u:number,v:number,d:number)=>P
  function block(cx:number,cy:number,cz:number,w:number,h:number,d:number,tint:number,
      bevel=.029, detail=1, transform?:Warp, step=-1) {
    const r=min(bevel,min(w,h,d)*.37), phase=rnd()*55, n=detail===0?3:low?5:detail===2?9:7
    // Only plain closed beds. The bevel stays outside the box inset by r.
    // Shear and grain move a face inward by at most 6 mm beyond that.
    // Local y is world height. Keep all six faces above the mirror clip
    // and in front of the original deep cut. Allow 12 mm for grain.
    if(detail===0&&!transform&&step<0&&cy-h*.5-.012>1.5&&cz-d*.5-.012>-.306){
      const inset=r+.012, a=w*.5-inset,b=h*.5-inset,c=d*.5-inset
      cores.push(cx-a,cx+a,cy-b,cy+b,cz-c,cz+c)
    }
    const edge=sin(phase)*.006, tilt=(rnd()-.5)*.009
    const cutX=rnd()<.5?1:-1,cutY=rnd()<.5?1:-1
    // Most of the erosion lives along the nosing. Spend the extra samples
    // across the step so the small cuts survive the low tier as well.
    const run=step>=0?Math.max(n,4+Math.ceil(w/(low?.088:.042))):n
    // Six rectangular grids share their outer rows and corners.
    reserve(2+2*(2*run*n+n*n))
    const count=[run,n,n]
    const slots=(run+1)*(n+1)*(n+1)
    if(lookup.length<slots)lookup=new Int32Array(slots)
    lookup.fill(-1,0,slots)
    const grid=(s:number,i:number,N:number)=>{
      const a=s*.5
      if(i===0)return -a
      if(i===N)return a
      if(N>=7&&(i===1||i===N-1))return (i===1?-1:1)*(a-r*.48)
      const m=N>=7?2:1
      return ((i-m)/(N-2*m)*2-1)*(a-r)
    }
    for(let i=0;i<=run;i++)gridX[i]=grid(w,i,run)
    for(let i=0;i<=n;i++){
      gridY[i]=grid(h,i,n)
      gridZ[i]=grid(d,i,n)
      waveY[i]=cos(19*gridY[i]+phase*.83)
    }
    color.setHex(tint)
    const vertex=(i:number,j:number,k:number)=>{
      const id=(i*(n+1)+j)*(n+1)+k
      if(lookup[id]!==-1)return lookup[id]
      let x=gridX[i],y=gridY[j],z=gridZ[k]
      const wx=w*.5-abs(x), wy=h*.5-abs(y), wz=d*.5-abs(z)
      const facing=sat(.5+z/d)
      const a=sin(x*21+z*12+phase)*waveY[j]
      const b=sin(x*37+y*42-z*55+phase*3)
      const edgeDistance=max(min(wx,wy),min(max(wx,wy),wz))
      const rim=sat(1-edgeDistance/(2.45*r))
      const corner=sat(1-(w*.5-cutX*x+h*.5-cutY*y)/(r*3.3))*facing
      const chip=sat((a*.62+b*.51-.33)*1.57)*rim
      // Radially project a chamfered core. Limiting the cut depth keeps
      // every bevel outside the core, even on the narrow spring ledges.
      const dx=Math.sign(x)*max(0,r-wx),dy=Math.sign(y)*max(0,r-wy),dz=Math.sign(z)*max(0,r-wz)
      const mag=sqrt(dx*dx+dy*dy+dz*dz)||1
      const relief=min(.54,.46*corner+.32*chip)
      const p=r*(.977+.027*a+.033*b-relief)/mag-1
      x+=dx*p+edge*(y/h)*.55
      y+=dy*p+tilt*(x/w)*.61
      z+=dz*p+min(.0039,r*.125)*a+min(.0021,r*.065)*b
      let breakage=0,contact=1
      if(step>=0) {
        // The pot warp scores the left lip on its way down the stair.
        // Broader, angled flakes break off at the vulnerable joint ends.
        const u=cx+x
        const score=sat(1-abs(u+.481+.096*step)/.079)
        const split=sat(1-abs(u-spalls[step])/.156)
        const end=sat(1-wx/.124)*(.5+.5*cutX*Math.sign(x))
        const width=.027+.018*sat(a+.43*b)+max(.049*score,.058*split,.049*end)
        const bite=max(0,width-(h*.5-y)*1.18-(d*.5-z))
        breakage=sat(bite*22.)
        y-=.32*bite
        z-=.52*bite
        z+=facing*.0046*sin(14*u+phase)
        contact-=.42*sat((.106-(h*.5+y))/.076)*facing
        // Two of the diagonal splits run up through the lip. The others
        // retain a narrow overhang. Cut back through the grid so the bevel
        // and the riser still share a solid edge.
        const drop=h*.5-y-.081, scar=scars[step]
        const along=u-scar[0]-scar[1]*drop
        const bed=drop-.16*along
        const loss=max(0,scar[2]-scar[3]*abs(along)-max(-.61*bed,.34*bed))
        const back=d*.5-z, exposed=sat(1-back*4.6), depth=loss*exposed
        const rake=u-scar[0]+scar[1]*(.054-back)
        const nick=max(0,scar[4]-max(.13*rake,-.24*rake)-.112*back)
        y-=nick*sat(.5+y/h)
        // The scar is cut into a projecting shoulder. Keep the mortar
        // tucked under the stone and the flat sole fully bedded.
        const shoulder=sat(1.58-3.89*abs(u-scar[0]))*sat(1.41-drop*9)
        z+=scar[5]*shoulder*exposed-depth-.23*nick
        const splitFace=sat(max(depth*24,nick*46))
        contact*=1-splitFace*(.33-.27*sat(.5+bed*13))
        breakage=max(breakage,splitFace)
      }
      if(transform) [x,y,z]=transform(x,y,z)
      const shade=(.94+.095*a+.037*b)*(1-.16*rim-.14*chip+.19*breakage)*contact
      const s=point(cx+x,cy+y,cz+z,shade,rim,corner+.5*chip+.65*breakage,phase)
      lookup[id]=s
      return s
    }
    function side(axis:number,positive:boolean) {
      const k=positive?count[axis]:0
      const p=(a:number,b:number)=>axis===0?vertex(k,a,b):axis===1?vertex(b,k,a):vertex(a,b,k)
      for(let i=0;i<count[(axis+1)%3];i++){
        let a=p(i,0),b=p(i+1,0)
        for(let j=1;j<=count[(axis+2)%3];j++) {
          const c=p(i+1,j),d=p(i,j)
          if(positive){face(a,b,c); face(a,c,d)}
          else {face(a,c,b); face(a,d,c)}
          a=d
          b=c
        }
      }
    }
    for(let axis=0;axis<3;axis++){side(axis,false);side(axis,true)}
  }
  // Lime behind the quoins stays a finger's width back from the
  // shallowest face. The jamb bed returns farther into the reveal.
  const mortar=0x827764
  block(-.462,3.05,-.54,2.497,5.7,.532,0x282126,.014,0)
  block(-1.185,3.9,-.143,.614,3.95,.319,mortar,.018,0)
  // Leave the mortar shy of even the deepest chips on the door side.
  for(const sign of [-1,1]) block(.7675*sign,3.45,-.152,.302,2.07,.37,mortar,.014,0)
  // Exposed left wall. Infill stones are smaller between the long granite
  // quoins. Some courses run into the jamb below the projecting impost.
  const courses=[2.375,2.73,3.015,3.42,3.883,4.151,4.446,4.871,5.18,5.515,5.834]
  for(let j=1;j<courses.length;j++) {
    const a=courses[j-1],b=courses[j]
    const joints=j%3===0?[-1.72,-1.315,-.875]:[-1.72,-.875]
    for(let i=1;i<joints.length;i++){
      const l=joints[i-1],u=joints[i]
      block((l+u)/2,(a+b)/2,-.15+(rnd()-.5)*.031,u-l-.005,b-a-.004,.40,granite(),.034+rnd()*.017,1)
    }
  }
  const spring=4.48, radius=.573, sill=2.52
  for(const sign of [-1,1]) {
    const course=sign<0?[sill,2.897,3.16,3.643,4.013,4.354]:[sill,2.86,3.278,3.599,4.032,4.354]
    // The bed on each side pitches independently. Cut both meeting stones
    // to that pitch, keeping the sill and the impost level.
    const beds=sign<0?[0,.012,-.019,.008,-.011,0]:[0,-.016,.009,.018,-.012,0]
    for(let i=1;i<course.length;i++) {
      const a=course[i-1], b=course[i], h=b-a-.004
      const w=(sign<0?.326:.351)+.033*rnd()
      // Chips from carrying pots through the opening stop short of the oak.
      const blow=sign<0?[.033,.073,.046,.061,0][i-1]:[.068,.041,.086,0,.032][i-1]
      const batter=(i===3||i===4) ? .82 : 1
      block(sign*(radius+w*.5),.5*(a+b),-.135+.024*rnd(),w,h,.44,arch(),.022+rnd()*.013,2,
        (x,y,z)=>{
          const along=w*.5+sign*x, t=sat(.5+y/h)
          const pitch=(beds[i-1]*(1-t)+beds[i]*t)*(.5-along/w)
          const nick=max(0,1.23*blow-along-(.22-z)-.71*abs(y-.24*h*sin(i*5+sign)+.36*along))
          const splay=sat((z-.042)/.178)*(.008+.008*cos(i*4+sign))*(1-along/w)
          // Opposite corners split along the bed. Leave a short unworn
          // land next to the aperture and take the arris off the outside.
          const foot=i%2?sign:-sign
          const flake=max(0,.087+.034*sin(4*i+sign)-(w-along)-(.22-z)-.57*(h*.5+foot*y))
          const rock=sat((z-.04)/.18)*(.010*cos(y*23+sign*i)+.043*x*sin(i*3+sign))
          return [x+sign*batter*(splay+.47*nick-.36*flake),y+pitch+.22*foot*flake,
            z+batter*(rock-.42*nick-.36*flake)+.025*y*sign]
        })
    }
    // The projecting moulding returns into the wall ahead of the hinged
    // oak stop. Leave a full 570 mm radius for the door and pivot behind.
    const ledge=(offset:number):Warp=>(x,y,z)=>{
      const seat=sat((.222-z)/.121)*sat(.57-sign*x/.44)
      return [x+sign*offset*seat,y,z]
    }
    block(sign*.745,4.386,-.127,.411,.064,.519,granite(),.015,1,ledge(.042))
    block(sign*.745,4.449,-.116,.443,.058,.54,0xb39c7d,.013,1,ledge(.066))
  }
  // Bed angles at the intrados and offsets at the shoulder, in degrees.
  // One setting per joint, shared by both neighbours and the mortar bed.
  const angles=[0,15,26,43,55,71,82.5,97,109,124,138,149,167,180]
  const rake=[0,-1.1,1.3,-.8,.7,-1.5,-.6,.4,1.6,-.9,1,-1.3,.8,0]
  const count=angles.length-1
  function wedge(i:number,liner:boolean) {
    const key=i===6
    const a=angles[i]*PI/180, b=angles[i+1]*PI/180
    const inner=radius+(liner?.009:0)
    const outer=liner?.926:key?1.023:.921+.036*rnd()
    const width=(b-a)*(inner+outer)/2-(liner?-.012:.006)
    const depth=liner?.26:.448+.032*rnd()
    const front=liner?.035:key?.177:.109+.029*rnd()
    const chip=[.032,.063,0,.038,.079,0,.046,.076,0,.052,.034,.067,0][i]
    block(0,spring,front-depth*.5,width,outer-inner,depth,
      liner?mortar:key?0xb39b7b:arch(),liner?.011:.016+.011*rnd(),liner?0:2,
      (x,y,z)=>{
        const rise=.5*(outer-inner)+y, r=inner+rise
        const t=.5-2*x/((inner+outer)*(b-a))
        const theta=a+(b-a)*t+((1-t)*rake[i]+t*rake[i+1])*(r-radius)/.36*PI/180
        // A few split lips, confined to the exposed front. The key stands
        // proud at its toe and the shoulders taper back into the wall.
        const exposed=sat((z+front-depth*.5-.008)/.118)
        const toe=exposed*(key?-.021:.006+.008*sin(i*4))*sat(1-rise/(outer-inner))
        const nick=liner?0:max(0,chip-rise-(depth*.5-z)-.56*abs(x-.053*cos(5*i)))
        const rad=r+toe+.49*nick
        return [cos(theta)*rad,sin(theta)*rad,z-.41*nick+.061*exposed*y*cos(i*4)]
      })
  }
  for(let i=0;i<count;i++){wedge(i,true);wedge(i,false)}
  // Bed the haunch stones against the adjacent springer. At the head
  // the beds change direction and rest on the back of the ring.
  for(const sign of [-1,1]) {
    for(let j=0;j<2;j++){
      const y0=.309*j, h=.309, from=(y:number)=>sqrt(.911**2-y*y)
      const w=.957-from(y0+h*.5)
      block(0,spring+y0+h*.5,-.156,w,h,.403,granite(),.018,1,(x,y,z)=>{
        const inner=from(y0+h*.5+y)
        return [sign*(inner+(.957-inner)*sat(.5+x*sign/w)),y,z]
      })
    }
    block(sign*.535,spring+.773,-.156,.844,.309,.403,granite(),.023,1,(x,y,z)=>{
      const u=x*sign+.535
      const lower=sqrt(max(.618**2,.87**2-u*u))
      return [x,lower+(.927-lower)*(.5+y/.309)-.773,z]
    })
  }
  block(-.492,5.609,-.16,.78,.388,.442,granite(),.041)
  block(.427,5.613,-.172,1.027,.401,.449,granite(),.049)
  block(-.362,5.895,-.174,2.69,.194,.65,0x514939,.03)
  // The treads step into a bed of dark infill. Cut the shallow hollow
  // farther into the walk line of each lip, leaving a flatter rear land
  // for the door and the next riser. The entire creel sits on a level pad.
  block(-.08,.49,.322,1.879,2.683,1.162,0x443e3c,.056,0)
  for(let i=0;i<4;i++) {
    const top=sill-.205*i
    const face=.344+.244*i
    const depth=i===0?.606:.399
    const edges=[[-1.058,-.635,.568,.977],[-1.019,-.06,.515,.976],[-1.031,-.517,.321,.977],[-1.114,.18,.996]][i]
    // Front corners in plan. Match the side cuts at each joint while
    // allowing individual slabs to project or settle behind a neighbour.
    const skew=[[0,-.012,.029,0],[0,.037,-.022,0],[0,-.024,.019,0],[0,.047,0]][i]
    const lip=[[-.006,.011,-.009],[.013,-.009,.007],[-.008,.012,-.004],[.009,-.011]][i]
    for(let j=1;j<edges.length;j++){
      const a=edges[j-1],b=edges[j],cx=(a+b)*.5
      block(cx,top-.119,face-depth*.5,b-a-.006,.236,depth,
        i===0?arch():granite(),.019+.012*rnd(),2,
        (x,y,z)=>{
          const t=sat(.5+x/(b-a)), crown=sat(.5+y/.236)
          const path=cx+x+.084*sin(1.94*i)
          const travel=sat(1.+(z-depth*.5)*3.42)
          const wear=Math.exp(-path*path/.108)
          // Hauling wears one side of a step more than the other. The
          // centre dips gently, with a sloping facet on the outer edge.
          const drift=cx+x-.751+.11*cos(i*4)+.43*(depth*.5-z)
          const graze=max(0,.018-max(.15*drift,-.079*drift))
          const dent=(.003+.022*travel)*wear+graze*travel
          const slant=(1-t)*skew[j-1]+t*skew[j]
          const pitch=(t-.5)*.014*cos(3*j+i)
          const nose=lip[j-1]+pitch-.014*wear*crown
          const end=max(0,.57*(abs(cx+x)-.882)-(depth*.5-z)-.76*abs(y+.032-.041*sin(i*4)))
          // Roll the high points back into the riser before they run
          // into the next footbed. Keep the front strictly monotone
          // in depth so even a very shallow bevel stays open.
          const front=z+travel*nose-.62*end
          const proud=max(0,front-depth*.5-.015)
          return [x+slant*travel-.32*Math.sign(cx+x)*end,
            y+crown*(travel*(pitch-.003)-dent),front-proud*proud/(.017+proud)]
        },i)
    }
    if(i<3) {
      const keep=seed
      block(-.02,top-.219,face-.187,1.921,.364,.311,0x433c37,.017,0)
      seed=keep
    }
  }
  block(1.34,1.748,.348,.79,.346,1.18,granite(),.022,2,(x,y,z)=>{
    const level=sat((y-.161)/.006)
    return [x,y+level*(.173-y),z]
  })
  block(1.31,.533,.32,.732,2.152,1.125,0x524a41,.066,0)
  for(let i=0;i<6;i++) {
    const crest=1.56+.15*rnd()
    block(-1.04+i*.438,crest-.258,1.014+.072*rnd(),.445,.523,.431,granite(),.069,1,(x,y,z)=>{
      const flank=i%2?x:-x
      const rake=max(0,.71*flank+.68*y+z-.372-.034*cos(i*5))
      const split=max(0,.116-abs(x-.084*sin(i*4)+.34*z)-(.216-z)-.44*(.261-y))
      return [x+(i%2?-.37:.37)*rake,y+.152*flank-.45*rake-.31*split,z-.27*rake-.42*split]
    })
  }
  // The cheek is braced by four courses of split granite. The outer
  // arris slopes away where blocks and the pot warp have struck it.
  for(let i=0;i<4;i++) {
    block(-1.275-i*.09,1.855-i*.304,.377+i*.25,.575,.76,.709,granite(),.081,1,(x,y,z)=>{
      const exposed=sat((z+.19)/.41)
      const flaw=max(0,z*.87-x-.32-.036*sin(i*5.1)+.023*exposed*cos(17*y+3*i))
      const crown=max(0,y-.76*x+.35*z-.411+.033*exposed*sin(z*14+i*3))
      const cleft=max(0,.096-(.2875+x)-.71*(.38-y)-.82*abs(z+.067-.071*i))
      const foot=.41+.52*cos(13*x-8*z+i*3)*sin(12*y+z*9)
      // A slanting bed parts at the outer corner of the cap. Keep the
      // lower shelf supporting the outer tread and the long wrack.
      const seam=.66*x+z-.03
      const split=i===0?max(0,.171-max(.84*seam,-.67*seam)-(.38-y)-.24*(x+.28)):0
      const edge=i===0?max(0,x+.46*z+.63*y-.437):0
      return [x+.42*flaw+.18*crown+(.007+.006*exposed)*foot+.18*cleft-.25*edge+.17*split,
        y-.57*crown-.047*x+(.016+.006*exposed)*foot-.29*cleft-.48*split-.42*edge,
        z-.38*flaw-.16*crown+(.013+.007*exposed)*foot-.32*edge]
    })
  }
  for(let i=0;i<5;i++) {
    block(-.437,2.19-.467*i,-.196,2.69,.471,.417,granite(),.032,0)
  }
  // The two stones below the creel apron dip towards the landing.
  // Their broken outer corners sit clear of the level pad above.
  block(1.54,1.603,1.035,.493,.55,.441,0x74675b,.057,1,(x,y,z)=>{
    const split=max(0,.74*x+y+z-.511)
    return [x-.27*split,y-.36*split-.076*x-.083*z,z-.31*split+.013*sin(19*x)]
  })
  block(1.131,1.584,1.047,.372,.563,.483,0x69625c,.047,1,(x,y,z)=>{
    const split=max(0,-x+.89*y+z-.397)
    const foot=max(0,.84*x+.58*y+z-.373)
    return [x+.35*split-.28*foot,y-.40*split+.12*x-.072*z-.52*foot,z-.24*split+.016*cos(17*x)-.28*foot]
  })

  // The far return is exposed to the bright strip of sky on a wide
  // orbit. Carry the mortar right up to the corner and across the head.
  const keep=seed
  block(-2.36,3.591,-.137,2.105,4.232,.291,mortar,.013,0)
  block(0,5.454,-.16,1.836,.648,.332,mortar,.014,0)
  block(-.066,1.681,.861,2.069,.365,.396,0x403b38,.024,0)
  block(-1.048,2.169,.14,.237,.286,.321,0x695b4d,.035,1,(x,y,z)=>[x,y+.059*x,z+.07*x])
  seed=keep

  // The seaward return only fills a small part of the orbit. A ring of
  // eight chamfered corners plus a recessed skirt gives each exposed ashlar
  // an individual silhouette at a fraction of the front wall's density.
  function returnStone(y:number,z:number,h:number,w:number,tint:number,front=false) {
    const a=h*.5,b=w*.5, corner=.037+rnd()*.033, slope=(rnd()-.5)*.026
    const phase=(front?0:68)+rnd()*31, depth=.884+rnd()*.033
    reserve(24)
    const base=nv
    const outline=[[-a+corner,-b],[a-corner,-b],[a,-b+corner],[a,b-corner],
      [a-corner,b],[-a+corner,b],[-a,b-corner],[-a,-b+corner]]
    for(let r=0;r<3;r++) {
      color.setHex(tint).multiplyScalar([.42,.61,1][r])
      for(let k=0;k<8;k++) {
        const [u,v]=outline[k], next=(k+1)%8
        const x=[.73,depth-.032,depth][r]
        const shrink=r===2?.018+.014*rnd():0
        const px=x+.013*(rnd()-.5),py=y+u*(1-shrink/a)+slope*v/w,pz=z+v*(1-shrink/b)+.014*(rnd()-.5)
        point(front?-pz:px,py,front?px-.849:pz,1,r===2?0:1,r===1?.63:0,phase)
        if(r<2) {
          const i=base+r*8+k,j=base+r*8+next
          face(i,j,j+8); face(i,j+8,i+8)
        }
      }
    }
    for(let k=1;k<7;k++)face(base+16,base+16+k,base+17+k)
  }
  let bottom=1.36
  for(let row=0;row<12;row++) {
    const h=.324+.066*rnd(), count=6+(row%3)
    let end=-.237
    for(let i=1;i<=count;i++) {
      const start=-.237-4.585*i/count+(i===count?0:.21*(rnd()-.5))
      returnStone(bottom+.5*h,(start+end)*.5,h-.003,end-start-.003,granite())
      end=start
    }
    bottom+=h
  }
  for(let i=0;i<11;i++) {
    const y=1.646+i*.389,count=i%3===0?4:3
    let start=1.69
    for(let j=1;j<=count;j++) {
      const end=1.69+1.748*j/count+(j===count?0:.24*(rnd()-.5))
      returnStone(y,(start+end)*.5,.385,end-start-.004,granite(),true)
      start=end
    }
  }
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(positions.subarray(0,3*nv),3))
  g.setIndex(new BufferAttribute(indices.subarray(0,ni),1))
  // Accumulate before removing buried neighbours so every retained edge
  // keeps its original shading, including the worn lips of the steps.
  g.computeVertexNormals()
  // One bit per convex core. All three corners must share a single
  // enclosing bed. Stop before the sign bit, reserved for live vertices.
  const map=new Int32Array(nv)
  for(let i=0,bit=1;i<cores.length&&bit>0;i+=6,bit<<=1){
    const l=cores[i],r=cores[i+1],b=cores[i+2],t=cores[i+3],near=cores[i+4],far=cores[i+5]
    for(let v=0,j=0;v<nv;v++,j+=3){
      const y=positions[j+1]
      if(y>b&&y<t&&positions[j]>l&&positions[j]<r&&positions[j+2]>near&&positions[j+2]<far)map[v]|=bit
    }
  }
  let kept=0
  for(let i=0;i<ni;i+=3){
    const a=indices[i], b=indices[i+1], c=indices[i+2]
    if(map[a]&map[b]&map[c]&0x7fffffff)continue
    map[a]|=1<<31; map[b]|=1<<31; map[c]|=1<<31
    indices[kept++]=a; indices[kept++]=b; indices[kept++]=c
  }
  // Reuse the mask as a stable index map. Keep only referenced vertices.
  let countLive=0
  for(let v=0;v<nv;v++)map[v]=map[v]<0?countLive++:-1
  const faceNormals=g.getAttribute('normal').array, normals=new Int16Array(3*countLive)
  const xyz=new Float32Array(3*countLive), grain=new Float32Array(countLive)
  const rgb=new Uint16Array(3*countLive), cut=new Uint16Array(2*countLive)
  for(let v=0;v<nv;v++){
    const p=map[v]
    if(p<0)continue
    for(let k=0;k<3;k++){
      xyz[3*p+k]=positions[3*v+k]
      rgb[3*p+k]=colors[3*v+k]
      normals[3*p+k]=Math.round(32767*faceNormals[3*v+k])
    }
    grain[p]=phases[v]
    cut[2*p]=wear[2*v]; cut[2*p+1]=wear[2*v+1]
  }
  for(let i=0;i<kept;i++)indices[i]=map[indices[i]]
  g.setIndex(new BufferAttribute(indices.slice(0,kept),1))
  g.setAttribute('position',new BufferAttribute(xyz,3))
  g.setAttribute('color',new BufferAttribute(rgb,3,true))
  g.setAttribute('cut',new BufferAttribute(cut,2,true))
  g.setAttribute('phase',new BufferAttribute(grain,1))
  g.setAttribute('normal',new BufferAttribute(normals,3,true))
  const mesh=new Mesh(g,masonryMaterial(ctx,grit))
  mesh.name='Granite threshold and cut voussoirs'
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
}
