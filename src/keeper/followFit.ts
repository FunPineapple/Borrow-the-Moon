import type { FollowPose } from './follow'

/** Carry weight over the loaded boot before the leg solver checks reach.
 * Read the stride from the actual ankles so a turn on a pair of treads
 * cannot swap the front and back panels at a change of direction. */
export function followFit() {
  const fit = {sway:0, height:0, braceZ:0, pitch:0, yaw:0, roll:0, trail:0, swayTail:0}
  return ({shoes, yaw, support, phase, walk, stair, arc, stride:station}: FollowPose, breath: number, shift: number) => {
    const [left,right] = shoes
    const dx=left.x-right.x, dz=left.z-right.z
    const c = Math.cos(yaw), lead = dz*c+dx*Math.sin(yaw)
    const pulse = phase===1 ? 0 : Math.sin(Math.PI*phase)
    const transfer = walk*support*pulse*(arc ? .4 : 1)
    // Bend the knees before heel strike. The longest reach is the
    // diagonal step off the crest. Reserve a little more for descent
    // so the leg limit never has to pull the hips down mid-stride.
    const width = arc ? Math.min(1,4*(dx*dx+dz*dz)) : 1
    const crest = Math.max(0,1-Math.abs(station-9)/1.5)
    const downhill = Math.max(0,-c)
    const drop = .020*downhill+.038*stair+(.114+.020*crest*crest*(3-2*crest))*(1-stair)*width
    const rise = arc ? .005 : .034-.021*stair
    fit.height = .858+.004*breath-walk*(drop-rise*pulse*pulse)
    fit.sway = (.014*shift-.004)*(1-walk)+(.024+.003*stair)*transfer
    // Roll the weight towards the advancing heel during double support.
    const roll = arc ? 0 : Math.sin(2*Math.PI*phase)
    fit.braceZ = .018*walk*(1-stair)*(roll-1)

    // The front hem already follows each thigh in flex(). Let the belt
    // turn a little less than the stride and the split tails follow it.
    const stride = walk*lead
    fit.pitch = .018*shift-.029*walk
    fit.yaw = .17*stride
    fit.roll = .018*shift+.03*transfer
    fit.trail = .78*transfer-.82*stride
    fit.swayTail = fit.trail+.15*shift
    return fit
  }
}
