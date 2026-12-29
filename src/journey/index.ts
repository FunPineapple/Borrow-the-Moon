import { MathUtils } from 'three'
import type { Context, Stop, Story, System } from '../api'
import { GREETING } from '../story/state'
import { COURT, REFUGES, refugeHalf, refugeX, roadX } from '../layout'
import { handwheels } from '../street/gatePose'
import { routeWater, setShelter } from './safety'

const HOME = -68.7
const QUAY = -61
// One boot beyond the lip so the raised lamp lights the inside face.
const WATCH = COURT.near - .28
const CENTER = (COURT.near + COURT.far) / 2
const TWO_PI = 2 * Math.PI
const GAIT = 1.48
const WALK = 1.68
const BRISK = 2.19
const CALL_SECONDS = 7.8
const CROSS_DEPTH = .035
const HALT_DEPTH = .11
const SITES = [0, ...REFUGES, QUAY]
// Each chapter is at a refuge. A player can tend the line or the light
// from that landing even if the water has covered the centre of the road.
const CHAPTERS: ReadonlyArray<{
  name: Stop, z: number, pause: number, done: (story: Story) => boolean
}> = [
  { name: 'skiff', z: -26, pause: GREETING, done: s => s.rescued },
  { name: 'signal', z: -36, pause: .65, done: s => s.lit[0] },
  { name: 'beacon', z: -51, pause: .75, done: s => s.beacon >= .99 },
  { name: 'bell', z: QUAY, pause: .75, done: s => s.bell >= 1 },
]

function heading(z: number) {
  return Math.atan2(roadX(z + .24) - roadX(z - .24), .48)
}

function closest(z: number, limit: number) {
  let stop = SITES[0]
  for (const s of SITES) {
    if (s >= limit && Math.abs(s - z) < Math.abs(stop - z)) stop = s
  }
  return stop
}

/** A keeper follows the high points of the causeway. On a flood alarm they
 * finish the run to shelter even if the player changes their mind halfway.
 * Crossing the court is a separate decision, driven by the actual water
 * over the lowest stone. The sluice handle is never a permission flag. */
