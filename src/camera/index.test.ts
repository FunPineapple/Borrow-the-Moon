import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import harborCamera from './index'
import { roadX, roadY } from '../layout'
import { moonArc, moonSize } from '../sky/arc'
import { opening, bellPoint, stations as optics } from '../story/state'
import { peg } from '../story/cord'
import { WHEEL_X, WHEEL_Y, WHEEL_Z } from '../street/gatePose'

function setup(aspect: number) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const canvas = Object.assign(new EventTarget(), { dataset: {} })
  const ctx = {
    camera, canvas, controls: { yaw: 0, pitch: 0, zoom: 1 }, keeper: { z: 0 },
  } as unknown as Context
  const rig = harborCamera(ctx)
  const position = () => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements]
  const update = (dt = 10) => rig.render?.(dt, 1)
  return { ctx, camera, position, update, rig }
}

test('the wheel, lighthouse and destination stay in frame on the keeper’s route', () => {
  for (const aspect of [.39, .42, 390/844, .58, .75, .92, 1, 1.2, 4/3, 16/9, 21/9]) {
    const { ctx, camera, update } = setup(aspect)
    for (const z of [0, -4, -7, -11, -32, -51, -68.7]) {
      ctx.keeper.z = z
      update()
      for (const v of [new Vector3(5.45, 1.92, -7), new Vector3(43, 20, -80), new Vector3(14, 6, -70)]) {
        v.project(camera)
        assert(Math.abs(v.x) < .98 && Math.abs(v.y) < .98 && Math.abs(v.z) < 1,
          'clipped landmark at ' + aspect + ', keeper z = ' + z)
      }
    }
  }
})

test('drag holds the view and one center command restores the exact initial camera', () => {
  const { ctx, position, update, rig } = setup(16/9)
  const start = position()
  ctx.keeper.z = -7
  ctx.canvas.dataset.dragging = 'moon'
  update()
  assert.deepEqual(position(), start)
  delete ctx.canvas.dataset.dragging
  update()
  assert.notDeepEqual(position(), start)
  Object.assign(ctx.controls, { yaw: .6, zoom: 1.41, pitch: -.08 })
  update()
  const fromOrbit = position()
  Object.assign(ctx.controls, { yaw: 0, zoom: 1, pitch: 0 })
  ctx.canvas.dispatchEvent(new Event('center-view'))
  update(.38)
  assert.notDeepEqual(position(), fromOrbit)
  assert.notDeepEqual(position(), start)
  update(.5)
  assert.deepEqual(position(), start)
  ctx.keeper.z = -65
  update()
  assert.deepEqual(position(), start)
  rig.reset?.()
  update()
  assert.notDeepEqual(position(), start)
  ctx.controls.reduced = true
  update()
  assert.deepEqual(position(), start)
})

test('orbit stays above water and frames the first hull and reverse side of the gate', () => {
  for (const aspect of [390/844, 16/9]) {
    const { ctx, camera, update } = setup(aspect)
    for (let i = -60; i <= 60; ++i) {
      ctx.controls.yaw = i / 100
      update()
      const v = camera.position
      assert(v.y >= 3 && v.length() < 23 && Number.isFinite(camera.rotation.y))
      if (i === -60) {
        const keel = new Vector3(-4.4, .1, -5.1).project(camera)
        assert(Math.abs(keel.x) < .7 && Math.abs(keel.y) < .8)
      }
      if (i === 60) {
        const gate = new Vector3(5.45, 1.92, -7).project(camera)
        assert(v.z < -7 && Math.abs(gate.x) < .8 && Math.abs(gate.y) < .8)
      }
    }
  }
})

function crossing(aspect: number) {
  const frame = setup(aspect)
  const {ctx, camera, update} = frame
  const story = ctx.story = opening()
  Object.assign(ctx, {sim:{sea:-.94,moon:1}})
  function at(z: number, dt = 30) {
    Object.assign(ctx.keeper, {x:roadX(z), y:roadY(z), z, home:z===-68.7})
    update(dt)
  }
  function inside(point: Vector3) {
    const p = point.clone().project(camera)
    assert(Math.abs(p.x)<.98 && Math.abs(p.y)<.98 && Math.abs(p.z)<1,
      'clipped ' + point.toArray() + ' at aspect ' + aspect + ', keeper z ' + ctx.keeper.z + ' → ' + p.toArray())
  }
  return {...frame, story, at, inside}
}

