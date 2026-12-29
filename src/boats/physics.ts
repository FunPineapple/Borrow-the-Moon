import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { Sim, Story } from '../api'
import { Pressure } from './pressure'

export interface Mooring {
  x: number
  z: number
  yaw: number
  length: number
}

export interface Profile {
  beam(length: number): number
  hullBed(x: number, z: number, length: number): number
  bowEye(length: number): Vector3
}

const { clamp, smoothstep } = MathUtils
const { sin, cos, max, min } = Math

/** Constant mass, distributed buoyant supports. Each hull's shape supplies its
 * own keel and bilge clearances. All positions are in metres in harbour space. */
export class Dinghy {
  readonly origin: Mooring
  readonly position = new Vector3()
  readonly rotation = new Quaternion()
  readonly previous = new Vector3()
  readonly previousRotation = new Quaternion()
  readonly eye: Vector3
  readonly anchor: Vector3
  readonly cable: number
  readonly towed: boolean
  readonly contacts: Vector3[] = []
  readonly index: number
  private readonly skidEdges: Vector3[] = []
  private sampleBed: number[] = []
  /** Heights at the buoyancy stations, in contacts order. */
  get bedSamples(): readonly number[] { return this.sampleBed }
  private point = new Vector3()
  private angles = new Euler(0, 0, 0, 'YXZ')
  private angular = new Vector3()
  private velocity = new Vector3()
  private water = 0
  private centerZ = 0
  private restHeel = 0
  private haulRate = 0
  private strain = 0
  private ebb = 0
  private readonly load?: SternLoad
  private readonly pressure?: Pressure
  tension = 0
  clearance = 0
  flotation = 1
  grounded = false

  constructor(origin: Mooring, index: number, profile: Profile, anchor: Vector3, sim: Sim, sternEye?: Vector3, field?: Float32Array) {
    this.index = index
    this.origin = origin
    this.towed = !!sternEye
    if (sternEye) this.load = new SternLoad()
    this.eye = sternEye ?? profile.bowEye(origin.length)
    this.anchor = anchor
    const beam = profile.beam(origin.length)
    for (const a of [-.4, -.23, 0, .23, .4]) {
      for (const b of [-.26, 0, .26]) {
        const z = origin.length * a
        const x = beam * b
        const y = profile.hullBed(x, z, origin.length)
        if (Number.isFinite(y)) this.contacts.push(new Vector3(x, y, z))
      }
    }
    // Extra keel stations resolve sand ridges between the rib samples.
    for (const fraction of [-.32, -.165, -.08, .08, .165, .32]) {
      const z = origin.length * fraction
      const y = profile.hullBed(0, z, origin.length)
      if (Number.isFinite(y)) this.contacts.push(new Vector3(0, y, z))
    }
    // The transom projects beyond the final rib. Its two skid corners catch
    // a steep sandbar briefly as the bow crests the first returning wave.
    for (const x of [-.034, .034]) {
      const z = -.5 * origin.length
      const y = profile.hullBed(x, z, origin.length)
      if (Number.isFinite(y)) this.contacts.push(new Vector3(x, y, z))
    }
    // The skiff can strand anywhere along its journey, including on a
    // narrow sand ripple between two main rib sections. Separate collision
    // witnesses keep the outer corners of its bilge runners on the surface
    // without pretending those edges contribute additional buoyancy.
    if (this.towed) {
      for (const sign of [-1, 1]) {
        const x = sign * beam * .26
        for (let i = -4; i <= 4; i++) {
          const z = i * .0575 * origin.length
          this.skidEdges.push(new Vector3(x + sign * .032, profile.hullBed(x,z,origin.length), z))
        }
      }
    } else if (index === 0) {
      // Gannet’s near bar supports the port edge of the keel and the
      // outer corner of the runner. Keep these out of the buoyancy fit.
      const x = -.26 * beam
      for (let i = -1; i <= 1; ++i) {
        const z = i * .08 * origin.length
        this.skidEdges.push(new Vector3(-.0335, profile.hullBed(-.0335,z,origin.length), z))
      }
      for (let i = -2; i <= 2; ++i) {
        const z = i * .0575 * origin.length
        this.skidEdges.push(new Vector3(x - .032, profile.hullBed(x,z,origin.length), z))
      }
    }
    this.centerZ = this.contacts.reduce((sum, c) => sum + c.z, 0) / this.contacts.length
    if (field) this.pressure = new Pressure(field.subarray(16*index,16*index+16), this.contacts.concat(this.skidEdges))
    this.reset(sim)
    // Allow for the difference in tide between a submerged post and the
    // resting keel. Anchor the line to a fixed iron ring through every cycle.
    this.point.copy(this.eye).applyQuaternion(this.rotation).add(this.position)
    this.cable = this.point.distanceTo(anchor) + .04
  }

