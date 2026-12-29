import { roadWidth, roadX } from '../../layout'

type Place = (x:number,z:number,r:number,h:number,aspect:number,angle:number,
              variant:number,colour:number,lifeSeed?:number)=>boolean

// A fragment of the original leeward retaining wall survives in each
// cluster. The first coordinate follows the curve of the path. The signed
// second coordinate measures distance from the nearest curb to the foot.
const retainingWall=[
  [-2.7, .34,.35],[-3.4,-.26,.30],[-6.5,-.10,.36],
  [-8.5,-.31,.31],[-11.1,-.26,.39],[-13.85,.25,.40],
  [-14.3,-.17,.37],[-17.1,-.29,.47],[-19.6,-.70,.29],
  [-21.8,-.14,.39],[-23.7,-.40,.29],[-23.4,.42,.36],
  [-29.62,-.25,.41],[-30.45,-.56,.34],[-31.76,-.16,.42],
  [-32.24,-1.08,.30],[-34.42,-.22,.28],[-36.83,-.26,.49],
  [-39.58,.37,.41],[-41.22,.69,.28],[-42.75,.12,.32],
  [-45.53,.23,.45],[-47.18,.31,.34],[-51.05,.39,.42],
  [-16.36,.27,.30],[-18.67,.30,.38],[-21,.80,.44],
  [-29.54,.64,.36],[-32.85,.19,.40],[-36.50,.16,.34],
  [-39.12,-.22,.36],[-42.83,-.64,.27],[-49.03,.42,.29],
  [-53.65,.43,.41],[-55.15,-.49,.29],[-56.41,.28,.36],
]
// Four discontinuous gravel bars, with gaps for reflected sky and exposed
// runnels. These use world-space coordinates independent of the curb.
const shoal=[
  [-7.69,-3.44,.27],[-7.64,-7.80,.35],[-4.20,-10.23,.28],
  [-2.72,-11.43,.31],[.41,-13.87,.35],[1.01,-19.67,.32],
  [-5.39,-19.73,.34],[3.45,-23.34,.22],[3.26,-30.12,.37],
  [.09,-31.92,.28],[-.73,-33.54,.22],[3.19,-37.00,.29],
  [7.46,-5.78,.36],[7.68,-7.46,.41],[8.84,-9.21,.30],
  [10.67,-17.54,.26],[11.76,-21.15,.36],[13.65,-24.2,.24],
  [9.77,-40.82,.38],[11.49,-44.33,.23],[5.19,-29.38,.24],
]
const slate=[0x534f50,0x494648,0x695e55,0x4a4951,0x696572,0x595964,0x454440]
const shingle=[0x353639,0x48434a,0x575350,0x584439,0x756d63,0x3c4045,0x6d6052,0x525361]

// The stone flight at the bend has just a metre of exposed shoulder
// between the post, the reef and the curb. The ledge cleaves obliquely
// down the slope, then breaks into shorter pieces across the grain.
function stairFoot(low:boolean,place:Place,seed:number) {
  // Present the rolled face to the water. Its single deep cleft turns
  // into the bank so the rosette grows across an uninterrupted ledge.
  if(!place(9.69,-45.34,.35,.268,.668,-2.67,0,0x454440,seed))return
  place(9.243,-44.979,.192,.099,.61,.82,1,0x55525a)
  place(9.881,-44.878,.162,.093,.72,.39,0,0x534f50)
  place(9.068,-44.615,.142,.063,.47,-.38,2,0x464548)
  if(!low)place(9.463,-45.70,.148,.061,.49,-2.29,0,0x49474a)

  // Bank a few shards in the hollows on either side of the break.
  // Half length, rise and half depth in mm. Each stone takes its own
  // pitch and contact shade from the triangle directly beneath it.
  const chips=[
    [9.431,-44.769,97,48,62,.94,1],
    [9.187,-45.177,73,31,35,.68,1],
    [9.515,-45.895,66,25,35,.94,1],
    [9.247,-45.447,52,19,27,.29,1],
    [9.704,-44.731,68,36,36,1.46,7],
    [9.222,-44.760,41,20,31,.75,6],
    [9.502,-45.014,57,22,28,1.21,5],
    [9.403,-44.929,39,24,21,-.48,1],
    [9.525,-44.650,27,15,19,2.36,5],
    [8.951,-44.854,64,28,30,.63,5],
    [9.116,-45.104,27,14,17,1.72,6],
    [9.288,-44.644,71,26,35,1.10,2],
    [8.942,-44.472,44,28,29,.68,7],
    // A narrow run of slate follows the foot of the curb. The taller
    // end of the flake rests in the lee of the longer, cross-cut slab.
    [9.430,-45.798,61,30,29,.36,5],
    [9.581,-44.925,59,24,28,.18,0],
    [9.585,-45.995,49,23,30,.47,0],
    [9.319,-45.567,51,26,23,.71,1],
    [9.137,-45.237,37,18,24,1.46,5],
    [9.727,-45.007,59,30,25,.68,0],
    [9.912,-44.708,34,18,21,-.42,3],
    [9.528,-44.402,57,22,28,1.24,5],
    [9.359,-45.506,34,16,22,2.19,0],
  ]
  for(let i=0;i<(low?5:chips.length);i++){
    const [x,z,r,h,d,yaw,tint]=chips[i]
    place(x,z,r*.001,h*.001,d/r,yaw,0,shingle[tint])
  }
}

