/**
 * Sand deposited in the lee of the causeway. Distances and heights in metres.
 * The two old tie-downs, all three keel beds, the haul channel and the throat
 * of the outfall keep their surveyed heights. The hydraulic storage curves
 * use equivalent areas for each reach, independent of the tessellation.
 */
const ease = (x:number) => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x)
const { abs, max, min, sin, cos } = Math

export function foreshore(x:number,z:number,y:number,mid:number) {
  // A keel needs its entire arc as the rope takes up the load. Preserve
  // the existing elevation, with an eased transition beyond that envelope.
  let mask=1
  if(z>-11) {
    const berth=max(abs(x+4.1)-2.23,abs(z+6.2)-2.18)
    const anchor=(x+5.23)**2+(z+2.66)**2
    mask=ease(berth/1.28)*ease((anchor-.12)/1.08)
  }
  if(z<-12&&z>-22) {
    const berth=max(abs(x+1.8)-2.6,abs(z+17)-1.64)
    const anchor=(x+5.32)**2+(z+15.64)**2
    mask=ease(berth/1.12)*ease((anchor-.10)/.93)
  }
  if(z<-22&&z>-32) {
    const channel=max(-2.71-x,x-9.46,abs(z+26.93)-1.77)
    const anchor=(x+3.71)**2+(z+25.61)**2
    mask=ease(channel/1.73)*ease((anchor-.08)/.76)
  }
  if (mask===0) return y

  const d=x-mid
  const distance=abs(d)
  // Finite fans with gently shelving shoulders. The right-hand bar ends
  // inside the shoaling reef. The outer bay stays deep along both margins.
  const az=sin(.39*z+.76*sin(.31*x)) + .44*sin(1.05*z-.54*x)
  const lee=1-ease((-z-32)/18)
  const width=d<0 ? 6.1+12.3*lee + 2.27*az : 7.35+1.19*az
  let coverage=ease((width-distance)/3.68)*ease((z+63)/7)*ease((5-z)/5)
              *ease((x+14.2)/4.31)*mask
  if (coverage<=0) return y

  if (z>-9.48&&x>2.6) {
    const slit=abs(x-5.45-.21*sin(.88*z))
    coverage*=1-ease((z+9.48)/1.6)*ease((2.74-slit)/1.38)
  }
  if(coverage<=0) return y

  // A comparatively level sheet, furrowed by two oblique channels.
  // Ankle-high runs of water remain linked to the harbour at full ebb.
  const run=x*.33+z*.63+.62*az+.39*sin(.94*x)
  const cross=x*.85-z*.35+.71*sin(.71*z)+.31*cos(2.28*x+1.48*z)
  const fine=.46*cos(x*2.24-z*2.82)+.54*sin(x*1.72+.95*z+sin(2.16*z))
  const silt=-.747+.035*sin(cross)+.045*sin(run)+.024*fine+.018*az
  const runnel=ease((.38-abs(sin(.58*run)))/.345)
  const braid=ease((.56-abs(cos(.54*cross+.75*sin(.81*run))))/.56)
  const relief=(.23+.065*sin(x*1.54+z*.68))*runnel+.195*braid
  // Stone skirt catches coarser gravel, with a break at the landing.
  const raise=ease((2.95+.40*az+.25*fine-distance)/1.6)*ease((-z-12)/4)
  const flat=silt-relief*(1-.87*raise)+raise*(.59+.079*az)
  return y+(max(y,min(.048,flat))-y)*coverage
}
