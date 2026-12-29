import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import { opening } from '../story/state'
import { createSim } from '../sim'
import { REFUGES, roadX } from '../layout'
import { moonArc } from '../sky/arc'
import harborCamera from './index'

function arrive(aspect: number, reduced = false) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const sim = createSim()
  sim.moon = 1
  const story = opening()
  const ctx = {
    story, camera, sim,
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
    controls: { yaw: 0, pitch: 0, zoom: 1, reduced },
    keeper: { x: 14.685, y: 2.1, z: -68.7, home: true },
  } as unknown as Context
  const rig = harborCamera(ctx)
  function run(count: number) {
    for (let j = 0; j < count; j++) {
      sim.step(1/60)
      rig.update?.(1/60)
      rig.render?.(1/60, 1)
    }
  }
  run(600)
  rig.render?.(30,1)
  const quay = camera.position.clone()
  sim.moon = 0
  run(550)
  assert(camera.position.z > quay.z + 18)
  assert(sim.sea > 1.34)
  return { ctx, sim, story, run, camera, rig, quay, far: camera.position.clone() }
}

test('the second ebb reveals the last step before the camera revisits the pair', () => {
  for (const aspect of [390/844, 1, 16/9]) {
    const {sim, story, run, camera, rig, quay, far} = arrive(aspect)
    const z = REFUGES[REFUGES.length-1]
    const bearing = () => moonArc({camera} as Context, 1, new Vector3()).sub(camera.position).normalize()
    const high = bearing()
    sim.moon = 1
    let wet = 0
    while (sim.sample(roadX(z), z).depth >= .02 && wet < 300) {
      assert.deepEqual(camera.position, far)
      run(1)
      wet++
    }
    assert(wet > 60 && wet < 300)
    for (let i = 0; i < 430; i++) {
      const before = camera.position.clone()
      run(1)
      assert(before.distanceTo(camera.position) < .1)
      assert(high.distanceTo(bearing()) < 1e-10)
    }
    assert.deepEqual(camera.position, quay)
    story.callAt = sim.time
    run(98)
    assert(camera.position.z < quay.z - 1)
    run(140)
    sim.moon = 0
    run(540)
    assert.deepEqual(camera.position, far)
    rig.dispose?.()
  }
})

test('the second ebb leaves a manual view and a held moon alone', () => {
  const {ctx, sim, camera, rig, run, far, quay} = arrive(16/9)
  ctx.canvas.dataset.dragging = 'moon'
  sim.moon = 1
  run(450)
  assert.deepEqual(camera.position, far)
  delete ctx.canvas.dataset.dragging
  ctx.controls.zoom = 1.2
  run(450)
  assert.deepEqual(camera.position, far)
  ctx.controls.zoom = 1
  run(450)
  assert.deepEqual(camera.position, quay)
  rig.dispose?.()
})

test('reduced motion switches only after the last step clears', () => {
  const {sim, run, camera, rig, far, quay} = arrive(390/844, true)
  sim.moon = 1
  run(60)
  assert.deepEqual(camera.position, far)
  run(180)
  assert.deepEqual(camera.position, quay)
  sim.moon = 0
  run(1)
  assert.deepEqual(camera.position, far)
  rig.dispose?.()
})


function onLanding(aspect = 16/9, reduced = false) {
  const {ctx,rig,sim,camera,run,quay,far} = arrive(aspect,reduced)
  sim.moon = 1
  run(680)
  assert.deepEqual(camera.position,quay)
  return {ctx,rig,sim,camera,run,far}
}

test('the departure eases out of an earlier orbit on release and only once', () => {
  for (const aspect of [16/9,390/844]) {
    for (const reduced of [true,false]) {
      const {ctx,rig,sim,camera,run,far} = onLanding(aspect,reduced)
      const c=ctx.controls
      Object.assign(c,{yaw:-.6,pitch:.15,zoom:1.42})
      run(65)
      const pose = camera.position.clone()
      ctx.canvas.dataset.dragging='moon'
      sim.moon=0
      run(90)
      assert.deepEqual(camera.position,pose)
      assert.equal(Number(c.yaw),-.6)
      delete ctx.canvas.dataset.dragging
      run(60)
      if(!reduced)assert(c.yaw>-.6 && c.yaw<-.2)
      run(550)
      assert(c.yaw===0 && c.pitch===0 && c.zoom===1)
      assert(camera.position.distanceTo(far)<1e-7)
      const moon = moonArc(ctx,0,new Vector3()).project(camera)
      assert(Math.abs(moon.x)<1 && Math.abs(moon.y)<1)
      c.yaw=.24
      run(80)
      assert.equal(c.yaw,.24)
      rig.dispose?.()
    }
  }
})

test('a new manual adjustment takes precedence over the wide shot', () => {
  const {ctx,rig,sim,run} = onLanding()
  const c=ctx.controls
  c.yaw=.52
  run(80)
  sim.moon=0
  run(66)
  const held = c.yaw
  assert(held>0 && held<.52)
  c.zoom=1.21
  run(590)
  assert.equal(c.yaw,held)
  assert.equal(c.zoom,1.21)
  ctx.canvas.dispatchEvent(new Event('center-view'))
  run(360)
  assert.equal(ctx.canvas.dataset.follow,'off')
  c.pitch=.155
  run(90)
  assert.equal(c.pitch,.155)
  ctx.canvas.dispatchEvent(new Event('follow-view'))
  run(360)
  assert.equal(ctx.canvas.dataset.follow,'on')
  assert.equal(c.pitch,0)
  rig.dispose?.()
})

test('a slow render or chapter skip cannot extend the threshold pause', () => {
  const {rig,sim,camera,far}=onLanding()
  sim.moon=0
  function forward(hz:number) {
    const sample:number[]=[]
    for(let j=1;j<=9*hz;j++) {
      rig.render?.(1/hz,1)
      if(j%hz===0)sample.push(camera.position.z)
    }
    assert(camera.position.distanceTo(far)<1e-8)
    sim.moon=1
    rig.render?.(10,1)
    sim.moon=0
    return sample
  }
  const target=forward(60)
  for(const h of [10,15,30,1]) {
    const values=forward(h)
    values.forEach((z,i)=>assert(Math.abs(z-target[i])<1e-7))
  }
  rig.render?.(9,1)
  assert(camera.position.distanceTo(far)<1e-8)
  rig.dispose?.()
})

test('leave the first two treads readable before pulling out to sea', () => {
  for (const aspect of [360/950,390/844,1,16/9]) {
    const {rig,sim,camera,far,run}=onLanding(aspect)
    // The same 55 cm measure beside Pip on the second tread.
    const height=()=>new Vector3(14.02,2.96,-69.5).project(camera).y
      - new Vector3(14.02,2.41,-69.5).project(camera).y
    const start=height(), previous=camera.position.clone()
    sim.moon=0
    for(let i=1;i<=540;i++) {
      run(1)
      if(i===345)assert(height()>.40*start,'lost the first steps at '+aspect)
      assert(previous.distanceTo(camera.position)<.15,'abrupt departure at '+aspect)
      previous.copy(camera.position)
    }
    assert(camera.position.distanceTo(far)<1e-8)
    rig.dispose?.()
  }
})
