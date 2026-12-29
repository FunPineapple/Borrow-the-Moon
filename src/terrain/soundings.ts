/** Eroded flats cut by overlapping, shallow braids. A little higher,
 * firmer shingle remains below each keel. This is part of the shared
 * elevation survey, not a separate displacement for the visible bed. */
type Berth = { x:number; z:number; length:number; yaw:number }

const ramp = (t:number) => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t)
export function survey(boats: Berth[]) {
  const bars = boats.map((b,i)=>({...b, ca:Math.cos(b.yaw), sa:Math.sin(b.yaw), drop:i===0?.17:.12}))
  return (x:number, z:number, y:number) => {
    if (z>6) return y - 2.3*ramp((z-6)/5)
    if (y < -1.5 || x>6 || z<-42) return y
    let preserve = 0, drop = 0
    for (const b of bars) {
      const dz=z-b.z
      if (Math.abs(dz)>5.5) continue
      const dx=x-b.x
      const beam = (dx*b.ca-dz*b.sa)/.97
      const keel = (dx*b.sa+dz*b.ca)/(b.length*.556)
      const radius = beam*beam+keel*keel
      if (radius>=7.5) continue
      // Inside the keel, the ramp is zero for every possible softness.
      if (radius<=1) return y-b.drop
      const softness = .264+.048*Math.sin(.9*x+1.05*z)+.044*Math.cos(2*x-.77*z)
      const shoulder = 1-ramp((Math.sqrt(radius)-1.04)*Math.sqrt(softness)*1.72)
      if (shoulder===1) return y-b.drop
      if(shoulder>preserve) {
        preserve=shoulder
        drop=b.drop
      }
    }
    const shallows = ramp((6-x)/3)*ramp((z+42)/7)*ramp((6-z)/4)
    const fan = .49*Math.sin(.83*x-.19*z)+.26*Math.cos(1.34*x+.39*z)
    const dip = Math.sin(.97*z+fan+.12*x)
    const ripples = .052*Math.sin(2.44*x-.91*z)*Math.cos(2.16*z-.38*x)
    const sill = -.949 + .093*dip + .178*fan + ripples
      + .062*Math.cos(1.86*z+1.4*x) + .041*Math.sin(.56*x-2.95*z)
    const creek = ramp((z+14)/2)*ramp((-z-7)/2)*ramp((-x-1.8)/2)
    const scoured = Math.min(y, sill-.145*creek)
    return y-drop*preserve+(scoured-y)*shallows*(1-preserve)*ramp((y+1.5)/.36)
  }
}