  reset(sim: Sim) {
    const { x, z, yaw } = this.origin
    this.water = sim.sample(x, z).surface
    this.position.set(x, this.water, z)
    this.angles.set(0, yaw, 0)
    this.rotation.setFromEuler(this.angles)
    this.load?.reset(this.rotation)
    this.pressure?.reset()
    this.previous.copy(this.position)
    this.previousRotation.copy(this.rotation)
    this.velocity.set(0, 0, 0)
    this.angular.set(0, 0, 0)
    this.grounded = false
    this.clearance = this.flotation = 1
    this.tension = 0
    this.haulRate = this.strain = this.ebb = 0
    this.restHeel = 0
  }

  /** The traveler follows one line between the offshore berth and the curb.
   * The capstan takes up slack automatically. The dog's weight remains on
   * the stern as the skiff swings square to the landing. */
  private haul(story: Story, dt: number, purchase: number) {
    const { origin, position, angles, angular } = this
    const ready = !this.grounded && this.clearance > .021 && this.flotation > .89
    const start = min(.94, story.hauled)
    const gap = min(.94, story.haul) - start
    // The hand takes up the line before the mass of the skiff follows.
    // Retain the strain through a regrip, and let it die away on the sand.
    const effort = ready && !story.secured ? purchase * clamp(gap * 24, 0, 1) : 0
    this.strain += (effort - this.strain) * min(1, dt * (effort > this.strain ? 7 : 11))
    if (!effort && this.strain < .0001) this.strain = 0
    if (ready && !story.secured) {
      // Ease off as the lead closes. This lets the skiff track a slow
      // hand without alternating between a surge and a slack line.
      // A small closing speed still lets the last eye seat completely.
      const brake = 1.65, delta = brake * dt
      let limit = .02 + 6.3 * Math.abs(gap)
      // Leave braking time before the falling tide strands the hull.
      // Allow for uneven sand and always keep the last eye within reach.
      if (this.ebb > .08) {
        const time = (this.clearance - .021) / this.ebb
        limit = min(limit, max(.02, .7 * brake * time))
      }
      let rate = this.haulRate
      if (gap > 0 && rate >= 0) {
        // A light initial nip moves even the last millimetre. As the grip
        // loads, quadratic drag limits the hull to about 2.4 metres/s.
        const pull = .04 + .96 * this.strain ** 3
        const drag = (rate / .412) ** 2
        rate = max(rate - delta, min(limit, rate + 1.45 * (pull - drag) * dt))
      } else {
        // On payout the current carries her back more slowly.
        const desired = gap < 0 ? -min(limit, .28) : 0
        rate += clamp(desired - rate, -delta, delta)
      }
      const step = rate * dt
      // A sudden hand stop lets the hull coast under the slack until
      // the current takes it back. Only trim the last slow step.
      const reached = Math.abs(rate) <= delta && step * gap >= 0 && Math.abs(step) >= Math.abs(gap)
      story.hauled = reached ? min(.94, story.haul) : clamp(start + step, 0, .94)
      this.haulRate = (story.hauled - start) / dt
      if (story.haul >= .94 && story.hauled >= .94) story.secured = true
    } else this.haulRate = 0
    // The last eye drops onto the cleat; the unused tail is no longer free.
    if (story.secured) {
      story.hauled = 1
      this.strain = this.haulRate = 0
    }
    story.towTension = this.strain
    story.towSpeed = this.haulRate
    const travel = min(story.hauled / .94, 1)
    position.x = origin.x + (5.35 - origin.x) * travel
    position.z = origin.z + (-26 - origin.z) * travel
    const yaw = origin.yaw + (-Math.PI * .5 - origin.yaw) * smoothstep(travel, 0, .96)
    const release = (1 - travel) * this.flotation
    angular.y += (18 * (yaw - angles.y) - 8 * angular.y) * dt
    angles.y += angular.y * dt
    this.tension = story.secured ? .46 : clamp(.12 + .83 * this.strain + Math.abs(this.haulRate) - .05*release, .05, 1)
  }