export default function journey(ctx: Context): System {
  const { keeper: k, sim, story } = ctx
  type Phase = 'threshold' | 'walk' | 'watch' | 'chapter' | 'escape' | 'refuge' | 'return' | 'home'
  let phase: Phase = 'threshold'
  let shelter = 0, elapsed = 0, pace = 0
  let chapter = 0, pause = 0
  let heard = story?.callAt, briskAt = -Infinity

  function arrive(z: number) {
    const here = CHAPTERS[chapter]
    if (!story || !here || z !== here.z) return false
    story.stop = here.name
    return true
  }

  function enter(next: Phase) {
    elapsed = 0
    phase = next
    briskAt = -Infinity
    setShelter(k, next === 'escape' || next === 'refuge' || next === 'return' ? shelter : null)
  }
  function reset() {
    enter('threshold')
    shelter = pace = 0
    chapter = pause = 0
    heard = story?.callAt
    if (story) story.stop = null
    k.x = roadX(0)
    k.y = sim.sample(k.x, 0).bed
    k.z = k.stride = k.raise = k.speed = 0
    k.home = k.waiting = false
    k.yaw = heading(0)
  }
  reset()

  function update(dt: number) {
    elapsed += dt
    const x0 = k.x, z0 = k.z
    let yaw = heading(z0)
    let lift = 0
    const here = CHAPTERS[chapter]
    if (story && here && story.stop === here.name && here.done(story)) {
      // The action is complete. Take a beat to greet the terrier or see
      // the light answer, unless the tide calls for immediate movement.
      story.stop = null
      pause = here.pause
      ++chapter
    }
    // This low release cord can be sent ahead to while walking. Stop at
    // its actual refuge if Pip still needs a call. The flood alarm takes
    // priority over the wait and progress survives a trip up the steps.
    const needsPip = story && story.lit[0] && story.pipLine < 1
    const destination = needsPip ? -46 : story ? CHAPTERS[chapter]?.z ?? HOME : HOME

    // The rising moon gives a destination for the ebb. Actual water levels
    // must also clear each section before he commits to walking it.
    const { target, low, clear, alarm } = routeWater(sim)
    // Only a call heard in mid-stride on clear road affects the pace.
    // A greeting at a landing must not be saved for the next leg.
    if (story && story.callAt !== heard) {
      heard = story.callAt
      if (phase === 'walk' && clear && k.speed > .05 && z0 < -14 && z0 > -60) briskAt = heard
    }
    if ((phase === 'walk' || phase === 'watch' || phase === 'chapter' || phase === 'return') &&
        alarm && z0 > QUAY) {
      shelter = closest(z0, destination)
      pause = 0
      enter('escape')
    }

    function lookLeft(state: Story) {
      if (state.stop === 'skiff') {
        // Track the skiff, then bring the flame down as the dog steps off.
        const pet = state.pet
        const bearing = Math.atan2(k.x - pet.x, k.z - pet.z)
        yaw = Math.max(1.05, Math.min(1.88, bearing))
        lift = state.secured ? .14 : .76 + .18 * Math.sin(elapsed * 1.8)
      } else {
        const lamp = state.stop === 'signal' || state.stop === 'beacon'
        yaw = lamp ? 1.28 : 1.15
        lift = lamp ? 1 : .62
      }
    }

    // Follow the centreline at a speed in metres/second, including bends.
    // A raised pull-out has its own transverse ramp at the same z.
    function move(goal: number, speed: number, side = false) {
      const dx = (side ? refugeX(goal) : roadX(goal)) - k.x
      const dz = goal - k.z
      const onRamp = side && Math.abs(dz) < refugeHalf(goal) - .16
      const travel = (onRamp ? 2.1 : speed) * dt
      if (onRamp) {
        // Turn diagonally onto the ramp as soon as both boots fit.
        const distance = Math.hypot(dx, dz)
        yaw = Math.atan2(-dx, -dz)
        if (distance <= travel) {
          k.x = refugeX(goal)
          k.z = goal
        } else {
          k.x += travel * dx / distance
          k.z += travel * dz / distance
        }
      } else if (dz !== 0) {
        yaw = heading(k.z) + (dz > 0 ? Math.PI : 0)
        const step = Math.sign(dz) * travel * Math.abs(Math.cos(yaw))
        k.z = Math.abs(step) >= Math.abs(dz) ? goal : k.z + step
        k.x = roadX(k.z)
      } else if (dx !== 0) {
        yaw = -Math.sign(dx) * Math.PI / 2
        k.x += Math.sign(dx) * Math.min(Math.abs(dx), travel)
      }
      return k.z === goal && k.x === (side ? refugeX(goal) : roadX(goal))
    }

    // A grip holds the lens on the brass. Wait on the near lip even
    // after the lantern lowers. If caught mid-stride, ease to rest at
    // the usual braking rate, still checking every stone and flood alarm.
    const gripping = z0 <= WATCH && z0 > CHAPTERS[0].z && handwheels.get(ctx)?.held
    switch (phase) {
      case 'threshold': {
        // He notices the first movement of the tide and looks out to sea.
        const attention = Math.min(1, Math.max(0, sim.sea - target)) *
          Math.min(1, Math.max(0, (sim.sea - .72) * 2))
        lift = .19 * attention
        yaw += .32 * attention
        if (low && sim.sea < .72) enter('walk')
        break
      }
      case 'walk': {
        const goal = k.z > WATCH ? WATCH : destination
        const remaining = k.z - goal
        // Pick up the pace over half a second. Ease back on the climb to
        // the quay and retain the same stopping distance at every task.
        const age = sim.time - briskAt
        const response = age < CALL_SECONDS
          ? (1 - MathUtils.smoothstep(age, 1.8, CALL_SECONDS)) * MathUtils.smoothstep(z0, -60, -58)
          : 0
        const speed = Math.min(WALK + (BRISK - WALK) * response, Math.sqrt(5 * remaining))
        pace = gripping ? Math.max(0, pace - 2.5 * dt) : Math.min(speed, pace + (pace < WALK ? 3 : 1.02) * dt)
        const next = k.z - .32
        if (sim.sample(roadX(next), next).depth > HALT_DEPTH) {
          shelter = closest(z0, destination)
          enter('escape')
        } else if (move(goal, pace)) {
          pace = 0
          if (goal === HOME) {
            k.home = true
            enter('home')
          } else if (needsPip) enter('chapter')
          else enter(arrive(goal) ? 'chapter' : 'watch')
        }
        break
      }
      case 'watch': {
        const depth = sim.sample(roadX(CENTER), CENTER).depth
        if (depth > CROSS_DEPTH) {
          yaw = -.55
          lift = 1
        }
        if (elapsed > .49 && depth <= CROSS_DEPTH && clear && !gripping) enter('walk')
        break
      }
      case 'chapter': {
        if (story?.stop) lookLeft(story)
        else if (needsPip && k.z === -46) {
          yaw = 1.42
          lift = .19
        }
        else if (pause > 0) {
          const answered = CHAPTERS[chapter - 1]
          const turn = Math.min(1, pause * 3 / answered.pause)
          if (answered.name === 'skiff') {
            yaw += (Math.PI / 2 - yaw) * turn
            lift = .1 * turn
          } else {
            yaw += (1.18 - yaw) * turn
            lift = turn * (answered.name === 'bell' ? .8 : 1)
          }
          pause -= dt
        } else enter('walk')
        break
      }
      case 'escape':
        lift = .6
        pace = Math.min(4.5, pace + 9 * dt)
        if (move(shelter, pace, shelter !== 0 && shelter !== QUAY)) {
          pace = 0
          const atStop = arrive(shelter)
          if (shelter === QUAY) enter(atStop ? 'chapter' : 'walk')
          else enter('refuge')
        }
        break
      case 'refuge':
        lift = .23 + .32 * Math.exp(-elapsed * .45)
        yaw += .45
        if (story?.stop) lookLeft(story)
        if (elapsed > .45 && clear) enter('return')
        break
      case 'return':
        if (move(shelter, 1.38)) enter(story?.stop ? 'chapter' : 'walk')
        break
      case 'home':
        // Turn from the curved apron to the window at the top of the steps.
        yaw = 0
        lift = .45 + .55 * Math.exp(-Math.max(0, elapsed - 2))
        break
    }

    const distance = Math.hypot(k.z - z0, k.x - x0)
    k.y = sim.sample(k.x, k.z).bed
    k.speed = distance / dt
    k.stride += distance * TWO_PI / GAIT
    const turn = Math.atan2(Math.sin(yaw - k.yaw), Math.cos(yaw - k.yaw))
    k.yaw += turn * (1 - Math.exp(-(phase === 'escape' ? 14 : 6) * dt))
    k.raise += (lift - k.raise) * (1 - Math.exp(-3.2 * dt))
    k.waiting = phase === 'watch' && lift === 1
  }
  return { update, reset }
}
