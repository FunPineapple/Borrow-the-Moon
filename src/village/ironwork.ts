import { Color } from 'three'
import type { Batch, Point } from './batch'
import { hangKnocker } from './knocker'

// Radius, stand-off from the panel, colour of the exposed metal. Adjacent
// lathe cuts share their normals. There is no cap against the mounting face.
type Cut=[number,number,number]
function turned(b:Batch,x:number,y:number,n:number,cuts:Cut[],phase=0) {
  const orbit=Array.from({length:n},(_,i)=>{
    const a=phase+2*Math.PI*i/n
    return [Math.cos(a),Math.sin(a)]
  })
  const gain=orbit.map(([u,v])=>.91+.18*v-.09*u+.13*u*v)
  let previous=-1, rim:Point[]=[]
  for(const [r,z,tint] of cuts){
    rim=orbit.map(([u,v])=>[x+r*u,y+r*v,z])
    previous=b.ring(rim,previous,tint,gain)
  }
  const [,,face]=cuts[cuts.length-1]
  for(let i=2;i<n;i++)b.tri(rim[0],rim[i-1],rim[i],face,'joinery')
}

// The shallow heads seat directly on a strap or eye, with the burr at
// different angles. Keep the entire peen in a single fan, even on low.
export function rivet(b:Batch,x:number,y:number,z:number,r:number,angle:number,tint:number) {
  const n=b.low?5:7, peak:Point=[x+.09*r,y+.12*r,z+.56*r]
  const at=(i:number):Point=>[x+r*Math.cos(angle+i*2*Math.PI/n),y+r*Math.sin(angle+i*2*Math.PI/n),z]
  const shade=new Color()
  let p=at(0)
  for(let i=1;i<=n;i++){
    const q=at(i)
    b.tri(p,q,peak,shade.set(tint).multiplyScalar(.86+.28*(p[1]-y)/r),'joinery')
    p=q
  }
}

/** Hammered wall anchors. Each arm bells out towards its foot. The iron
 * beds into both the projecting quoins and the recessed mortar alongside. */
export function tiePlate(b:Batch,x:number,y:number,z:number,key:number,near:boolean) {
  const tilt=.055*Math.sin(key*1.36)
  for(const side of [-1,1])for(const end of [-1,1]){
    const a=side*.541+tilt,u=end*Math.sin(a),v=end*Math.cos(a)
    const at=(t:number,w:number,h:number):Point=>[x+t*u+w*v,y+t*v-w*u,z+h]
    const long=.192+.007*Math.cos(key+side-2*end)
    const toe=side*end>0?0x805441:0x735144
    // Forge the two sides down into the stone. Stop the roots under
    // the nut so that no two iron faces overlap at the centre.
    let left=at(.022,-.018,.082),right=at(.022,.018,.082)
    let backL=at(.022,-.018,.011),backR=at(.022,.018,.011)
    const taper=(t:number,w:number,h:number,ink:number)=>{
      const l=at(t,-w,h),r=at(t,w,h-.004),p=at(t,-w,.011),q=at(t,w,.011)
      b.panel(left,right,r,l,ink,[.52,.41,.8,1.19],'joinery')
      b.panel(backL,left,l,p,ink,[.19,.75,.84,.2],'joinery')
      b.panel(right,backR,q,r,ink,[.56,.18,.22,.65],'joinery')
      left=l; right=r; backL=p; backR=q
    }
    if(near)taper(.126,.013,.076,0x48454a)
    taper(long,.032,.067,near?toe:0x564644)
    b.panel(left,right,backR,backL,toe,[1.18,.89,.3,.26],'joinery')
  }
  // A short threaded end protrudes from a six-sided nut.
  turned(b,x,y,6,[[.053,z+.012,0x322c30],[.05,z+.101,0x785344]],key)
  if(near)turned(b,x,y,6,[[.023,z+.1,0x392f2f],[.017,z+.125,0x947966]],key+.29)
}

// Build an open-backed fitting from successive cross sections. Each
// row runs left to right, the next row higher up the leaf.
function escutcheon(b:Batch,x:number,y:number,rows:number[][],back:number,tint:number) {
  const at=(i:number,side:number,rear=false):Point=>{
    const [v,r,z]=rows[i]
    return [x+side*r,y+v,rear?back:z]
  }
  const last=rows.length-1
  for(let i=1;i<=last;i++){
    const j=i-1
    b.panel(at(j,-1),at(j,1),at(i,1),at(i,-1),tint,
      [rows[j][3],rows[j][3]*.67,rows[i][3]*.67,rows[i][3]],'joinery')
    b.quad(at(j,-1,true),at(j,-1),at(i,-1),at(i,-1,true),0x4d3930,'joinery')
    b.quad(at(j,1),at(j,1,true),at(i,1,true),at(i,1),0x4d3930,'joinery')
  }
  b.quad(at(0,-1,true),at(0,1,true),at(0,1),at(0,-1),0x684a30,'joinery')
  b.quad(at(last,-1),at(last,1),at(last,1,true),at(last,-1,true),0x684a30,'joinery')
}

