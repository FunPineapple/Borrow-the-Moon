import { MathUtils, Vector3 } from 'three'

const {smoothstep,lerp,clamp}=MathUtils
const run=.344, rise=.1625
// Corrections for the crown below the heel of each tread, in metres.
const worn=[.001,0,.0008,0,.0022]

/** At the threshold the treads are deep enough to set both boots down
 * together. One step at a time leaves him free to stop and turn to Pip.
 * Use the same foot arcs for the return from a partly completed climb. */
export function porch(){
  const toes=[0,0], lateral=[0,0], shoes=[new Vector3(),new Vector3()]
  const pose={join:0,shift:0,roll:0,swing:0,load:0,pulse:0}
  function prepare(phase:number,position:Vector3) {
    const n=Math.floor(phase), u=phase-n
    const first=!n, v=first?phase:u
    // Move each foot over the lip only once the toe is above the next
    // stone. Ease the heel down at the far end of the tread.
    for(let i=0;i<2;i++){
      const t=first ? (i ? v : 1) : clamp((v-(i ? .47 : 0))/.53,0,1)
      const up=smoothstep(t,.08,.48), down=smoothstep(t,.57,.91)
      const across=smoothstep(t,first ? .28 : .43,.86)
      const heel=up-down
      const high=.152+rise*(first ? 0 : n)
      const y=high-(first ? .152 : rise)*(1-up)+.044*heel+lerp(worn[n],worn[n+1]??0,up)
      const z=first ? lerp(-68.745,-69.145,across) : -69.145-run*(n-1+across)
      shoes[i].set(position.x+(i ? .115 : -.16),2.182+y,z)
      toes[i]=.119*heel
      // Retain the width of the last stride until this boot lifts.
      lateral[i]=first ? (i ? across : 0) : n===1 && !i ? across : 1
    }
    // Most of the rise follows the trailing heel. Advancing too early
    // forces the trailing shin past full extension and slides that boot.
    const travel=first?smoothstep(v,.02,.91):smoothstep(v,.19,.91)
    const height=smoothstep(v,first ? .02 : .48,first ? .8 : .91)
    position.y+=first ? .152*height : .152+rise*(n-1+height)
    position.z=first ? lerp(position.z,-69.145,travel) : -69.145-run*(n-1+travel)
    const stance=first ? smoothstep(v,.24,.95) : 1
    const rock=first ? 0 : Math.sin(Math.PI*2*v)
    const arc=first ? Math.sin(Math.PI*v)**2 : Math.sin(Math.PI*2*v)**2
    pose.join=stance
    pose.shift=.049*rock-.014*stance
    pose.roll=-.043*rock
    pose.swing=.14*rock
    pose.load=.027*arc
    pose.pulse=arc
  }
  return {shoes,toes,lateral,pose,prepare}
}