  step(sim: Sim, dt: number, story?: Story, purchase = 1) {
    this.previous.copy(this.position)
    this.previousRotation.copy(this.rotation)
    const { position: p, point: v, velocity: dv, angles: a, angular: da, origin: o } = this
    const phase = this.index * 3.71
    if (this.towed && story) this.haul(story, dt, purchase)
    // Keep the short-lived tow moment out of the next buoyancy solve.
    const balance = this.load?.support ?? this.rotation
    let surface = 0, lift = 0, fore = 0, starboard = 0, zi = 0, xi = 0
    let driftX = 0, driftZ = 0
    for (let i = 0; i < this.contacts.length; i++) {
      const c = this.contacts[i]
      v.copy(c).applyQuaternion(balance).add(p)
      const s = sim.sample(v.x, v.z)
      this.sampleBed[i] = s.bed
      // Shallow water ceases to support the hull. The narrower forefoot
      // releases first, pivoting the bow off the sand before the keel rises.
      const draft = .335 * o.length / 4.1 - .065 * c.z / o.length
      const support = smoothstep(s.depth, .05, draft + .075)
      // The same phase functions displace the visible water mesh.
      const crest = v.z*2.6 + v.x*.88 + sin(v.x*1.18 + v.z*.25)*.68 - sim.time*2.55
      const gust = sin(v.z*1.84 - v.x*.44 - sim.time*1.9)
      const chop = sin(crest) + .55*gust + .29*sin(crest*1.77 + gust)
      const swell = chop * .028 * smoothstep(s.depth, -.06, .59)
      const y = s.surface + swell
      const equilibrium = max(y, s.bed + draft)
      surface += y
      lift += support
      fore += equilibrium * (c.z - this.centerZ)
      starboard += equilibrium * c.x
      zi += (c.z - this.centerZ) ** 2
      xi += c.x * c.x
      driftX += s.vx
      driftZ += s.vz
    }
    const n = this.contacts.length
    surface /= n
    lift /= n
    this.flotation = lift

    if (!this.towed) {
      // A spring-damped line can pull but cannot push. Its yaw torque depends
      // on the actual direction of the tensile load at the bow chock.
      v.copy(this.eye).applyQuaternion(this.rotation).add(p).sub(this.anchor)
      const dist = v.length()
      const extension = max(0, dist - this.cable)
      this.tension = min(1, extension * 15)
      v.multiplyScalar(-min(2.5, extension * 25) / max(dist, .001))
      const slip = lift * lift
      const t = sim.time + phase
      const tx = o.x + .115 * sin(.83 * t) + clamp(driftX / n, -1, 1) * .09
      const tz = o.z + .105 * cos(.69 * t) + clamp(driftZ / n, -1, 1) * .13
      dv.x += ((6 * (tx - p.x) + v.x) * slip - (4 + 17 * (1 - lift)) * dv.x) * dt
      dv.z += ((6 * (tz - p.z) + v.z) * slip - (4 + 17 * (1 - lift)) * dv.z) * dt
      p.x += dv.x * dt
      p.z += dv.z * dt
      const turn = v.x * cos(a.y) - v.z * sin(a.y)
      const targetYaw = o.yaw + .077 * sin(.71 * t) + .028 * sin(1.4 * t)
      da.y += ((5 * (targetYaw - a.y) + .65 * turn) * lift - (3 + 14 * (1 - lift)) * da.y) * dt
      a.y += da.y * dt
    }

    // Fit the slopes of the local support plane about the keel, then let the
    // boat settle on one bilge with damped inertia. A positive pitch lowers +Z.
    const heel = this.index === 1 ? -.23 : .27
    let slope = -fore / max(.01, zi)
    if (lift < .995) {
      // Instead of balancing on one high ridge, rock about it until the
      // fore and aft supports share the load. For small angles, each sample
      // contributes bed minus rolled height plus pitch times station z.
      let lo = -.18, hi = .18
      const cr = cos(a.z), sr = sin(a.z)
      for (let j = 0; j < 8; j++) {
        let bow = -Infinity, stern = -Infinity
        const trial = (hi + lo) * .5
        for (let i = 0; i < n; i++) {
          const c = this.contacts[i]
          const threshold = this.sampleBed[i] - c.x * sr - c.y * cr + c.z * trial
          if (c.z > 0) bow = max(bow, threshold)
          else if (c.z < 0) stern = max(stern, threshold)
        }
        if (bow > stern) hi = trial
        else lo = trial
      }
      slope += ((lo + hi) * .5 - slope) * (1 - lift)
    }
    // Stern floorboards and the oars bias the load aft. The moment peaks
    // during partial support, when only the lighter bow can rise freely.
    const bowMoment = .19 * lift * (1 - lift)
    const targetPitch = clamp(slope - .006 * lift - bowMoment, -.18, .18)
    let targetRoll = clamp(starboard / max(.01, xi) + heel * (1 - lift), -.31, .31)
    const settle = this.restHeel ? 1 - smoothstep(lift, .07, .57) : 0
    targetRoll += settle * (this.restHeel - targetRoll)
    da.x += (54 * (targetPitch - a.x) - 10 * da.x) * dt
    da.z += (44 * (targetRoll - a.z) - (8 + 4 * settle) * da.z) * dt
    a.x += da.x * dt
    a.z += da.z * dt
    balance.setFromEuler(a)

    // Evaluate the lowest allowable pivot height after rotation. The seabed
    // sample is from the beginning of this 1/60 s step. Horizontal motion is
    // bounded and any residual slope error is covered by 3 mm of contact skin.
    let floor = -Infinity
    // Retain only the same pivot limits used here. The shelf can then
    // recover each gap after heave without another survey of the bed.
    const limits = lift < .999 ? this.pressure?.limits : undefined
    for (let i = 0; i < n; i++) {
      v.copy(this.contacts[i]).applyQuaternion(balance)
      const limit = this.sampleBed[i] - v.y
      floor = max(floor, limit)
      if (limits) limits[i] = limit
    }
    if (lift < .999) {
      let i = n
      let keel = -Infinity, runner = -Infinity, arm = 0, pivot = this.skidEdges[0]
      for (const edge of this.skidEdges) {
        v.copy(edge).applyQuaternion(balance)
        const limit = sim.sample(p.x + v.x, p.z + v.z).bed - v.y
        floor = max(floor, limit)
        if (limits) limits[i++] = limit
        if (!this.towed) {
          if (edge.x > -.1) {
            if (limit > keel) { keel = limit; pivot = edge }
          } else if (limit > runner) {
            runner = limit
            // Horizontal lever from the active keel edge to this foot.
            arm = ((pivot.x-edge.x)*cos(a.z) - (pivot.y-edge.y)*sin(a.z))*cos(a.x)
          }
        }
      }
      // The signed difference changes direction when the heel has gone
      // too far. Follow both bearing heights through the damped roll.
      if (arm > .2) this.restHeel = clamp(a.z + (keel-runner)/arm, .20, .53)
    }
    const surfaceRate = (surface - this.water) / dt
    this.water = surface
    if (this.towed) this.ebb = -surfaceRate
    const target = max(floor, surface)
    let acceleration = 110 * (target - p.y) + 16 * (surfaceRate * lift - dv.y) - 1.1 * this.tension * lift
    // As the ebb drains away Plover rolls off the first high spot. The
    // spring cannot hold the skiff in the air. Let gravity close the gap,
    // easing out before the returning tide starts to lift her again.
    if (this.towed && lift < .2 && surfaceRate < 0 && surface < floor) {
      const dry = (1 - smoothstep(lift, .025, .2)) * smoothstep(-surfaceRate, 0, .12)
      acceleration += dry * (-9.81 - acceleration)
    }
    dv.y += acceleration * dt
    p.y += dv.y * dt
    if (p.y < floor + .003) {
      p.y = floor + .003
      dv.y = max(0, dv.y)
    }
    this.clearance = p.y - floor
    this.grounded = this.clearance < .013
    this.pressure?.step(p, balance, this.grounded, lift, dt)
    this.load?.step(this,a,surface,dt)
    if (this.towed && story) {
      story.afloat = !this.grounded && this.clearance > .021 && lift > .89
      story.skiff.set(0,.31,0).applyQuaternion(this.rotation).add(p)
    }
  }
}