test('crossing follows the keeper, shows the whole haul and both optical paths, and holds on the house', () => {
  for (const aspect of [.39, 390/844, .65, .9, 1, 1.2, 4/3, 16/9, 21/9]) {
    const {ctx, story, at, inside, camera, update} = crossing(aspect)
    at(-7.28)
    inside(new Vector3(5.45, 1.92, -7))
    story.stop = 'skiff'
    at(-26)
    for (const x of [-2.05, 0, 5.35, 7.35]) inside(new Vector3(x,.02,-26.3))
    inside(new Vector3(11.4,3.5,-26))
    for (const i of [0,1]) {
      story.stop = i ? 'beacon' : 'signal'
      at(optics[i].z)
      inside(optics[i])
      inside(optics[i+1])
      const a = optics[i].clone().project(camera)
      const b = optics[i+1].clone().project(camera)
      assert(b.x-a.x>.39 && b.y-a.y>.12, 'optics must lead up and right at aspect '+aspect)
    }
    story.stop = 'bell'
    at(-61)
    inside(bellPoint)
    inside(new Vector3(14.48,6.85,-78.85))
    story.stop = null
    at(-68.7)
    const close = camera.position.clone()
    update(5)
    assert.deepEqual(camera.position, close)
    ctx.sim.moon = 0
    update(1)
    assert(camera.position.z > close.z && camera.position.z < close.z + 2)
    update(10)
    assert(camera.position.z > close.z + 18)
    inside(new Vector3(14.48,6.85,-78.85))
    inside(new Vector3(ctx.keeper.x,ctx.keeper.y,-68.7))
  }
})

test('the doorway holds through the first ebb and an early wheel grab freezes the glide', () => {
  for (const aspect of [390/844, 1, 16/9]) {
    const {ctx, at, position, camera, update, inside} = crossing(aspect)
    const initial=position()
    for(let i=0;i<=130;i++)at(-i/40,1/60)
    assert.deepEqual(position(),initial)
    for(let i=131;i<=236;i++)at(-i/40,1/60)
    const middle=position()
    assert.notDeepEqual(initial,middle)
    ctx.canvas.dataset.dragging='gate'
    at(-7.28,4)
    assert.deepEqual(position(),middle)
    delete ctx.canvas.dataset.dragging
    function settle(frames:number) {
      for(let i=0;i<frames;i++) {
        const last=camera.position.clone()
        update(1/60)
        assert(last.distanceTo(camera.position)<.27,'jump on the first dolly')
        inside(new Vector3(5.45,1.92,-7))
      }
    }
    settle(20)
    ctx.canvas.dispatchEvent(new Event('center-view'))
    settle(84)
    assert.deepEqual(position(),initial)
    ctx.canvas.dispatchEvent(new Event('follow-view'))
    settle(180)
    assert(camera.position.z < 5.3)
  }
})

test('moon and wheel regrabs hold the lens and the inlet stays open above the jet', () => {
  for (const [w,h] of [[320,568], [390,844], [900,900], [1280,720]]) {
    const { ctx, camera, at, update, position, inside, rig } = crossing(w/h)
    at(-4.8)
    for (const tool of ['moon','gate','gate']) {
      const before = position()
      ctx.canvas.dataset.dragging = tool
      at(-7.28, .25)
      assert.ok(position().every((x,i) => x === before[i]), tool+' moved while held')
      delete ctx.canvas.dataset.dragging
      update(1/60)
      assert.ok(position().some((x,i) => x !== before[i]), tool+' failed to resume')
    }
    at(-7.28)
    // Follow three metres of surface between the lamp and the left jamb.
    const far = new Vector3(3.5,1.04,-11.5).project(camera)
    const near = new Vector3(3.5,1.04,-8.5).project(camera)
    assert((far.y-near.y)*h/2 > .074*Math.min(w,h), 'foreshortened inlet at '+w+'×'+h)
    for (const side of [-1,1]) {
      inside(new Vector3(WHEEL_X+side*.54,WHEEL_Y,WHEEL_Z+.28))
      inside(new Vector3(WHEEL_X+side*.68,-.94,-5.75))
    }
    for (const phase of [0,.5,1]) {
      const p = moonArc(ctx, phase, new Vector3()).applyMatrix4(camera.matrixWorldInverse)
      const r = moonSize(ctx)*h*camera.projectionMatrix.elements[5]/(-2*p.z)
      p.applyMatrix4(camera.projectionMatrix)
      assert(Math.min(w*(1-Math.abs(p.x)),h*(1-Math.abs(p.y)))/2 > r+8)
    }
    rig.dispose?.()
  }
})

test('the beacon can be seen going dark from the first signal in landscape and portrait',()=>{
  for (const aspect of [.38,390/844,.53,.72,.9,1,1.1,1.15,1.25,1.4,1.53,16/9,21/9]) {
    const {story,ctx,at,inside,camera}=crossing(aspect)
    story.secured=story.rescued=true
    at(-28)
    for(let j=0;j<=330;j++){
      const s=Math.min(36,28+j*.035)
      at(-s,1/60)
      if(s<34.45) continue
      inside(optics[2])
      inside(optics[0])
      const p=optics[2].clone().project(camera)
      assert(p.x<.937&&p.y<.925,'headland too close to edge at '+aspect+' / '+s+' / '+p.toArray())
    }
    ctx.controls.reduced=true
    at(-36)
    inside(optics[2])
  }
})

