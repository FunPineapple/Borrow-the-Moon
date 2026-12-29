import { Color } from 'three'
import type { Batch, Point, Mat } from '../batch'

type Course = [number, number, number, number, number]

/** Granite lamp bases salvaged from the old quay. Four forged dogs attach
 * each casting to a sloping cap slab. A little door gives access to the
 * shutoff. The centre of the bed stays level where the flange bears. */
export function lampFoot(b: Batch, x: number) {
  const left = x < 15
  const { cos, sin, PI } = Math
  const brass = left ? 0x876742 : 0x785e41
  const iron = left ? 0x374145 : 0x414744
  const low = b.low
  b.push(x,0,-68.426,0)

  // A continuous course around a rounded rectangle. Extra points along
  // the straight portions keep a chipped spot local to that stone.
  function section(profile: Course[], tint: number, front = false, kind: Mat = 'lime', bed = false) {
    const turns = front ? (low?1:3) : (low?2:4)
    const spans = front ? 0 : (low ? 2 : 7)
    const step = turns+1+spans
    const count = step*4
    const sections = profile.map(([h,w,d,r], row) => {
      const points: Point[] = []
      for(let corner=0; corner<4; ++corner) {
        const s=corner<2?1:-1, t=corner===0||corner===3?1:-1
        for(let j=0; j<step; ++j) {
          const a=(corner+Math.min(1,j/turns))*PI/2
          let u=(w-r)*s+r*sin(a), v=(d-r)*t+r*cos(a)
          if(j>turns) {
            const shift=(j-turns)/(spans+1)
            if(corner%2===0)v-=t*2*shift*(d-r)
            else u-=s*2*shift*(w-r)
          }
          if(front) {
            points.push([u,2.357-v,h])
            continue
          }
          const k=corner*step+j+(left?0:19)
          const rough=.0019*sin(k*14.39+row*.6)+.0009*sin(k*.73-row*.82)
          // The harbour edge has lost flakes at the corners. Preserve
          // the position of the long faces and the bed under the lamp.
          const outer=corner===(left?0:3)
          const bruise=(outer?.017:.006)*Math.max(0,1-Math.abs(j/turns-.57))*
            Math.max(0,cos(12.7*h-1.88*corner+.56*row))
          if(j<turns+1) {
            u+=(rough-bruise)*sin(a)
            v+=(rough-bruise)*cos(a)
          } else if(corner%2) v+=t*rough
          else u+=s*rough
          points.push([u,h+rough*.49-bruise*.53,v])
        }
      }
      return points
    })
    const c = new Color(tint)
    // Salt and oxide settle under the flange and turn the stone darker.
    // Concentric rings give each dog its own pool, fitted to its position.
    const radius=low?[.17,.254,.32]:[.145,.18,.201,.259,.278,.309,.348]
    const end=sections.length-1,top=sections[end],back=sections[0]
    const inner=bed ? top.map(([u,,v],i)=>{
      const d=Math.hypot(u,v)
      const grip=Math.abs(Math.abs(u)-Math.abs(v))*.707/d
      return radius.map((r,k)=>{
        const oxide=Math.exp(-Math.max(0,r-.262)*41-grip*grip*r*r*614)
        const burnish=.99+.048*cos(1.33*k+i*7.6)-.82*Math.exp(-Math.max(0,r-.158)*26)
        const s=Math.max(.15,burnish-.73*oxide)
        const vertex:Point=[r*u/d,2.661-(r-.178)*.006,r*v/d]
        return {vertex,s}
      })
    }):[]
    for(let j=0; j<count; ++j) {
      const next=(j+1)%count
      const recess = (i:number) => {
        if(front)return .97+.045*cos(17*i)
        const salt=.038*sin(i*12.12)+.053*cos(i*4.17)
        const drip=(.5+.5*sin(19.2*i+(left?0:2)))**5
        return .983+salt-.202*drip
      }
      const l=recess(j), r=recess(next)
      for(let k=1;k<sections.length;k++){
        const lo=sections[k-1],hi=sections[k]
        const a=profile[k-1][4],z=profile[k][4]
        b.panel(lo[j],lo[next],hi[next],hi[j],c,[l*a,r*a,r*z,l*z],kind)
      }
      const centre:Point=front ? [0,2.357,profile[end][0]] : [0,profile[end][0],0]
      const underside:Point=front ? [0,2.357,profile[0][0]] : [0,profile[0][0],0]
      if(bed) {
        let p=top[j],q=top[next],a=l,z=r
        for(let k=radius.length-1;k>=0;--k) {
          const m=inner[j][k],n=inner[next][k]
          b.panel(p,q,n.vertex,m.vertex,c,[a,z,n.s,m.s],kind)
          p=m.vertex;q=n.vertex;a=m.s;z=n.s
        }
        b.tri(p,q,centre,0x463932,kind)
      } else b.tri(top[j],top[next],centre,c.clone().multiplyScalar(profile[end][4]),kind)
      b.tri(back[next],back[j],underside,c.clone().multiplyScalar(profile[0][4]),kind)
    }
  }

  section([
    [2.083,.398,.373,.049,.29],
    [2.121,.414,.393,.047,.58],
    [2.167,.413,.39,.045,.84],
    [2.193,.391,.368,.041,1.12],
    [2.198,.374,.35,.037,.64],
  ],0x6c6966)
  section([
    [2.189,.358,.328,.036,.35],
    [2.207,.378,.35,.042,.74],
    [2.236,.37,.344,.038,.96],
    [2.248,.351,.324,.034,1.2],
    [2.463,.346,.319,.036,1.07],
    [2.489,.373,.343,.035,.63],
    [2.522,.372,.345,.034,.69],
    [2.537,.354,.331,.033,.4],
  ],left?0x918c83:0x89857f)
  section([
    [2.53,.358,.337,.042,.38],
    [2.539,.389,.361,.039,.71],
    [2.562,.418,.39,.037,.75],
    [2.578,.423,.4,.036,.94],
    [2.624,.424,.401,.049,.95],
    [2.65,.406,.387,.04,1.31],
    [2.661,.381,.364,.036,1.04],
  ],left?0xa8a19b:0xa5a098,false,'lime',true)
  b.cyl(0,2.66,0,.177,.201,.006,0x3e3a35,low?12:28,0,0,0,'joinery')

  // Each dog rises over the post flange before turning down. The outer
  // end bears on the granite and is trapped under a washer and bronze nut.
  for(let corner=0;corner<4;corner++) {
    b.push(0,2.663,0,PI*(corner+.5)/2)
    const lengths: Course[] = [
      [.151,.036,.055,.029,.72],[.161,.041,.059,.032,1.39],
      [.182,.045,.059,.026,1],[.201,.043,.038,.009,.84],
      [.214,.04,.023,-.007,1.32],[.26,.039,.023,-.007,1],
      [.275,.031,.021,-.005,.65],[.278,.025,.016,-.003,.41]
    ]
    let prev:Point[]=[]
    for (const [z,w,high,lowEnd,glaze] of lengths) {
      const ring:Point[]=[[-w,lowEnd,z],[w,lowEnd,z],[w,high-.005,z],
        [w-.006,high,z],[.006-w,high,z],[-w,high-.005,z]]
      if(prev.length)for(let j=0;j<6;j++){
        const m=(j+1)%6
        b.panel(prev[m],ring[m],ring[j],prev[j],iron,[.93,glaze,.91*glaze,.91],'joinery')
      }
      if(z===.278 || !prev.length)for(let j=1;j<5;j++){
        if(prev.length)b.tri(ring[0],ring[j],ring[j+1],iron,'joinery')
        else b.tri(ring[0],ring[j+1],ring[j],iron,'joinery')
      }
      prev=ring
    }
    b.cyl(0,.025,.24,.029,.029,.007,0x221c1b,low?6:12,0,0,0,'joinery')
    b.cyl(0,.036,.24,.021,.021,.018,brass,6,0,.17*corner,0,'joinery')
    if(!low) {
      b.cyl(0,.046,.24,.016,.021,.004,0xa98950,6,0,.17*corner,0,'joinery')
      b.cyl(0,.049,.24,.01,.012,.008,0x514738,8,0,0,0,'joinery')
    }
    b.pop()
  }

  // Cast access hatch, a dark gasket, rolled edge and recessed centre.
  section([
    [.312,.116,.102,.024,.36],[.333,.116,.102,.024,.81],
    [.342,.105,.091,.017,1.26],[.342,.094,.081,.014,1.14],
    [.335,.088,.075,.013,.67],
  ],iron,true,'joinery')
  for(const sign of [-1,1]) {
    b.cyl(-.106,2.357+.059*sign,.342,.01,.01,.041,brass,low?6:9,0,0,0,'joinery')
    b.box(-.079,2.357+.059*sign,.339,.051,.014,.012,brass,0,0,0,'joinery')
    if(!low) {
      b.cyl(-.063,2.357+.059*sign,.346,.004,.005,.005,iron,7,PI/2,0,0,'joinery')
      b.cyl(-.106,2.357+.059*sign,.342,.011,.011,.007,iron,9,0,0,0,'joinery')
    }
    b.cyl(.096,2.357+.077*sign,.345,.006,.009,.008,brass,7,PI/2,0,0,'joinery')
  }
  b.cyl(.046,2.357,.338,.026,.031,.011,brass,low?8:14,PI/2,0,0,'joinery')
  b.cyl(.046,2.357,.345,.014,.016,.007,0x1a2021,low?6:10,PI/2,0,0,'joinery')
  b.box(.046,2.357,.35,.007,.022,.005,0xa48052,0,0,left?.53:-.19,'joinery')
  b.pop()
}
