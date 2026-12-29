import { MathUtils, type Vector3 } from 'three'

const {smoothstep,lerp}=MathUtils

// Millimetres above each nominal tread, left/right fore then left/right
// hind. The worn lip of the third tread falls away under his right hock.
// Measured under the pads in village/cliffs/stair at the four seats below.
export const lowTreads=[.5,-3,.5,-2.5, 5.5,-.5,7,.5, 5,1,2,-7, 7,3,7,3]
export const highTreads=[4.5,-1,1.5,-2, 6.5,0,5,-1, 6.5,3,2,-7, 6.5,2.5,7.5,4.5]

/** A visual offset shared with the keeper's reach. The simulation and
 * its bookmark stay on the quay throughout the invitation. */
export function climbDog(phase:number,point:Vector3):number {
  if(phase<=0)return 0
  const tread=Math.floor(phase), u=phase-tread
  const cross=smoothstep(u,.16,.84)
  const height=smoothstep(u,.10,.76)
  const air=4*cross*(1-cross)
  if(!tread){
    point.x=lerp(point.x,14.020,cross)
    point.z=lerp(point.z,-69.155,cross)
    point.y=lerp(point.y,2.252,height)+.221*air
  }else{
    point.x=14.020
    point.z=-69.155-.344*(tread-1+cross)
    point.y=2.252+.1625*(tread-1+height)+.154*air
  }
  return -.51*(tread ? 1 : cross)+.94*air
}
