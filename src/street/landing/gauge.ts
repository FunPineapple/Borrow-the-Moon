import { Vector3 } from 'three'
import { roadX } from '../../layout'

type Member = (a:Vector3,b:Vector3,w:number,h:number,hex:number,metal?:number,
  sides?:number,taper?:number,skew?:Vector3,wear?:number,upright?:boolean)=>void

/** A plumb staff bolted to the raked pile. Its combs reverse every half
 * metre so even the last few teeth showing give a reading on a rising tide. */
export function tideStaff(z:number, low:boolean, member:Member):void {
  if(z!==-26 && z!==-36 && z!==-51)return
  const pair=z===-26, signal=z===-36
  const x=roadX(z)+2.26, face=z+(pair ? .454 : .279)
  const p=(dx:number,y:number,d=0)=>new Vector3(x+dx,y,face+d)
  const iron=pair?0x754937:signal?0x583e32:0x554d42
  const red=pair?0x923a26:signal?0xa73320:0x932f23, coal=0x20252d
  const brass=pair?0xb38757:signal?0xdba355:0x9f7a56
  // Oiled oak behind the enamel, with four iron spacers to the pile.
  member(p(0,-1.091,-.041),p(0,1.357,-.041),.046,.264,0x624235)
  // Two replacement panels stand out against the older stained enamel.
  // The signal has a new upper scale. The last landing lost the plate
  // just above datum. Keep every joint behind a full-width bar.
  const plate=(a:number,b:number,paint:number)=>
    member(p(0,a,-.011),p(0,b,-.011),.022,.232,paint,.14)
  plate(-1.073,-.5,pair?0x94796d:signal?0x938591:0x838680)
  plate(-.5,0,pair?0xb39c90:signal?0xb7a8a0:0xa29d97)
  plate(0,.5,pair?0xcbb394:signal?0xc6b1a7:0xe3daca)
  plate(.5,1.341,pair?0xd3bc9e:signal?0xeee2ca:0xc8b9a7)
  // Folded iron traps the enamel edges. Intermittent chips along these
  // returns expose dark red primer above the wash and oxide below it.
  for(const side of [-1,1]) {
    // One strap has been replaced with wider stock. Leave both returns
    // 2.5 mm behind the tops of the painted bars even at the corners.
    const wide=side===(signal?1:-1), edge=(wide?.12:.118)*side
    const fold=wide?(signal?0x8c6644:pair?0x71432b:0x81604a):iron
    member(p(edge,-1.076,-.0135),p(edge,1.346,-.0135),.03,wide?.017:.013,fold,.71,low?4:0)
    if(!low){
      for(let j=0;j<9;j++) {
        const wear=Math.sin(j*13.7+side*z)**2
        // Keep the top scar clear of the washer and the painted one.
        const head=j===8&&side>0
        const gap=head ? (pair?1.311:signal?1.208:1.113) : .1*Math.floor(-10+2.66*j+1.2*wear)+.05
        const reach=head||side>0&&gap>0&&gap<.2 ? .106 : .084+.024*Math.cos(7.33*j+z)**2
        const fall=head ? .004+.003*wear : .008+.008*wear
        const color=gap<0?0x53463c:j%2?0xa96c42:0x715d48
        member(p(edge,gap+fall,.001),p(side*reach,gap-fall,.001),.005,.014,color,.36,4,.26)
      }
    }
  }
  for(const y of [-.95,-.05,.55,1.25]){
    const dx=Math.floor(2*y)%2 ? -.069 : .069
    member(p(0,y,-.185),p(0,y,-.059),.161,.097,iron,.68,low?4:0)
    const fresh=signal&&y>1||!pair&&!signal&&y===.55
    if(!low)member(p(dx,y,-.003),p(dx,y,.006),.043,.043,fresh?0x675846:iron,.83,6)
    member(p(dx,y,-.001),p(dx,y,.015),.028,.028,fresh?0xe3ad64:brass,.91,low?4:5,.78)
    // Runoff narrows as it runs down from each washer. Keep the raised
    // metric combs proud of the stain and the measuring edges unbroken.
    const length=y>1 ? (fresh?.025:pair?.041:.034) : fresh?.039:.073+.117*Math.sin(z+y*19)**2
    const run=y>1 ? .014 : pair?.029:signal?.019:.024
    member(p(dx,y,.001),p(dx+.004,y-length,.001),.004,run,fresh?0xb58e5c:0x86502f,.22,3,.22)
    if(!low){
      member(p(dx-.012,y,.001),p(dx-.014,y-length*.6,.001),.003,.011,0x6d3822,.28,3,.25)
      member(p(dx,y,.013),p(dx,y,.017),.012,.012,coal,.83,5,.65)
    }
  }
  // Measure in world space. Thin enamel teeth lie flat on the staff.
  // Use dark paint below chart datum and iron red above it.
  for(let i=-10;i<=13;i++){
    const major=i%5===0
    const sign=Math.floor(i/5)%2 ? -1 : 1
    const a=major ? -.116 : -.104*sign
    const b=major ? .116 : (i%2 ? -.029 : .033)*sign
    member(p(Math.min(a,b),i/10),p(Math.max(a,b),i/10),
      .008,major ? .054 : .044,i<=0?coal:red,.25)
  }
  for(let i=-2;i<=2;i++){
    const dx=i%2 ? .096 : -.096
    const y=i*.5
    member(p(dx,y+.005,-.002),p(dx,Math.min(y+.495,1.321),-.002),
      .010,.033,i<0?coal:red,.25)
  }
  // Metre marks sit in the blank half of the comb. Keep the lowest edge
  // clear of the full-width bar and the highest below the washer.
  function paint(x:number,y:number,s:number,t:number,color:number){
    member(p(x,y),p(s,t),.006,.015,color,.19)
  }
  paint(.045,1.161,.071,1.182,red)
  paint(.071,1.185,.071,1.058,red)
  paint(.044,1.058,.097,1.058,red)
  const rim=[[.043,.074],[.043,.163],[.056,.179],[.081,.179],
    [.094,.163],[.094,.074],[.082,.057],[.056,.057]]
  for(let i=0;i<rim.length;i++) {
    const [x,y]=rim[i], [s,t]=rim[(i+1)%rim.length]
    paint(x,y,s,t,coal)
  }
  // Small limpet clusters cling to worn edges between the teeth.
  const shells=pair?[[.082,-.74],[-.074,-.346],[-.089,-.291],[.087,.253]]:
    signal?[[.058,-.826],[.078,-.769],[-.077,-.22],[.097,.347]]:
    [[.072,-.63],[-.091,-.419],[-.067,-.36],[-.088,-.206]]
  for(const [dx,y] of shells){
    const size=.023+.011*Math.sin(z*5+y*9)**2
    member(p(dx,y,-.004),p(dx,y,.013),size,size*.89,0xcfbfaa,0,low?4:5,.43)
    if(!low){
      member(p(dx,y,.012),p(dx,y,.014),size*.35,size*.3,0x342836,0,3)
      member(p(dx-.013,y+.019,-.003),p(dx-.014,y+.019,.011),.017,.022,0xad9b95,0,4,.38)
    }
  }
}