test('all world handles freeze the whole lens, center holds the pier and follow rejoins the keeper', () => {
  const {ctx, position, at, update, camera} = crossing(16/9)
  const opening = position()
  for (const [name,z] of [['gate',-7.28],['moon',-26],['story',-36]] as const) {
    const previous = position()
    ctx.canvas.dataset.dragging = name
    Object.assign(ctx.controls, {yaw:.4,pitch:.12,zoom:1.3})
    at(z)
    assert.deepEqual(position(), previous)
    delete ctx.canvas.dataset.dragging
    Object.assign(ctx.controls, {yaw:0,pitch:0,zoom:1})
    update(30)
    assert.notDeepEqual(position(), previous)
  }
  const signal = position()
  at(-34)
  assert.deepEqual(position(),signal)
  ctx.canvas.dispatchEvent(new Event('center-view'))
  assert.equal(ctx.canvas.dataset.follow,'off')
  let previous = camera.position.clone()
  for (let i=0; i<300; ++i) {
    update(1/60)
    assert(previous.distanceTo(camera.position)<.5)
    previous.copy(camera.position)
  }
  assert.deepEqual(position(), opening)
  ctx.canvas.dispatchEvent(new Event('follow-view'))
  assert.equal(ctx.canvas.dataset.follow,'on')
  update(30)
  assert.deepEqual(position(), signal)
})

test('the dog and keeper fit from the refuge through the greeting, and water never crosses the close camera', () => {
  for (const aspect of [.39,390/844,.88,1,4/3,16/9,21/9]) {
    const {ctx, story, at, update, inside, camera} = crossing(aspect)
    at(-26)
    story.secured = true
    for (let i=0; i<=30; ++i) {
      const descent = i/30
      ctx.keeper.x = 11.4 - descent*2.15
      ctx.sim.sea = .065 - descent*.78
      update(i ? .055 : 10)
      inside(new Vector3(ctx.keeper.x,3.53-descent*1.32,-26))
      inside(new Vector3(6.65,.12,-26))
    }
    story.rescued = true
    update(3)
    assert(camera.position.z < -22)
    inside(new Vector3(8.54,.35,-26))
    inside(new Vector3(9.25,1.95,-26))
    ctx.controls.pitch = .22
    ctx.sim.moon = 0
    ctx.sim.sea = 1.46
    ctx.keeper.x = 11.4
    for (let i=0; i<=120; ++i) {
      ctx.controls.yaw = -.6+i*.01
      update(1/60)
      assert(camera.position.y >= ctx.sim.sea + .36)
    }
    ctx.controls.yaw = 0
    update(10)
    assert(camera.position.z > -20)
  }
})

test('the last three steps keep the cord, Pip and its lamp in the frame', () => {
  for (const aspect of [.39,390/844,.58,.75,1,1.2,4/3,16/9,2,21/9]) {
    for(const fixed of [false,true]){
      const {ctx,story,at,inside,camera,position}=crossing(aspect)
      ctx.controls.reduced=fixed
      story.rescued=story.secured=story.lit[0]=true
      at(-36)
      const before=position()
      at(-44)
      if(fixed)assert.deepEqual(position(),before)
      at(-46)
      assert.notDeepEqual(position(),before)
      inside(peg)
      const foot=new Vector3(peg.x+.189,roadY(-46),peg.z+.70)
      const crown=foot.clone().add(new Vector3(0,.55,0))
      inside(foot)
      inside(crown)
      inside(new Vector3(roadX(-46),roadY(-46)+1.72,-46))
      for(const z of [-46.06,-48.28])inside(new Vector3(roadX(z)-1.32,roadY(z)+.986,z))
      const screenHeight=.5*(crown.project(camera).y-foot.project(camera).y)
      assert(screenHeight>.05,`Pip too small in ${aspect}`)
      const atLine=position()
      at(-47.8)
      if(fixed)assert.deepEqual(position(),atLine)
    }
  }
})

test('reduced motion uses still shots between the stops and leaves the controls visible', () => {
  const {ctx, at, position, inside} = crossing(390/844)
  ctx.controls.reduced = true
  at(-26)
  const landing = position()
  at(-34)
  assert.deepEqual(position(), landing)
  at(-36)
  assert.notDeepEqual(position(), landing)
  inside(optics[0])
  inside(optics[1])
})

test('travelling and orbiting stay clear of the end of the pier and the bell frame', () => {
  for (const aspect of [390/844,1,16/9]) {
    const {camera, ctx, story, at, rig} = crossing(aspect)
    story.rescued = story.secured = true
    for (let i=0; i<=120; ++i) {
      ctx.controls.yaw = -.6 + i*.01
      ctx.controls.pitch = .22
      for (let z=-57; z>=-68.8; z-=.2) {
        at(z)
        const p = camera.position
        assert(p.z>=-63.2)
        if (Math.abs(p.z-bellPoint.z)<.55 && Math.abs(p.x-bellPoint.x)<1) {
          assert(p.y>4.65)
        }
      }
      ctx.keeper.z = 0
      rig.reset?.()
    }
  }
})