function hinge(b:Batch,y:number,phase:number) {
  const iron=0x504348
  // The strap lands on the stile. A narrow spear at its end carries
  // the second fixing, clear of the rebates of both glazed lights.
  const at=(x:number,w:number,z:number):Point=>[x,y+w,z]
  let l=at(-.013,-.025,.084),r=at(-.013,.025,.084)
  let p=at(-.013,-.025,.06),q=at(-.013,.025,.06)
  const sections=b.low?[[.118,.021,.079,.026],[.141,.008,.077,.026]]:
    [[.085,.016,.08,.061],[.119,.024,.079,.026],[.141,.008,.077,.026]]
  for(const [x,w,h,d] of sections){
    const a=at(x,-w,h),c=at(x,w,h),u=at(x,-w,d),v=at(x,w,d)
    b.panel(l,a,c,r,iron,[.57,.62,1.2,.94],'joinery')
    b.quad(p,u,a,l,0x2a262c,'joinery')
    b.quad(r,c,v,q,0x746053,'joinery')
    l=a; r=c; p=u; q=v
  }
  b.quad(l,p,q,r,0x43373a,'joinery')
  b.cyl(-.009,y,.065,.019,.021,.107,0x42373a,7,0,0,0,'joinery')
  rivet(b,.036,y+.001,.081,.011,phase,0xab8565)
  rivet(b,.119,y-.001,.078,.01,-phase,0x997050)
}

function knocker(b:Batch,brass:number,home:boolean) {
  const n=b.low?12:18,sides=b.low?4:6
  // A pin held through the top of the ring, and a low, battered stop
  // under its weighted end. Both fittings land on the painted rails.
  const pivot:Cut[]=[[.048,.065,0x413732],[.043,.092,0x97723e],
    [.027,.102,0x4d412e],[.026,.144,brass],[.021,.16,0xc0914e]]
  turned(b,.38,.987,b.low?7:9,b.low?[pivot[0],pivot[1],pivot[4]]:pivot)
  rivet(b,.38,.987,.159,.019,.12,0xc79850)
  turned(b,.38,.827,b.low?5:7,[[.032,.025,0x534333],[.021,.117,0x85633f]])
  const first=b.cursor('joinery')
  let previous=-1
  const tint=new Color(),oxide=new Color(0x5c4935),rubbed=new Color(0xf1c77b)
  for(let i=0;i<=n;i++){
    const a=(i/n+.25)*Math.PI*2, u=Math.cos(a),v=Math.sin(a)
    const grip=Math.max(0,-v)**3
    const section:Point[]=[],gain:number[]=[]
    for(let k=0;k<sides;k++){
      const t=k*2*Math.PI/sides, width=.013+.005*grip
      const d=.085+width*Math.cos(t)
      section.push([.38+d*u,.91+d*v,.135+.008*v-width*Math.sin(t)])
      // The inner edge keeps its tarnish. Exposed brass gets burnished
      // as fingers lift the base of the ring.
      gain.push(.78+.26*Math.cos(t)-.25*Math.sin(t))
    }
    tint.set(brass).lerp(oxide,.54*Math.max(0,u*v+.33)).lerp(rubbed,.7*grip)
    previous=b.ring(section,previous,tint,gain)
  }
  if(home)hangKnocker(b,first,.38,.91+.085,.135+.008)
}

/** Everything on this side of the hinge moves in the existing leaf span. */
export function hardware(b:Batch,home:boolean,seed:number) {
  const near=home||seed===3||seed===7
  const brass=home?0xbf904b:seed===3?0xb27e4a:0xab895e
  if(b.low&&seed===13){
    // The net seller's plain door has no raised panels on Low. Seat the
    // grip and the two folds of its letter flap directly in the timber.
    turned(b,.607,.781,5,[[.022,.026,0x56402f],[.043,.132,brass],[.03,.155,0xe1b870]],seed)
    const l=.261,r=.499
    const foot=(x:number):Point=>[x,.735,.026]
    const lip=(x:number):Point=>[x,.753,.069]
    const top=(x:number):Point=>[x,.789,.026]
    b.quad(foot(l),foot(r),lip(r),lip(l),0x392b27,'joinery')
    b.panel(lip(l),lip(r),top(r),top(l),brass,[.63,.54,1.08,1.22],'joinery')
    b.tri(foot(l),lip(l),top(l),0x604730,'joinery')
    b.tri(foot(r),top(r),lip(r),0x755334,'joinery')
    return
  }
  for(const y of [.245,1.325])hinge(b,y,seed+y)
  const cuts:Cut[]=[
    [.052,.026,0x433a34],[.049,.085,brass],[.016,.094,0x5e4f38],
    [.019,.112,0x77532d],[.043,.132,brass],[.036,.15,0xe1b870],[.009,.162,0xbb8c4a]
  ]
  if(b.low)cuts.splice(3,1)
  turned(b,.607,.781,b.low?7:near?10:7,cuts,seed)
  // The letter flap sits proud of both panel mouldings. A narrow,
  // shadowed slot shows beneath the rolled lower edge.
  const letter=[[-.027,.113,.083,.47],[-.02,.119,.091,.76],
    [.02,.119,.091,1],[.027,.113,.083,1.24]]
  escutcheon(b,.38,.762,b.low?letter.slice(1,3):letter,.024,brass)
  b.quad([.285,.745,.092],[.475,.745,.092],[.475,.774,.092],[.285,.774,.092],0x2b2423,'joinery')
  b.panel([.287,.755,.102],[.473,.755,.102],[.473,.778,.094],[.287,.778,.094],
    brass,[.46,.62,1.1,1.26],'joinery')
  if(!near)return
  knocker(b,brass,home)
  const key=[[-.044,.014,.084,.51],[-.031,.02,.09,.81],[.018,.025,.091,.96],[.041,.015,.084,1.35]]
  escutcheon(b,.607,.665,b.low?[key[0],key[2],key[3]]:key,.026,0xaf854e)
  b.quad([.596,.645,.092],[.618,.645,.092],[.611,.668,.092],[.603,.668,.092],0x261c1d,'joinery')
  rivet(b,.607,.673,.092,.009,.53,0x281e20)
}
