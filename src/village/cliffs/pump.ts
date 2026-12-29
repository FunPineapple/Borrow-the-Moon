import type {Batch,Point} from '../batch'

/** The yard pump rests on its own flared shoe, bolted to the flags.
 * A split casting carries the pin above the swan neck. */
export function publicPump(b:Batch){
  b.push(6.09,4.063,-74.55,.35)
  const {sin,cos,PI}=Math, up=PI/2, tau=2*PI, low=b.low
  const paint=0x507977, worn=0x82958a, iron=0x434346, brass=0xad8150, scale=0x664b3b
  // The last two sections of the spout turn back up inside the lip.
  // Reuse the same contour for both sides of each change of finish,
  // but split their normals so the edges of the bands stay crisp.
  function turning(n:number){
    const rim:Point[]=[], gain:number[]=[]
    let previous=-1, last=0
    function ring(x:number,y:number,angle:number,r:number,tint:number,light=1,depth=r){
      if(previous>=0&&last!==tint)previous=b.ring(rim,-1,tint,gain)
      const dx=sin(angle)*r, dy=-cos(angle)*r
      for(let j=0;j<n;j++){
        const a=tau*j/n
        rim[j]=[x+dx*sin(a),y+dy*sin(a),depth*cos(a)]
        gain[j]=light*(.94+.14*cos(a+1.4*y)+.09*sin(3*a+11*y+7*x))
      }
      last=tint
      previous=b.ring(rim,previous,tint,gain)
    }
    function end(centre:Point,tint:number){
      for(let j=0;j<n;j++)b.tri(rim[j],rim[(j+1)%n],centre,tint,'joinery')
    }
    return {ring,end}
  }
  b.markMetal(()=>{
    const barrel=turning(low?7:12)
    const belt=(y:number,r:number,tint:number,light=1)=>barrel.ring(0,y,up,r,tint,light)
    belt(-.012,.289,iron,.47)
    belt(.037,.288,iron,.96)
    if(!low)belt(.047,.279,scale,1.18)
    belt(.049,.231,iron,.76)
    if(!low)belt(.079,.219,iron,.93)
    belt(.166,.218,paint,.88)
    belt(.19,.226,brass,1.11)
    if(!low)belt(.203,.207,scale,.61)
    belt(.317,.196,paint,.78)
    belt(.344,.211,iron,1.13)
    belt(.364,.208,brass,1.02)
    if(!low)belt(.386,.204,iron,.96)
    belt(.457,.174,paint,.79)
    belt(.48,.182,brass,1.07)
    if(!low)belt(.496,.165,iron,.67)
    belt(.835,.155,paint,.96)
    belt(.859,.166,brass,1.15)
    if(!low)belt(.874,.151,scale,.71)
    belt(1.044,.154,paint,.83)
    belt(1.067,.18,iron,1.13)
    belt(1.14,.18,iron,.99)
    if(!low)belt(1.153,.172,worn,1.17)
    belt(1.192,.148,paint,.84)
    belt(1.45,.149,paint,.88)
    belt(1.478,.178,brass,1.09)
    belt(1.524,.182,iron,.92)
    if(!low)belt(1.531,.194,iron,.98)
    belt(1.546,.179,worn,1.18)
    if(!low)belt(1.603,.111,paint)
    belt(1.627,.043,paint,1.08)
    barrel.end([0,1.632,0],worn)
    if(!low)for(let j=0;j<6;j++){
      const a=j*tau/6
      b.cyl(.255*sin(a),.054,.255*cos(a),.013,.018,.021,
        j%3?scale:brass,6,0,a+.46,0,'joinery')
    }

    const spout=turning(low?5:9)
    spout.ring(.107,1.12,.21,.083,paint,.53)
    spout.ring(.2,1.14,.19,.071,paint,.91)
    if(!low){
      spout.ring(.213,1.143,.15,.078,brass,1.18)
      spout.ring(.228,1.145,.11,.062,iron,.78)
    }
    spout.ring(.3,1.145,-.14,.056,paint,1.08)
    if(!low)spout.ring(.344,1.131,-.49,.055,paint,1.2)
    spout.ring(.377,1.1,-.97,.053,paint,1.17)
    spout.ring(.391,1.046,-up,.054,paint,.91)
    if(!low)spout.ring(.391,.988,-up,.056,paint,.82)
    spout.ring(.391,.966,-up,.071,brass,1.16)
    if(!low)spout.ring(.391,.951,-up,.071,brass,.92)
    spout.ring(.391,.943,-up,.043,brass,.84)
    spout.ring(.391,1.013,-up,.038,iron,.41)
    spout.end([.391,1.034,0],0x312d2b)

    // Two cheeks straddle the lever, with its short end inside the head.
    for(const s of [-1,1]){
      b.box(-.176,1.397,s*.047,.154,.107,.03,paint,0,0,.18,'joinery')
      if(!low)b.cyl(-.206,1.391,s*.065,.04,.039,.013,scale,9,up,0,0,'joinery')
    }
    b.cyl(-.206,1.391,0,.029,.028,.16,brass,8,up,0,0,'joinery')
    const arm=turning(low?4:7)
    arm.ring(-.519,1.122,0,.026,iron,.94,.022)
    if(!low)arm.ring(-.488,1.123,.1,.027,iron,1.06,.021)
    arm.ring(-.398,1.169,.81,.024,iron,1.22,.021)
    if(!low)arm.ring(-.291,1.322,.9,.023,iron,1.11,.023)
    arm.ring(-.206,1.391,.5,.044,iron,.88,.031)
    arm.ring(-.109,1.424,.22,.026,iron,.72,.023)
    if(!low)b.cyl(-.5,1.122,0,.033,.036,.036,brass,8,0,0,-up,'joinery')
  })
  // The grip is wood right through to its rubbed, slightly belled end.
  const grip=turning(low?5:8)
  grip.ring(-.509,1.122,PI,.011,0x875433,.61)
  grip.ring(-.513,1.122,PI,.036,0x875433,.81)
  if(!low)grip.ring(-.549,1.122,PI,.041,0xa06c46,1.08)
  grip.ring(-.638,1.122,PI,.032,0xa06c46,1.24)
  if(!low)grip.ring(-.714,1.122,PI,.043,0xa06c46,1.14)
  grip.ring(-.74,1.122,PI,.034,0xa06c46,.96)
  grip.end([-.749,1.122,0],0x805438)
  b.pop()
}
