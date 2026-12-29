import type { Batch, Point } from './batch'

const level=.25, bed=.2484
const oak=[0x875336,0x8b5032,0x824933,0x945d3d,0x804a32,0x905535]
// The lining meets a full board at the second joint in from the old
// wall, leaving room for the partition behind the west window.
export const vestibuleWest=-.946

/** The stone rises from the quay step to the floor of the vestibule.
 * The hinge jamb opens out a little on its way into the room. */
function sill(b:Batch) {
  const cuts=b.low?[0,.32,.7,1]:[0,.12,.32,.57,.86,1]
  const rows=b.low?[.121,.094,-.07]:[.121,.113,.094,-.07]
  function seat(u:number,z:number):Point{
    const x=.356-(1-u)*(.712+.05*(.121-z)/.191)
    const heel=Math.exp(-19*(x-.046)**2)
    const y=z===.121?.241:z===.113?.247-.0027*heel:level
    return [x,y,z]
  }
  const stone=0xa59680
  for(let j=1;j<rows.length;j++){
    const near=rows[j-1],far=rows[j]
    const tint=(u:number,z:number)=>{
      const edge=Math.abs(u-.5)
      return (.95+.061*Math.cos(12*u)+.055*Math.sin(23*u+9*z)-.44*(2*edge)**5)
        *(z===.121?.73:z===.094?1.01:z<0?.84:.89)
    }
    for(let k=1;k<cuts.length;k++){
      const a=cuts[k-1],c=cuts[k]
      b.panel(seat(a,near),seat(c,near),seat(c,far),seat(a,far),stone,
        [tint(a,near),tint(c,near),tint(c,far),tint(a,far)],'home')
    }
    // Close both ends of the rounded nose up to the level jambs.
    if(near>.094)for(const u of [0,1]){
      const a=seat(u,near),c=seat(u,far),top:Point=[a[0],level,near]
      b.tri(a,c,top,0x5a4437,'home')
      if(c[1]<level)b.tri(c,[c[0],level,far],top,0x584334,'home')
    }
  }
  b.panel([-.406,bed,-.07],[.356,bed,-.07],[.356,level,-.07],[-.406,level,-.07],
    0x674936,[.26,.28,.61,.66],'home')
}

/** The oak saddle crosses the grain of both floors. The boards meet it
 * flush, with a shallow hollow worn across the middle by passing boots. */
function saddle(b:Batch) {
  const cuts=b.low?[-.82,-.29,.24]:[-.82,-.68,-.25,.13,.24]
  const section=(x:number,j:number):Point=>{
    const wear=Math.exp(-11*(x+.38)**2)
    if(j===0||j===3)return [x,level,j===0?-1.4:-1.52]
    return [x,level-wear*(j===1?.0013:.001),j===1?-1.415-.009*wear:-1.502+.014*wear]
  }
  for(let i=1;i<cuts.length;i++)for(let j=1;j<4;j++){
    const l=cuts[i-1],r=cuts[i]
    const u=i===1?.47:.94,v=i===cuts.length-1?.48:.98
    const g=j===1?.86:1,h=j===3?.85:.97
    b.panel(section(l,j-1),section(r,j-1),section(r,j),section(l,j),0x8b5639,
      [u*g,v*g,v*h,u*h],'home')
  }
  for(const end of [-1.4,-1.52]){
    b.panel([-.82,bed,end],[.24,bed,end],[.24,level,end],[-.82,level,end],
      0x895138,[.72,.76,.87,.89],'home')
  }
}

/** Ambient contact only. The room light supplies the full falloff. */
function contact(x:number,z:number,rear:boolean){
  const side=Math.min(x-(rear?-2.24:vestibuleWest),.94-x)
  const casing=x<-.82||x>.24 ? Math.abs(z+(rear?1.52:1.4)) : 1
  const front=rear ? z+3.58 : x<-.406||x>.356 ? -.07-z : 1
  const wall=.54+.46*Math.min(1,Math.min(side,casing,front)/.145)
  if(!rear)return wall
  const dresser=Math.max(0,-1.958-x,x+.748,z+3.102,-3.54-z)
  return Math.min(wall,.23+.77*Math.min(1,dresser/.19))
}

/** Long boards take the eye through both openings. A continuous bed
 * closes the narrow joints including the staggered end grain. */
function floor(b:Batch,rear:boolean){
  const edges=rear
    ? [-2.24,-2.062,-1.865,-1.657,-1.47,-1.254,-1.066,-.866,-.665,-.447,-.254,-.046,.138,.335,.546,.74,.94]
    : [vestibuleWest,-.762,-.558,-.381,-.19,.013,.19,.383,.576,.748,.94]
  const rows=rear
    ? b.low?[-1.52,-2.81,-3.102,-3.58]:[-1.52,-1.718,-2.895,-3.102,-3.58]
    : b.low?[-.07,-.735,-1.4]:[-.07,-.283,-1.222,-1.4]
  const near=rows[0],far=rows[rows.length-1],l=edges[0],r=edges[edges.length-1]
  b.panel([l,bed,near],[r,bed,near],[r,bed,far],[l,bed,far],0x895138,[.75,.78,.73,.71],'home')
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1]+.00045,c=edges[i]-.00045
    // Keep the cut, colour and rubbed shoulders of every surviving board.
    const key=rear?i+15:i+2
    const bevel=.012+.002*Math.sin(key*4.7)
    const left=a+bevel,right=c-bevel
    const joint=rear
      ? i===6?-2.305:!b.low&&i===9?-2.624:!b.low&&i===4?-2.076:0
      : key===7?-.943:!b.low&&key===5?-.576:0
    function plank(start:number,end:number,shift:number){
      const tint=oak[(key+shift)%oak.length]
      const gain=(x:number,z:number)=>{
        const rubbed=Math.exp(-6*(x-.27*z)**2)
        return (.872+.11*rubbed+.053*Math.sin(41*x+1.9*z+key))*contact(x,z,rear)
      }
      // A broad, rubbed shoulder falls 1.6 mm onto the oak tongue.
      // Keep both lips warm even when only one resolves at a distance.
      for(const side of [-1,1]){
        const x=side<0?left:right,u=side<0?a:c
        const centre=gain(x,.5*(start+end))
        const g=.61*centre+.39*gain(x,start),h=.61*centre+.39*gain(x,end)
        const rim=side<0?1:.95
        b.panel([u,bed,start],[x,level,start],[x,level,end],[u,bed,end],tint,
          [.86*g,rim*g,rim*h,.86*h],'home')
      }
      let z=start
      for(let j=1;j<rows.length;j++){
        const t=Math.max(end,rows[j])
        if(t>=z)continue
        b.panel([left,level,z],[right,level,z],[right,level,t],[left,level,t],tint,
          [gain(left,z),gain(right,z),gain(right,t),gain(left,t)],'home')
        z=t
        if(z===end)break
      }
      for(const at of [start,end]){
        if(at===near||at===far)continue
        const recess=at+(at===start?.0115:-.0115)
        b.panel([left,level,at],[right,level,at],[c,bed,recess],[a,bed,recess],
          tint,[.92,.96,.78,.74],'home')
      }
    }
    if(joint){
      plank(near,joint+.012,0)
      plank(joint-.012,far,3)
    }else plank(near,far,0)
  }
}

export function hallFloor(b:Batch){
  sill(b)
  floor(b,false)
  saddle(b)
  floor(b,true)
}
