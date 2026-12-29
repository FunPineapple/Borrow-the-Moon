import { type DataTexture, type Group, type Vector3, CatmullRomCurve3 } from 'three'
import type { Quality } from '../../api'
import { Batch, cork, gearMaterial, hazel, hemp, iron, sequence, turn, v } from './gear-build'
import { addWrack, survey } from './gear-wrack'

const arch=(n:number,point:(t:number)=>Vector3)=>Array.from({length:n+1},(_,i)=>point(i/n))
const elm=0x765031, willow=0x9a6b40, sisal=0xccab74, rope=0xb79262
const tar=0x343634, brine=0x45635b

/** An arched ash creel. The net is laced onto the actual hoops. Chafed
 * sections are spliced in a lighter twine, with a darker mended panel. */
function creel(b:Batch,low:boolean,top:(x:number,z:number)=>number) {
  const random=sequence(68021)
  const podium=(x:number,z:number)=>{
    const h=top(x,z)
    return Math.abs(h-1.921)<.024?h:1.921
  }
  const x=1.338, z=.249, y=podium(x,z)
  const ground=(u:number,d:number)=>podium(x+u,z+d)-y
  const local=(u:number,h:number,d:number)=>v(x+u,y+h,z+d)
  const clamp=(n:number)=>Math.max(0,Math.min(1,n))
  function bent(u:number,t:number,skin=0) {
    const a=Math.PI*clamp((t-.223)/.554)
    const w=.353+.024*Math.cos(5.1*u)+.004*Math.sin(u*31+t*6)+skin
    const straight=.03+.313*clamp(Math.min(t,1-t)/.223)
    return local(u,straight+(.305+skin-u*.034)*Math.sin(a),w*Math.cos(a)+u*.035)
  }
  for(const side of [-1,1]) {
    for(const dy of [.021,.058]) {
      const runner=arch(6,t=>{
        const u=-.331+.668*t,d=(.353+t*.01)*side
        return local(u,dy+ground(u,d),d)
      })
      b.cord(runner,.022,elm,low?6:8,hazel)
    }
    b.cord([local(side*.325,.03,.375),local(side*.325,.03,-.375)],.025,willow,7,hazel)
  }
  for(const u of [-.335,-.281,.016,.267,.328]) {
    b.cord(arch(low?13:23,t=>bent(u,t)),u===.016?.021:.016,random()<.48?willow:elm,low?6:8,hazel)
  }
  const rails=[.04,.19,.29,.407,.5,.612,.677,.83,.951].map(t=>arch(4,u=>bent(u*.674-.334,t,-.012)))
  for(const rail of rails)b.cord(rail,.011,elm,5,hazel)
  // Tensioned mesh on the outside. Node positions include a little slack
  // between ribs. Crossing strands share a knot and alternate over and under.
  const length=low?8:10, span=low?16:22
  const knots=Array.from({length:length+1},(_,i)=>Array.from({length:span+1},(_,j)=>{
    const s=i/length, t=j/span, edge=!(i && j && i<length && j<span)
    const u=s*.661-.333+(!edge?(random()-.45)*.022:0)
    const p=bent(u,t+(!edge?(random()-.5)*.013:0),.012+random()*.004)
    p.y-=.011*Math.sin(Math.PI*s*2)**2
    return p
  }))
  for(let i=0;i<=length;i++) for(let j=i%2;j<=span;j+=2) {
    const p=knots[i][j]
    const front=j<span*.64
    const repair=i<=3 && j<span*.39 && j>span*.18
    if(front && random()<(low?.19:.47)) b.bead(p,v(.01,.008,.009),repair?sisal:willow,hemp,4,2)
    if(i<length) for(const dir of [-1,1]) {
      const q=knots[i+1][j+dir]
      if(!q)continue
      const shade=repair?sisal:i===length-2?brine:random()>.45?rope:0x917348
      b.cord([p,q],front?.0049:.0038,shade,3,hemp,front?1.15:.78)
    }
  }
  // An inward-falling funnel. The opening is hand-seized around a smaller
  // off-center willow ring, leaving a clear view into the netted interior.
  const mouth=(t:number)=>local(-.138+.012*Math.sin(2*turn*t),.278+.113*Math.sin(turn*t),.02+.119*Math.cos(turn*t))
  const n=low?16:22
  b.cord(arch(n,mouth),.012,sisal,5)
  for(let i=0;i<n;i++) {
    const point=(t:number)=>t<.727?bent(-.337,t/.727):local(-.337,.038,(t-.727)/.273*.728-.364)
    const p=point(i/n)
    const a=mouth(i/n-.092), c=mouth((i+1)/n-.092)
    const mid=p.clone().lerp(a,.5)
    mid.y-=.014+random()*.014
    b.cord([p,mid,a],.0052,rope,low?3:4)
    b.cord([p,c],.0046,i%7===2?sisal:brine,3)
    const next=point((i+1)/n),foot=next.clone().lerp(c,.5)
    b.cord([mid,foot],.0049,i%5===1?brine:tar,3)
    // The outside seam has been re-laced by hand. Paired turns cross
    // in a knotted V, small relief knots hold the mesh against its frame.
    const hitch=mid.clone().lerp(next,.51)
    hitch.x-=.012
    b.cord([p,hitch,foot],.005,random()>.4?0xb4966c:0x837259,3)
    b.bead(hitch,v(.009,.009,.012),sisal,hemp,4,2)
    if(!low) {
      const loop=mid.clone().lerp(c,.57)
      loop.y-=.012
      b.cord([a,loop,foot],.0039,rope,3)
      if(i%3!==0) b.bead(mid,v(.008,.012,.012),0x8b8865,hemp,4,2)
    }
  }
  // The back panel and a bundled scrap of tarred net make the cavity deep.
  for(let i=0;i<=8;i++) {
    const t=(i+.2)/9
    b.cord([bent(.335,t*.5),local(.33,.029,.316-.67*t),bent(.335,.5+t*.5)],.0054,brine,3)
  }
  for(let i=0;i<5;i++) {
    const radius=.164+.011*i
    b.bead(local(.04+i*.033,.129+.013*random(),.026*Math.sin(1.9*i)),v(.119,.132,radius),i%2?0x162c2c:0x243737,hazel,7,4)
  }
  for(let i=0;i<8;i++) {
    const start=local(.177,.152,.104)
    const p=local(.1+.027*i,.31+.049*Math.sin(i*3),-.065)
    b.cord([start,p,local(.063+.033*i,.53+.038*Math.cos(i),-.152)],.022,i%2?brine:0x213e38,5,hazel,.64)
  }
  // Lashings on the bent ash, including a few loose fibres at the repair.
  for(const u of [-.321,.018,.296]) for(const t of [.185,.402,.617]) {
    const rail=bent(u,t,.002)
    for(let i=0;i<(low?1:3);i++) {
      const path=arch(low?6:8,f=>{
        const p=rail.clone()
        p.x+=.032*Math.cos(f*turn)
        p.y+=.008*(i-1)+.023*Math.sin(f*turn)
        p.z+=.025*Math.sin(f*turn)+.006*(i-1)
        return p
      })
      b.cord(path,.0048,random()<.4?tar:sisal,3)
    }
  }
  // A twisted three-ply hauling bridle, hitched to the end hoops. Uneven
  // lengths and a slack return prevent the bight reading as a machined coil.
  const a=bent(-.335,.248,.024), c=bent(.328,.248,.024)
  const bridle=(t:number)=>{
    const s=Math.sin(Math.PI*t)
    const p=a.clone().lerp(c,t)
    p.y+=.297*s**.78
    p.z+=.047*s**.62-.15*s*s
    return p
  }
  const section=low?6:9
  const line=new CatmullRomCurve3(arch(28,bridle)).getSpacedPoints(low?33:52)
  b.cord(line,.017,rope,section,hemp,1,0)
  // Three turns bind each end round the bent ash and its outside line.
  for(const anchor of [a,c]){
    const collar=arch(low?18:32,t=>{
      const angle=turn*2.9*t
      return anchor.clone().add(v(.023*Math.cos(angle),.036*t-.019,.032*Math.sin(angle)-.012))
    })
    b.cord(collar,.0065,sisal,low?4:5)
  }
  // A continuous spiral lies over the crown, crossing the bridle at a
  // seizing. The free length can then hang clear of both hoops and net.
  const warp=arch(low?44:82,t=>{
    const a=turn*(t-1)*3.13
    const u=.021+(.096+.134*t)*Math.cos(a)
    const d=-.024+(.083+.112*t)*Math.sin(a)
    const h=.343+(.305-.034*u)*Math.sqrt(1-(d/.354)**2)
    return local(u,h+.032+.006*Math.sin(a*3),d)
  })
  const apex=bridle(.5)
  // Each marker rests on its own part of the landing. The anchors are
  // points in the eyes, so changing the tread does not disconnect a line.
  const marker=(u:number,d:number,r:number,color:number,wide:boolean)=>{
    const p=local(u,ground(u+.009,d)+.963*r-.001,d)
    const cap=p.clone().add(v(-.011,r*.928,0))
    const w=wide?.034:.022,h=wide?.052:.044
    b.bead(cap,v(w+.008,.017,.024),0x453221,hazel,low?8:11,4)
    b.cord(arch(low?10:14,t=>cap.clone().add(v(w*Math.cos(t*Math.PI),.007+h*Math.sin(t*Math.PI),0))),
      .0055,0x615448,low?5:6,iron)
    return {centre:p,r,color,eye:cap.clone().add(v(0,wide?.037:.036,0))}
  }
  const lead=marker(-.112,.545,.113,0xb26332,true)
  const tail=marker(.123,.506,.083,0x7b5030,false)
  const eye=lead.eye
  const junction=apex.clone().add(v(0,.021,0))
  // The running end comes through the left of the eye, passes around
  // the standing part and ducks back under the crossing. Resample by
  // distance so the pitch continues through the tightest turn.
  const hitch=[
    v(-.006,.086,-.046),v(-.009,.036,-.031),v(-.008,.008,-.021),
    v(-.008,0,0),v(-.009,.008,.022),v(-.007,.028,.023),
    v(.004,.043,.003),v(.019,.052,-.022),v(.011,.061,-.055),
    v(-.017,.067,-.066),v(-.039,.073,-.046),v(-.034,.077,-.016),
    v(-.012,.075,-.002),v(.001,.06,.017),v(-.015,.049,.032),v(-.039,.032,.031),
  ].map(p=>p.add(eye))
  const guide=new CatmullRomCurve3([
    warp[warp.length-1],local(.22,.682,.109),local(.13,.716,.219),junction,
    apex.clone().add(v(-.022,-.011,.036)),local(-.063,.522,.395),local(-.111,.379,.48),...hitch,
  ])
  const drop=guide.getSpacedPoints(low?60:92)
  b.cord([...warp.slice(0,-1),...drop],.0135,0xb49767,section,hemp,1,warp.length-1)
  b.cord(arch(low?15:30,t=>{
    const angle=t*turn*2.3
    return apex.clone().add(v(.029*t-.022,.032*Math.sin(angle)+.009,.025*Math.cos(angle)))
  }),.0067,tar,low?4:5)
  // The cut end has separated into three damp bundles and a few fine,
  // uneven yarns. The fibres narrow to a point as they fall.
  const knot=hitch[hitch.length-1]
  for(let i=0;i<(low?4:9);i++) {
    const angle=turn*i/3
    const root=knot.clone().add(v(.004*Math.cos(angle),-.005*Math.cos(angle),.006*Math.sin(angle)))
    const p=root.clone().add(v((random()-.5)*.013-.012,-.014,random()*.01))
    const tip=p.clone().add(v((random()-.5)*.019,-.007-.019*random(),.011*Math.sin(i)))
    b.cord([root,p,tip],i<3?.0024:.0012,i%3?rope:sisal,3)
  }
  // A lighter tether shares the first iron eye. Each shoulder follows
  // the lean and radii of its cork until gravity takes the line straight
  // down to the wet stone. The return goes through and over the other eye.
  const shoulder=({centre,r}:typeof lead,a:number,bearing:number)=>{
    const s=Math.sin(a),c=Math.cos(a)
    return centre.clone().add(v((r+.010)*s*Math.cos(bearing)-.009*c,
      (r*.963+.010)*c,(r*.949+.010)*s*Math.sin(bearing)))
  }
  const seat=(x:number,z:number,h:number)=>v(x,podium(x,z)+h,z)
  const tether=new CatmullRomCurve3([
    ...[v(-.029,.029,-.026),v(-.017,.032,-.051),v(.006,.032,-.05),v(.016,.023,-.032),
      v(.014,.006,-.022),v(.014,0,0),v(.016,-.003,.018),v(.034,-.021,.036)].map(p=>p.add(eye)),
    shoulder(lead,.66,.76),shoulder(lead,1.03,.66),shoulder(lead,1.39,.59),shoulder(lead,1.63,.56),
    seat(1.331,.858,.056),seat(1.332,.859,.032),seat(1.335,.859,.020),
    seat(1.344,.858,.011),seat(1.356,.856,.008),seat(1.365,.853,.008),
    seat(1.378,.847,.012),seat(1.387,.838,.025),seat(1.394,.831,.046),
    shoulder(tail,1.18,2.39),shoulder(tail,.89,2.39),shoulder(tail,.57,2.36),
    ...[v(-.015,-.014,.029),v(0,-.003,.017),v(0,0,0),v(0,.006,-.014),
      v(.001,.018,-.020),v(.002,.030,-.009),v(.003,.030,.007),v(.004,.022,.021),
      v(.006,.005,.032),v(.002,-.022,.04),v(-.023,-.026,.053),v(-.036,-.013,.037),
      v(-.03,-.001,.024),v(-.015,-.003,.017)].map(p=>p.add(tail.eye)),
  ])
  const steps=low?53:81, cable=tether.getSpacedPoints(steps)
  // Halve the spacing at the short turn on the flag. Elsewhere the
  // helical skin already has enough rings for a smooth bend.
  for(let i=steps;i>0;i--)if(Math.min(cable[i].y,cable[i-1].y)<1.958){
    cable.splice(i,0,tether.getPointAt((i-.5)/steps))
  }
  b.cord(cable,.0085,0xa98c61,section,hemp,1,0)
  // Bake the soft contact onto the disc vertices once, following the
  // actual tether. The outermost yarns occlude a narrow patch of sky.
  for(const {centre,r,color} of [lead,tail]){
    const near=cable.filter(p=>p.distanceToSquared(centre)<(r+.034)**2)
    const shade=(p:Vector3)=>{
      const span=low?.0027:.0018
      let d=span
      for(const q of near)d=Math.min(d,p.distanceToSquared(q))
      return .42+.58*d/span
    }
    b.bead(centre,v(r,r*.963,r*.949),color,cork,low?13:20,low?8:13,-.009,undefined,shade)
  }
  // Wet strands part around the outside of the trailing cork. The tuft
  // trapped under the lead marker lies flat on the stone beside it.
  const skirt=(p:Vector3)=>{
    const right=p.x>1.34, side=right?1:-1
    const {centre,r}=right?tail:lead
    const dy=p.y-centre.y,dz=p.z-centre.z
    const chord=(r+(right?.021:.009))**2-dy*dy-dz*dz
    if(chord>0)p.x+=side*Math.max(0,(centre.x-p.x)*side+Math.sqrt(chord))
  }
  return {rail:rails[3],skirt}
}

export function addGear(entrance:Group,quality:Quality,grit:DataTexture):void {
  const low=quality==='low', m=gearMaterial(grit)
  const net=new Batch(low)
  const top=survey(entrance,true)
  const {rail,skirt}=creel(net,low,top)
  const {strand,shell}=addWrack(entrance,low,top,rail,skirt)
  net.finish(entrance,m,'Bent ash creel, plaited hemp and cork')
  strand.finish(entrance,m,'Draped bladderwrack',!low)
  shell.finish(entrance,m,'Intertidal barnacle colonies',false)
}
