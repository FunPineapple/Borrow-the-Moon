import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { DataTexture, Group, Mesh, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { moonArc, moonSize } from './arc'
import harborCamera from '../camera'
import village from '../village'
import { addDoor } from '../terrain/door'
import { createSim } from '../sim'

test('the full moon remains reachable on the arc, at the gate and on the way home', () => {
  for (const aspect of [.39, 390/844, 9/16, .8, 1, 4/3, 16/9, 2, 21/9, 3, 32/9]) {
    const camera = new PerspectiveCamera(44, aspect, .075, 650)
    const canvas = Object.assign(new EventTarget(), { dataset: {} })
    const ctx = {
      canvas, camera, controls: {yaw:0,pitch:0,zoom:1}, keeper:{z:0},
    } as unknown as Context
    const rig = harborCamera(ctx)
    for (const z of [0,-7,-65]) {
      ctx.keeper.z = z
      rig.render?.(20,1)
      let previous = new Vector3(-1,-1,0)
      for (let j=0; j<=60; ++j) {
        const center = moonArc(ctx, j / 60, new Vector3())
        const projected = center.clone().project(camera)
        const depth = -center.applyMatrix4(camera.matrixWorldInverse).z
        const radius = moonSize(ctx) * camera.projectionMatrix.elements[5] / depth
        const pose = 'aspect ' + aspect + ', z ' + z + ', arc tick ' + j
        assert.ok(Math.abs(projected.x) + radius / aspect < 1, 'horizontal clipping at ' + pose)
        assert.ok(Math.abs(projected.y) + radius < 1, 'vertical clipping at ' + pose)
        assert.ok(projected.x > previous.x && projected.y > previous.y, 'arc should rise at ' + pose)
        previous = projected
      }
    }
    rig.dispose?.()
  }
})

test('the moon holds its sky bearing across the rescue, greeting, orbit and flood', () => {
  for (const aspect of [390/844, 1, 16/9, 21/9]) {
    const camera = new PerspectiveCamera(44, aspect, .075, 650)
    const ctx = {
      canvas:Object.assign(new EventTarget(), {dataset:{}}),
      camera, controls:{yaw:0,pitch:0,zoom:1},
      keeper:{z:-26,x:9.25,home:false}, story:{secured:false,rescued:false,callAt:-100},
      sim:{time:0,moon:1,sea:-.94},
    } as unknown as Context
    const rig = harborCamera(ctx)
    function frame(dt = 30) {
      ctx.sim.time += dt
      rig.update?.(dt)
      rig.render?.(dt,1)
      const arc = [0,.35,.72,1].map(t => moonArc(ctx,t,new Vector3()))
      const x = arc[3].clone().project(camera).x
      const depth = -arc[3].clone().applyMatrix4(camera.matrixWorldInverse).z
      const radius = moonSize(ctx) * camera.projectionMatrix.elements[0] / depth
      return {x, radius, sky:arc.map(p => p.sub(camera.position).normalize())}
    }
    function fixed(a: ReturnType<typeof frame>, b: ReturnType<typeof frame>) {
      for (let i=0; i<a.sky.length; i++) {
        assert(a.sky[i].distanceTo(b.sky[i]) < 1e-10, 'lens motion changed the lunar bearing')
      }
    }
    const boat = frame()
    ctx.story!.secured = true
    ctx.sim.sea = 1.46
    ctx.keeper.x = 11.4
    const rope = frame()
    fixed(boat,rope)
    // Preserve parallax on approach while keeping the old target within
    // reach. The angle of view can vary from a phone to an ultrawide.
    const travel = Math.abs(rope.x-boat.x) / rope.radius
    assert(travel > .1 && travel < 1, 'moon fixed to screen or moved out of reach at ' + aspect)
    ctx.story!.rescued = true
    ctx.sim.sea = -.94
    ctx.keeper.x = 9.25
    fixed(boat,frame())
    Object.assign(ctx.controls,{yaw:.23,pitch:.16,zoom:1.32})
    fixed(boat,frame())
    Object.assign(ctx.controls,{yaw:0,pitch:0,zoom:1})
    Object.assign(ctx.keeper,{home:true,z:-68.7})
    const quay = frame()
    ctx.story!.callAt = ctx.sim.time
    fixed(quay,frame(1.6))
    fixed(quay,frame(3))
    ctx.sim.moon = 0
    for (let tick=0; tick<90; tick++) fixed(quay,frame(.1))
    rig.dispose?.()
  }
})

test('the full arc stays on screen through both close-ups and the final flood', () => {
  for (const aspect of [.39,390/844,.72,.85,1,1.15,1.25,4/3,1.4,16/9,2,21/9,3]) {
    const camera = new PerspectiveCamera(44, aspect, .075, 650)
    const ctx = {
      canvas:Object.assign(new EventTarget(), {dataset:{}}),
      camera, controls:{yaw:0,pitch:0,zoom:1},
      keeper:{z:0,x:9.25}, story:{secured:false,rescued:false,callAt:-100},
      sim:{time:0,moon:1,sea:-.94},
    } as unknown as Context
    const rig = harborCamera(ctx)
    function advance(delta: number) {
      ctx.sim.time += delta
      rig.update?.(delta)
      rig.render?.(delta,1)
      let previous = new Vector3(-1,-1,0)
      for (let j=0; j<=10; ++j) {
        const v = moonArc(ctx,j/10,new Vector3())
        const center = v.clone().project(camera)
        const depth = -v.applyMatrix4(camera.matrixWorldInverse).z
        const r = moonSize(ctx) * camera.projectionMatrix.elements[5] / depth
        assert(Math.abs(center.x)+r/aspect<1 && Math.abs(center.y)+r<1,
          'clipped moon at ' + aspect + ', z=' + ctx.keeper.z + ', arc=' + j)
        assert(center.x>previous.x && center.y>previous.y, 'moon must move up and right')
        previous = center
      }
    }
    for (let step=0; step<=138; ++step) {
      ctx.keeper.z = -Math.min(step*.5,68.7)
      ctx.story!.secured = step>=52
      ctx.story!.rescued = step>52
      ctx.keeper.home = step===138
      advance(30)
    }
    ctx.story!.callAt = ctx.sim.time
    for (let tick=0; tick<40; ++tick) advance(.1)
    ctx.sim.moon = 0
    for (let tick=0; tick<45; ++tick) advance(.2)
    rig.dispose?.()
  }
})

test('the moon clears the actual village skyline at the second beacon and home greeting', () => {
  const scene = new Scene()
  const camera = new PerspectiveCamera(44,1,.075,650)
  const ctx = {
    scene, camera, quality:'low', canvas:Object.assign(new EventTarget(), {dataset:{}}),
    controls:{yaw:0,pitch:0,zoom:1,reduced:false},
    keeper:{z:-51,home:false}, story:{callAt:-100}, sim:{time:0,moon:1,sea:1.46},
  } as unknown as Context
  const town = village(ctx)
  scene.updateMatrixWorld(true)
  const houses: Mesh[] = []
  scene.traverse(o => {
    if (o instanceof Mesh && !o.material.transparent) houses.push(o)
  })
  assert(houses.length>0)
  const ray = new Raycaster()
  function check(t: number) {
    // Aim halfway down from the disc centre to its lower edge. A projected
    // centre can still be inside the viewport but buried behind a chimney.
    const direction = moonArc(ctx,t,new Vector3())
      .addScaledVector(new Vector3(0,1,0).applyQuaternion(camera.quaternion), -.5*moonSize(ctx))
      .sub(camera.position).normalize()
    ray.set(camera.position,direction)
    const hit = ray.intersectObjects(houses,false)[0]
    assert(!hit, 'moon obscured at ' + camera.aspect + ', z=' + ctx.keeper.z + ', arc=' + t)
  }
  for (const aspect of [390/844,.8,1,1.15,4/3,16/9,844/390]) {
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    Object.assign(ctx.keeper,{z:-51,home:false})
    const rig = harborCamera(ctx)
    rig.render?.(30,1)
    check(0)
    check(1)
    Object.assign(ctx.keeper,{z:-68.7,home:true})
    ctx.sim.time += 10
    rig.update?.(1/60)
    rig.render?.(30,1)
    ctx.story!.callAt = ctx.sim.time
    ctx.sim.time += 1.6
    rig.render?.(1.6,1)
    assert(camera.position.z < -64)
    check(.2)
    check(.6)
    check(1)
    rig.dispose?.()
  }
  town.dispose?.()
})

test('the opening moon clears the net loft on ultrawide screens', () => {
  for (const quality of ['low','high'] as const) {
    const door = new Group(), grit = new DataTexture(), ray = new Raycaster()
    addDoor({quality, sim:createSim()}, door, grit)
    door.updateMatrixWorld(true)
    const beams: Mesh[] = []
    door.traverseVisible(o => {
      if (o instanceof Mesh && !o.material.transparent) beams.push(o)
    })
    assert(beams.length > 0)
    for (const aspect of [21/9, 3440/1440, 32/9]) {
      const camera = new PerspectiveCamera(44,aspect,.075,650)
      const ctx = {
        canvas:Object.assign(new EventTarget(),{dataset:{}}), camera,
        controls:{yaw:0,pitch:0,zoom:1}, keeper:{z:0},
      } as unknown as Context
      const rig = harborCamera(ctx)
      rig.render?.(20,1)
      // The closest approach is the west limb on the first frame.
      // Trace its outline with a small margin for oblique projection.
      const centre = moonArc(ctx,0,new Vector3()).sub(camera.position)
      for (let i=-8; i<=8; i++) {
        const a = i*Math.PI/16
        const dir = new Vector3(-Math.cos(a),Math.sin(a),0).applyQuaternion(camera.quaternion)
        dir.multiplyScalar(1.1*moonSize(ctx)).add(centre).normalize()
        ray.set(camera.position,dir)
        assert(!ray.intersectObjects(beams,false).length, 'loft clipped the moon at ' + aspect)
      }
      rig.dispose?.()
    }
    for (const o of beams) {
      o.geometry.dispose()
      if (!Array.isArray(o.material)) o.material.dispose()
    }
    grit.dispose()
  }
})