/** The traveler pulls above the waterline and to one side of the stern.
 * Resolve only the extra pitch and heel. The regular solver already owns
 * yaw, heave, the landing path and every bed contact. */
class SternLoad {
  readonly support = new Quaternion()
  private readonly pose = new Euler(0,0,0,'YXZ')
  private trim = 0
  private heel = 0
  private pitchRate = 0
  private rollRate = 0

  reset(frame?: Quaternion) {
    if (frame) this.support.copy(frame)
    this.trim = this.heel = this.pitchRate = this.rollRate = 0
  }

  step(boat: Dinghy, base: Euler, surface: number, dt: number) {
    const {position:p,previous,eye,anchor,rotation} = boat
    // The line can still be under strain when travel has stopped. Only
    // actual motion towards the landing drives this transient response.
    const pull = boat.tension * clamp((p.x-previous.x)/(2.35*dt),0,1)
    let pitch = 0, roll = 0
    if (pull > 0) {
      // Mean height between the two stops of the sliding eye. Leave local
      // chop to the line mesh. Take the moment of the pull in hull axes.
      const guide = clamp(surface+.122,anchor.y+.202,anchor.y+.88)
      const dx = anchor.x-p.x, dz = anchor.z-p.z, c = cos(base.y), s = sin(base.y)
      const x = dx*c-dz*s-eye.x, y = guide-p.y-eye.y, z = dx*s+dz*c-eye.z
      const force = pull / max(.5,Math.sqrt(x*x+y*y+z*z))
      pitch = clamp(.047*(eye.y*z-eye.z*y)*force,-.027,.027)
      roll = clamp(.145*(eye.x*y-eye.y*x)*force,-.05,.05)
    }
    // The same damped modes as the hull carry the last check of the rope
    // through a stop. Fade before a runner can bear any load on the bed.
    this.pitchRate += (54*(pitch-this.trim)-10*this.pitchRate)*dt
    this.rollRate += (44*(roll-this.heel)-8*this.rollRate)*dt
    this.trim += this.pitchRate*dt
    this.heel += this.rollRate*dt
    const free = smoothstep(boat.clearance,.07,.18)
    if (!free || (!pull && Math.abs(this.trim)+Math.abs(this.heel)
      +Math.abs(this.pitchRate)+Math.abs(this.rollRate)<1e-6)) {
      this.reset()
      rotation.copy(this.support)
    } else rotation.setFromEuler(this.pose.set(base.x+free*this.trim,base.y,base.z+free*this.heel))
  }
}
