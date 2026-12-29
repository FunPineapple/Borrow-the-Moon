import type {Works} from './blocks'
import {rock,wrack,shell} from './blocks'

/** Layered slate, fallen mortar and acorn barnacles on the exposed end
 * of a wing. The opposite face is visible from the wheel's upper orbit. */
export function dressWing(b:Works,east:boolean) {
  const {random:r}=b
  b.fine=false
  if(!east) {
    // Two intact headers would otherwise bridge a missing part of the wall.
    b.block(-1.47,1.418,-.034,.731,1.763,.413,0x554940,.019,-.012,rock,true)
    b.piece([[-2.134,1.914],[-1.772,1.909],[-1.798,2.17],[-2.094,2.031]],.042,.427,0x655c5a,.037)
    b.piece([[-2.881,.70],[-2.298,.685],[-2.352,1.048],[-2.637,.931]],-.124,.373,0x726052,.06)
    b.piece([[-3.189,.22],[-2.968,.25],[-2.876,.667],[-3.086,.482]],-.113,.473,0x6f6157,.033)
    b.piece([[-2.419,.462],[-1.979,.195],[-1.926,.538],[-2.394,.786]],.314,.238,0x635961,.055)
    b.piece([[-2.07,.186],[-1.762,.189],[-1.876,.427],[-2.027,.406]],.338,.226,0x695956,.039)
    b.outcrop(-1.977,.19,.361,.565,.482,0x6e5e54,8)
    return
  }
  // Lime mortar exposed by the lost outer leaf, and part of a raking
  // coping. Each bed sits just inside a lip of the facing stones.
  b.block(1.236,.748,-.023,.277,1.563,.407,0x50423f,.01,.011,rock,true)
  b.piece([[.368,2.405],[.993,2.38],[.815,2.527],[.399,2.682]],-.077,.466,0x6b625e,.061)
  b.piece([[1.204,1.568],[1.596,1.507],[1.531,1.745],[1.35,1.806]],-.18,.293,0x6f6055,.056)
  b.piece([[1.425,1.058],[1.794,.954],[1.605,1.382],[1.463,1.425]],-.113,.386,0x655a57,.042)
  b.piece([[1.544,1.015],[1.753,1.018],[1.684,1.213],[1.562,1.311]],.145,.31,0x685853,.048)
  b.piece([[1.623,.597],[2.033,.402],[1.899,.773],[1.68,.842]],.053,.412,0x625453,.054)
  b.piece([[1.832,.297],[2.182,.168],[2.15,.318],[1.974,.516]],-.119,.277,0x716457,.041)
  b.piece([[1.294,.062],[1.849,.013],[1.727,.396],[1.396,.43]],.313,.317,0x675552,.063)
  b.piece([[1.067,.433],[1.544,.318],[1.494,.547],[1.24,.636]],.283,.3,0x625450,.04)
  b.piece([[1.09,.63],[1.306,.572],[1.274,.83],[1.136,.922]],.233,.252,0x655857,.035)
  // Clusters creep round the end grain. The undersides sink into the
  // salt scales, leaving a darker collar just inside the calcareous rim.
  function tuft(x:number,y:number,z:number) {
    for(let i=0;i<(b.low?8:19);i++){
      const h=y+.15*(r()-.5),d=z+.231*(r()-.5)
      const w=.013+.027*r()**2
      const tint=b.pick([0x9f917a,0x836c58,0xb2a891,0x3d3d37,0xd0bc9b])
      const first=b.vertex(x+.009,h,d,0x574335,.33,shell)
      for(let j=0;j<5;j++){
        const a=(j+r()*.24)*Math.PI*.4
        const u=w*Math.cos(a),v=w*Math.sin(a)
        b.vertex(x-.077,h+u,d+v,tint,.31,shell)
        b.vertex(x+w*.76,h+u*.51,d+v*.61,tint,1,shell)
        const p=first+1+2*j,q=first+1+2*((j+1)%5)
        b.quad(p,q,q+1,p+1);b.tri(p+1,q+1,first)
      }
    }
  }
  tuft(1.831,.591,-.125)
  tuft(1.535,1.485,.029)
  // A tuft of bladderwrack is hooked over the failed return. Broad leaves
  // fold over the cut edge toward the high-water mark, brown at the tips.
  for(let i=0;i<(b.low?5:12);i++){
    const z=-.089+.14*r(),phase=6.28*r(),length=.34+.39*r()
    const tint=b.pick([0x82702e,0x70501e,0x6c491e,0x493315,0x6a5926])
    const count=b.low?7:13
    b.blade(()=>{
      for(let j=0;j<=count;j++){
        const t=j/count,angle=phase+7*t
        const x=1.48+.117*Math.min(1,9*t)+.234*t+.04*Math.sin(angle)
        const h=1.583-length*t,d=z+.063*Math.cos(angle-.6)-t*.081
        const w=.007+.023*Math.sin(t*Math.PI)
        const dx=w*Math.cos(angle),dz=w*Math.sin(angle)
        const v=b.vertex(x-dx,h,d-dz,tint,.77,wrack)
        b.vertex(x+.014,h,d,tint,1.18,wrack)
        b.vertex(x+dx,h,d+dz,tint,.61,wrack)
        if(j){b.quad(v-3,v,v+1,v-2);b.quad(v-2,v+1,v+2,v-1)}
      }
    })
  }
}
