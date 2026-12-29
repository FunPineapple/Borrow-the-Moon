import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import * as hull from '../boats/hulls'
import { landingEye } from '../boats/moorings'
import { Dinghy } from '../boats/physics'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { getShelter } from '../journey/safety'
import { BOATS } from '../layout'
import { createSim } from '../sim'
import { moonArc } from '../sky/arc'
import { advanceStory, opening, seek, stations, train } from '../story/state'
import { follow } from '../terrier/follow'
import harborCamera from './index'
import { skyClock } from './track'

/** Replay the real crossing to each turn. The ramp choice, duration and
 * the terrier’s path come from the walker and the measured tide. */
function crossing(reduced: boolean) {
  const sim = createSim(), scene = new Scene(), story = opening()
  const keeper = {
    x:0, y:1.72, z:0, yaw:0, speed:0, stride:0, raise:0, waiting:false, home:false,
    lantern:new Vector3(),
  }
  const ctx = {scene, sim, story, keeper} as unknown as Context
  const route = journey(ctx)
  const origin = BOATS[2]
  const boat = new Dinghy(origin, 2, hull, landingEye(), sim, hull.sternEye(origin.length))
  scene.userData.boats = [null, null, boat]
  const pip = follow(ctx, story)
  const views = [390/844, 9/16, 1, 16/9].map(aspect => {
    const camera = new PerspectiveCamera(44, aspect, .075, 650)
    const shot = {
      ...ctx, camera, controls:{yaw:0, pitch:0, zoom:1, reduced},
      canvas:Object.assign(new EventTarget(), {dataset:{}}),
    } as unknown as Context
    const rig = harborCamera(shot)
    return {camera, shot, rig, cuts:0}
  })
  function tick() {
    sim.step(STEP)
    advanceStory(ctx, STEP)
    route.update!(STEP)
    for (const view of views) view.rig.update!(STEP)
    boat.step(sim, STEP, story)
    pip.update(STEP)
  }
  function start(at:number) {
    assert(seek(ctx, at < 46 ? 'signal' : 'cord', tick))
    for (const {rig} of views) rig.render!(30,1)
    wait(22)
    sim.moon = .64
    wait(320)
    if (at < 46) train(story, 0, stations[1])
    else {
      assert(callPip(ctx))
      wait(48)
    }
    for (let i=0; -keeper.z<at && i<560; i++) wait(1)
    assert(-keeper.z >= at)
  }
  const mark = new Vector3(), moon = new Vector3()
  function wait(n:number) {
    for (let i=0; i<n; i++) {
      tick()
      for (const {rig} of views) rig.render!(STEP,1)
    }
  }
  const before = new Vector3(), old = new PerspectiveCamera()
  function check() {
    tick()
    for (const view of views) {
      const {rig,camera,shot} = view
      const sky = skyClock.get(camera)!
      before.copy(camera.position)
      if (reduced) {
        old.matrixWorld.copy(camera.matrixWorld)
        old.projectionMatrix.copy(camera.projectionMatrix)
      }
      rig.render!(STEP,1)
      assert(skyClock.get(camera)! >= sky, 'a retreat must not rewind the evening')
      if (reduced) {
        if (!old.matrixWorld.equals(camera.matrixWorld) || !old.projectionMatrix.equals(camera.projectionMatrix))
          view.cuts++
      } else assert(before.distanceTo(camera.position)<.17, 'camera cut during a retreat')
      for (const [point, height] of [
        [keeper,.05], [keeper,1.72], [story.pet,.05], [story.pet,.45],
        [moonArc(shot, sim.moon, moon),0],
      ] as const) {
        mark.set(point.x,point.y+height,point.z).project(camera)
        if (Math.max(Math.abs(mark.x),Math.abs(mark.y),Math.abs(mark.z)) >= 1)
          assert.fail('clipped at tick '+sim.tick+' on aspect '+camera.aspect)
      }
    }
  }
  function dispose() { for (const view of views) view.rig.dispose?.() }
  return {sim,keeper,story,start,check,dispose,views}
}

test('the approach, the interrupted tug and the run back to the cord stay visible', () => {
  for (const at of [43.8, 46, 48.36]) {
    const f = crossing(false)
    try {
      f.start(at)
      f.sim.moon = 0
      for (let i=0; i<256; i++) f.check()
      assert.equal(getShelter(f.keeper), -46)
      assert(f.keeper.y>1.6 && f.story.pet.y>1.6)
      f.sim.moon = 1
      for (let i=0; i<449; i++) f.check()
      assert.equal(getShelter(f.keeper), null)
    } finally { f.dispose() }
  }
})

test('the still camera covers the red cord and both flooded landings in two shots', () => {
  const f = crossing(true)
  try {
    f.start(46)
    f.sim.moon = 0
    for (let i=0; i<300; i++) f.check()
    assert.equal(getShelter(f.keeper), -46)
    assert(f.keeper.y>1.6 && f.story.pet.y>1.6)
    f.sim.moon = 1
    for (let i=0; i<1000 && f.keeper.z > -48.8; i++) f.check()
    assert(f.keeper.z <= -48.8 && f.keeper.z > -49)
    f.sim.moon = 0
    for (let i=0; i<300; i++) f.check()
    assert.equal(getShelter(f.keeper), -51)
    assert(f.keeper.y>1.6 && f.story.pet.y>1.6)
    assert.equal(f.story.stop,'beacon')
    for (const view of f.views) assert.equal(view.cuts,1)
  } finally { f.dispose() }
})
