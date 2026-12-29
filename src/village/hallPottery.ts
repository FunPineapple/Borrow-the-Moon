import type { Batch, Point } from './batch'

// A station on the wheel, measured up from the oak. The final stations
// run back down the inside of the lip so the vessels have open mouths.
type Ring=[height:number,radius:number,gain:number]

export function hallPottery(b:Batch,jug:Point,cup:Point) {
  const clay=0xae6039,celadon=0x82a39b
  function throwPot([x,y,z]:Point,n:number,rows:Ring[],pitcher:boolean) {
    const p=(i:number,[h,r]:Ring):Point=>{
      const a=i%n*2*Math.PI/n
      // Pull one point of the lip into a pouring edge opposite the handle.
      const pinch=pitcher&&h>.235?Math.max(0,Math.cos(a+1.18))**10:0
      return [x+r*Math.sin(a)-.023*pinch,y+h+.008*pinch,z+r*Math.cos(a)+.009*pinch]
    }
    const last=rows.length-1
    for(let j=1;j<=last;j++){
      const lo=rows[j-1],hi=rows[j]
      const tint=j===last?0x543b32:j===last-1?0xe1c194:pitcher?
        (lo[0]<.115?clay:0x99492d):(lo[0]<.067?celadon:0x517e7d)
      for(let i=0;i<n;i++){
        b.panel(p(i,lo),p(i+1,lo),p(i+1,hi),p(i,hi),tint,
          [lo[2],lo[2],hi[2],hi[2]],'home')
        if(j===last)b.tri(p(i,hi),p(i+1,hi),[x,y+hi[0]-.012,z],0x291e20,'home')
      }
    }
  }
  const body:Ring[]=[
    [0,.053,.28],[.018,.059,.64],[.115,.089,.86],[.166,.077,.92],
    [.211,.038,.78],[.235,.035,.65],[.254,.045,.95],[.254,.033,.75],[.215,.029,.24],
  ]
  const beaker:Ring[]=[
    [0,.033,.28],[.012,.037,.62],[.067,.049,.84],[.118,.054,.92],
    [.118,.044,.85],[.068,.039,.21],
  ]
  if(b.low){
    body.splice(1,1)
    beaker.splice(1,1)
  }
  throwPot(jug,b.low?7:12,body,true)
  throwPot(cup,b.low?6:10,beaker,false)

  // Roll a strap of clay from the belly to the neck. The first and
  // last sections go inside the vessel. Keep the loop clear of the cup.
  const strap=[
    [.069,.121],[.113,.146],[.132,.194],[.113,.224],[.071,.23],[.027,.218],
  ]
  if(b.low)strap.splice(4,1)
  const sides=b.low?3:4
  const ring=strap.map(([u,v],i)=>{
    const a=strap[Math.max(0,i-1)],d=strap[Math.min(i+1,strap.length-1)]
    const pitch=Math.atan2(d[1]-a[1],d[0]-a[0])
    const row:Point[]=[]
    for(let j=0;j<sides;j++){
      const angle=(j+.5)*2*Math.PI/sides
      const r=.013*Math.cos(angle),t=.017*Math.sin(angle)
      const reach=u+Math.sin(pitch)*r
      row.push([jug[0]+.924*reach+.382*t,jug[1]+v-Math.cos(pitch)*r,jug[2]-.382*reach+.924*t])
    }
    return row
  })
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1],d=ring[i],lo=i===1?.41:.74,hi=i===ring.length-1?.44:.76
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides
      b.panel(a[j],d[j],d[k],a[k],clay,[lo,hi,hi,lo],'home')
    }
  }
}
