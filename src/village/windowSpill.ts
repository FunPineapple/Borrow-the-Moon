import type { Matrix4 } from 'three'

export type Sash = {
  w:number, h:number, rail:number
  single?:boolean, transom?:boolean, extra?:boolean
}

// Maximum distance behind a pane reached by reflected light, in metres.
export const revealDepth=.37

/** The centre of the luminous patch lies in the plane of the glass.
 * Scale the opening into metres once, including the rotated gable ends.
 * Local +X follows the sill, +Z is the outward normal of that plane. */
export function aperture(frame:Matrix4,x:number,y:number,sash:Sash) {
  const e=frame.elements, sx=Math.hypot(e[0],e[2]), sy=e[5]
  const rail=sy*sash.rail
  return {nx:-e[2]/sx,nz:e[0]/sx,x:sx*x,y:sy*y,
    halfW:.457*sx*sash.w,halfH:.463*sy*sash.h,rail,
    divider:sash.single?Infinity:sash.transom?rail:-Infinity,
    extra:sash.extra ? .237*sy*sash.h : Infinity}
}

const sat=(x:number)=>Math.min(1,Math.max(0,x))
type Opening=ReturnType<typeof aperture>

// The splayed jamb and sloping bed catch more light toward the room.
function trim(a:Opening,x:number,y:number,side:number,wall:number,nx:number,ny:number,nz:number) {
  const edge=Math.max(x-a.halfW,Math.abs(y)-a.halfH)
  const across=nx*a.nz-nz*a.nx
  const inward=side>0?-across:across
  const jamb=sat(1-6.8*Math.abs(x-a.halfW))*sat(9*(a.halfH+.155-Math.abs(y)))
  const bed=sat(1-7.7*Math.abs(y+a.halfH))*sat(8*(a.halfW+.18-x))
  const frame=.105+.245*sat(7*(edge+.09))+.19*wall
  const rim=.59*jamb*(.24+.76*Math.max(0,inward))+.51*bed*(.19+.81*Math.max(0,ny))
  return frame+rim
}

// Project only rays that face the lamp through the opening and its bars.
const back=.112
function projected(a:Opening,along:number,v:number,depth:number,face:number,distance2:number) {
  const k=back/(back+Math.max(0,depth))
  const px=Math.abs(a.x-k*along),py=a.y-k*v
  const margin=.035+.078*(1-k)
  const gate=sat(.5+Math.min(a.halfW-px,a.halfH-Math.abs(py))/margin)
  if(gate===0)return 0
  const mullion=py>=a.divider?px:Infinity
  const cross=sat((Math.min(mullion,Math.abs(py-a.rail),Math.abs(py-a.extra))-.012)/margin)
  const cosine=face/Math.sqrt(distance2+back*(back+2*depth)+.036)
  return 1.52*gate*(.36+.64*cross)*cosine*sat(26*(depth+.038))
}

/** Approximate the illuminated opening and one bounce off the reveal.
 * u,v,w point from the receiver to the luminous patch. Only bake this
 * once, into the same two bytes as the ordinary quay and kitchen lamps. */
export function sashFlux(a:Opening,u:number,v:number,w:number,
                         nx:number,ny:number,nz:number,distance2:number) {
  const depth=-(u*a.nx+w*a.nz)
  if(depth< -revealDepth)return 0
  const along=u*a.nz-w*a.nx
  const side=a.x-along,x=Math.abs(side),y=a.y-v
  const wall=sat(-depth*7)
  // Beyond both return profiles the edge ramp is already saturated.
  // The sill still shelters the wall below the window at any height.
  let reflected=.105+.245+.19*wall
  if(x<a.halfW+.18){
    if(Math.abs(y)<a.halfH+.155)reflected=trim(a,x,y,side,wall,nx,ny,nz)
    const shelter=sat((-y-a.halfH+.04)*12)*sat((a.halfW+.16-x)*7)
    reflected*=1-.825*shelter
  }
  const bounce=reflected*sat(5*(depth+revealDepth))
  let direct=0
  if(depth>-.038){
    const front=nx*a.nx+nz*a.nz
    const face=u*nx+v*ny+w*nz-back*front
    if(face>0)direct=projected(a,along,v,depth,face,distance2)
  }
  return (bounce+direct)/(1+.98*distance2)
}