export function scree(low:boolean,place:Place) {
  let group=0
  function deposit(x:number,z:number,r:number,along:number) {
    const no=++group
    if(z===-45.53)return stairFoot(low,place,no)
    let state=Math.imul(no,0x854c745d)
    const rand=()=> (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296
    const pick=(hues:number[])=>hues[Math.floor(rand()*hues.length)]
    const angle=along+.83*(rand()-.5), shape=Math.floor(rand()*3)
    const depth=.49+.40*rand()
    const height=r*(.42+.49*rand())
    const main=place(x,z,r,height,depth,angle,shape,pick(slate),no<=26?no:undefined)
    if(!main)return
    const ca=Math.cos(along), sa=Math.sin(along)
    // Split-off edges retain a family resemblance to the parent rock.
    // Loose pebbles gradually fan out, drift farther, and turn randomly.
    const streak=rand()>.5 ? -1 : 1
    const vein=r*(1.95+rand()*3.4)
    const count=low ? 10 : 36
    for(let j=0;j<count;j++){
      const fraction=rand()
      const block=j<3
      const size=block ? r*(.33+.37*rand()) : .033+Math.min(.114,r*.39)*rand()**2.55
      const u=block ? (j===1?-1:1)*(r+size)*(.68+.64*rand()) :
        vein*streak*(fraction-.48)*2
      const v=(rand()-.5)*(r*2.25+.18)+.13*Math.sin(5*u+no)+.21*u
      const height=size*(.33+.68*rand())
      const ratio=.45+.48*rand()
      const color=pick(block?slate:shingle)
      const turn=angle+(rand()-.5)*(block?1.17:6.28)
      const variant=rand()>.44?shape:(shape+1)%3
      place(x+u*ca+v*sa,z-u*sa+v*ca,size,height,ratio,turn,variant,color)
    }
  }
  for(const [z,gap,r] of retainingWall) {
    const x=roadX(z)+Math.sign(gap)*(roadWidth(z)*.5+Math.abs(gap)+r)
    const along=Math.atan2(1,roadX(z-.5)-roadX(z+.5))
    deposit(x,z,r,along)
  }
  for(const [x,z,r] of shoal) deposit(x,z,r,.72+Math.sin(.6*z)*.55)

  // The old coping failed in short runs. Heavy pieces bank against the
  // apron, and the outgoing tide combs smaller fragments down the slope.
  for(const [z,side,gap,span] of [
    [2.08,1,.91,.43],[-1.15,1,.36,.53],[-4.39,1,.43,.34],
    [-14.76,-1,.28,.51],[-30.92,-1,.49,.36],[-31.39,-1,1.16,.34],
    [-36.08,-1,.41,.37],[-38.85,1,.31,.42],[-40.5,1,1.25,.47],
    [-43.81,1,.49,.32],[-54.59,-1,.32,.33],
  ]){
    if(low&&span<.36)continue
    let state=Math.imul(Math.round(z*100),0x6a5e23e9)
    const rand=()=> (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296
    const course=Math.atan2(1,roadX(z-.5)-roadX(z+.5))+.33*(rand()-.5)
    const type=Math.floor(3*rand())
    for(let i=0;i<(low?3:6);i++) {
      const grain=i>1
      const r=i===0 ? span*.52 : i===1 ? span*.31 : .022+span*.23*rand()**2
      const depth=grain?.43+.51*rand():.49+.23*rand()
      const height=r*(grain?.35+.53*rand():.55+.54*rand())
      const run=i===0?0:i===1?-span*.79:(rand()-.47)*span*4.3
      const f=z+run, outside=gap+.16*run+(grain?span*rand()**2:.03)
      const x=roadX(f)+side*(roadWidth(f)*.5+outside+r)
      const angle=course+(rand()-.5)*(grain?2.11:.54)
      const color=grain?shingle[Math.floor(rand()*shingle.length)]:slate[Math.floor(rand()*slate.length)]
      place(x,f,r,height,depth,angle,type,color)
    }
  }
}
