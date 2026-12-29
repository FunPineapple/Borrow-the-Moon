import type {Batch,Point} from '../batch'
import {lay} from './rope'

/** Rolled iron handrail. Keep the centres of the sleeves on the pitch
 * of the treads, with the leaded feet buried in the individual flags. */
export function stairRail(b:Batch,x:number) {
  const {sin,cos,PI,hypot}=Math, tau=PI*2
  const black=0x393938, iron=0x514f46, rust=0x704129, brass=0xa57d4c
  const low=b.low, n=low?6:10
  const run=.344, rise=.1625, step=hypot(run,rise)
  const steep=rise/step, flat=run/step
  const z0=-69.21, y0=4.026-1.91*rise/run
  const side=x<15?-1:1

  // Sweep a ring in the plane perpendicular to the local tangent.
  // The paint lightens on the crown and leaves black scale underneath.
  type Rib={y:number,z:number,dy:number,dz:number,r:number}
  function tube(path:Rib[],width:number,paint:number){
    function point(p:Rib,j:number):Point{
      const a=j*tau/width, q=p.r*cos(a)
      return [x+p.r*sin(a),p.y-p.dz*q,p.z+p.dy*q]
    }
    // The long lengths roll continuously through the bends. The paint
    // between uprights is worn through at thumb height on the inner side.
    if(path.length>6){
      let last=-1
      for(const p of path){
        const section:Point[]=[], gain:number[]=[]
        for(let j=0;j<width;j++){
          const a=j*tau/width,hand=Math.max(0,cos(a+side*.58))
          section.push(point(p,j))
          gain.push(.64+.68*hand*hand+.075*sin(25*p.z+5*a))
        }
        last=b.ring(section,last,paint,gain)
      }
      return
    }
    for(let k=1;k<path.length;k++) {
      const a=path[k-1],d=path[k]
      const wear=(i:number)=>.94+.29*cos(tau*i/width)
      for(let j=0;j<width;j++){
        const u=wear(j), v=wear(j+1)
        b.panel(point(a,j),point(a,j+1),point(d,j+1),point(d,j),
          paint,[u,v,v,u],'joinery')
      }
      b.smoothMetalRing(width)
    }
  }
  // Both ends turn back into the newels. The upper bend is set ahead
  // of its upright so the two tips finish inside their respective stems.
  function grip(end:number){
    const path:Rib[]=[]
    const radius=.082
    const start=end===1?11*step:0
    const extra=end===1?.033:.093
    const count=low?6:11
    for(let j=0;j<=count;j++){
      const a=j*PI/count
      const s=start+end*(extra+sin(a)*radius), h=radius*(cos(a)-1)
      path.push({y:y0+steep*s+flat*h,z:z0-flat*s+steep*h,
        dy:steep*cos(a)-end*flat*sin(a),dz:-flat*cos(a)-end*steep*sin(a),r:.04-.009*j/count})
    }
    path.push({y:y0+steep*start-2*radius/flat,z:z0-flat*start,dy:-steep,dz:flat,r:.024})
    if(end<0)path.reverse()
    return path
  }

  b.markMetal(()=>{
    const near=grip(-1), far=grip(1)
    const onPitch=(s:number,r:number,h=0):Rib=>({
      y:y0+steep*s+h,z:z0-flat*s,dy:steep,dz:-flat,r,
    })
    const stations=[0,3,6,9,11]
    const spine=stations.map(i=>onPitch(i*step,.04))
    tube([...near,...spine,...far],low?7:12,0x72594a)
    tube(stations.map(i=>onPitch(i*step,.022,-.355)),low?5:8,black)
    for(const i of stations) {
      const z=z0-run*i, base=2.1+(i+1)*rise, h=y0+i*rise-base
      // A ragged skirt of lead beds the flange in its socket. Start
      // below the lowest flag and turn it into the side of the casting.
      const lead=(j:number,inner:boolean):Point=>{
        const a=tau*j/n,spill=.5+.36*sin(3*a+i)+.14*cos(4*a-x)
        const r=inner?.101:.129+.018*spill
        return [x+r*sin(a),base+(inner?.006+.006*spill:-.027),z+r*cos(a)]
      }
      for(let j=0;j<n;j++){
        b.panel(lead(j,false),lead(j+1,false),lead(j+1,true),lead(j,true),
          0x585046,[.92,.78,.22,.26],'joinery')
      }
      b.smoothMetalRing(n)
      // Each collar is a continuous turning. Keep the two rust bands
      // darker on the flared side that catches the spray.
      const rings:[number,number,number][]=[
        [-.032,.104,black],[.014,.104,black],[.026,.097,rust],
        [.029,.062,iron],[.077,.051,black],[.101,.052,iron],
        [.116,.039,iron],[h-.41,.032,black],[h-.401,.046,rust],
        [h-.314,.046,iron],[h-.301,.032,brass],
        [h-.2,.032,black],[h-.183,.045,rust],[h-.14,.045,iron],
        [h-.125,.033,brass],[h-.068,.034,black],[h-.052,.046,brass],
        [h-.032,.047,iron],[h-.019,.038,iron],
      ]
      if(low)for(const j of [17,15,13,12,10,8,5])rings.splice(j,1)
      const turn=(j:number,[v,r]:number[]):Point=>[x+r*sin(tau*j/n),base+v,z+r*cos(tau*j/n)]
      for(let k=1;k<rings.length;k++){
        const a=rings[k-1],d=rings[k]
        for(let j=0;j<n;j++){
          const scale=(j+i)%7===3?.76:1
          const bloom=(sin(j*2.2+k*7.4+x+i)*.5+.5)
          const tint=k<7&&bloom>.79?(k===2?iron:0x573929):d[2]
          const u=k===3?1.19:k===4?.38:.77,v=k===3?.41:.99
          b.panel(turn(j,a),turn(j+1,a),turn(j+1,d),turn(j,d),tint,
            [u*scale,u*(.73+.46*bloom),v*scale,v*(1.13-.26*bloom)],'joinery')
        }
        b.smoothMetalRing(n)
      }
      // Seat the two hex heads on washers. The nuts are small enough
      // to leave the flats of the turning clear even on the coarse tier.
      for(const sign of [-1,1]) {
        const px=x+sign*(low?.069:.075),pz=z+sign*.016
        if(!low)b.cyl(px,base+.028,pz,.016,.018,.008,0x2d2621,8,0,.44*i,0,'joinery')
        b.cyl(px,base+.036,pz,.011,.014,.017,sign===side?rust:0x806144,6,0,.231*i,0,'joinery')
        if(!low)b.cyl(px,base+.045,pz,.006,.007,.006,0x4f4335,5,0,0,0,'joinery')
      }
      // Cast sockets flare over the crown, with a narrow polished lip.
      const s=i*step
      const terminal=i===0||i===11
      // The flats of a hexagonal socket must still clear the 40 mm grip.
      const bore=low?.0475:.044, lip=terminal?.05:low?.0475:.046
      tube([onPitch(s-.059,.038),onPitch(s-.051,lip),
        ...(terminal ? [onPitch(s-.042,bore),onPitch(s+.042,bore)] : []),
        onPitch(s+.051,lip),onPitch(s+.059,.038)],n,terminal?0x9e693c:iron)
      if(terminal && (i===0||!low)) {
        // The dark pin through each warm ferrule is peened on both sides.
        for(const sign of [-1,1]){
          b.cyl(x+sign*.041,base+h,z,.009,.013,.015,
            i===0?0x594234:0x766350,low?4:6,0,0,-sign*PI/2,'joinery')
        }
      }
    }
  })

  if(side<0){
    // Turn a single length of flax around the worn iron. Compress the
    // inner edge and tuck both ends against the underside of the grip.
    const turns=low?9:11,total=turns*(low?8:12)
    const line:Point[]=[]
    for(let j=0;j<=total;j++){
      const a=tau*turns*j/total-PI/2
      const tail=Math.max(0,1-Math.min(j,total-j)/3)
      const s=.396+.238*j/total+.0016*sin(3.7*a/turns)
      const r=.045+.0009*cos(1.13*a)-.007*tail
      line.push([x+r*cos(a),y0+s*steep+flat*r*sin(a),z0-s*flat+steep*r*sin(a)])
    }
    lay(b,line,low?.014:.0116,0xac926c,low?4:5,.64,.37)
  }
}
