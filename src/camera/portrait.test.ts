import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { roadX, roadY } from '../layout'
import { moonArc, moonSize } from '../sky/arc'
import { opening } from '../story/state'
import { peg } from '../story/cord'
import { doorAnchors } from '../terrain/address'
import { createRefuges } from '../street/refuges'
import harborCamera from './index'

const phones = [[320,568], [360,640], [390,844], [412,915], [360,950]]

function setup(w: number, h: number, reduced = false) {
  const camera = new PerspectiveCamera(44, w/h, .075, 650)
  const ctx = {
    camera, keeper: { z: 0 }, story: opening(), sim: { time: 0, moon: 1, sea: -.94 },
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
    controls: { yaw: 0, pitch: 0, zoom: 1, reduced },
  } as unknown as Context
  const rig = harborCamera(ctx)
  function at(distance: number) {
    const z = -distance
    Object.assign(ctx.keeper, { x: roadX(z), y: roadY(z), z, home: distance === 68.7 })
    ctx.story!.secured = ctx.story!.rescued = distance > 26
    ctx.sim.time += 30
    rig.update!(1/60)
    rig.render!(30, 1)
  }
  return { camera, ctx, rig, at }
}

test('phone lenses temper foreground expansion and retain the whole moon and landing', () => {
  for (const [w,h] of phones) {
    const { camera, ctx, at, rig } = setup(w,h)
    for (const distance of [0, 7.28, 26, 36, 46, 51, 56, 61, 68.7]) {
      at(distance)
      const pose = w+'×'+h+' at '+distance
      // The ratio of radial to tangential angular scale at the lower edge
      // of a perspective frame is sec(half the vertical angle of view).
      const edge = Math.hypot(1, 1 / camera.projectionMatrix.elements[5])
      const limit = distance === 51 ? 1.48 : distance === 36 ? 1.41 : 1.36
      assert(edge < limit + (w/h < .4 ? .16 : 0), 'stretched foreground at '+pose)
      for (const t of [0,.5,1]) {
        const p = moonArc(ctx, t, new Vector3())
        const depth = -p.clone().applyMatrix4(camera.matrixWorldInverse).z
        const radius = moonSize(ctx) * h * camera.projectionMatrix.elements[5] / (2*depth)
        p.project(camera)
        assert((1-Math.abs(p.x))*w/2 > radius && (1-Math.abs(p.y))*h/2 > radius,
          'clipped lunar limb at '+pose)
      }
    }
    const dog = new Vector3(14.106, 2.55, -68.37).project(camera)
    assert(Math.abs(dog.x) < .8 && Math.abs(dog.y) < .85, 'Pip at the edge of the landing')
    rig.dispose?.()
  }
})

test('the stair rail does not obscure the messenger line or Pip on phones', () => {
  const scene = new Scene(), stone = new MeshStandardMaterial()
  const stairs = createRefuges({scene, quality:'low'} as Context, stone)
  const ray = new Raycaster()
  const pip = new Vector3(peg.x+.115, roadY(-46)+.28, peg.z+.34)
  try {
    scene.updateMatrixWorld()
    for (const [w,h] of phones) for (const still of [false,true]) {
      const { camera, at, rig } = setup(w,h,still)
      at(46)
      for (const point of [peg, pip]) {
        const direction = point.clone().sub(camera.position)
        ray.far = direction.length()
        ray.set(camera.position, direction.normalize())
        assert.equal(ray.intersectObjects(scene.children, false).length, 0,
          'blocked cord shot at '+w+'×'+h+', still '+still)
      }
      rig.dispose?.()
    }
  } finally {
    stairs.dispose?.()
    stone.dispose()
  }
})

test('pulling back on the shore reveals both blue rings without losing the keeper or the moon', () => {
  const layouts = [...phones,[280,653],[360,960],[820,1180],[834,940],[910,860],[2155,1813],
    [1024,768],[1366,910],[1366,768],[812,375]]
  for (const [w,h] of layouts) for (const still of [false,true]) {
    const { camera, ctx, rig, at } = setup(w,h,still)
    const home = camera.matrixWorld.clone(), lens = camera.projectionMatrix.clone()
    ctx.controls.zoom = .8
    at(0)
    const where = w+'×'+h+', reduced '+still
    for (const { pull } of [doorAnchors[12],doorAnchors[14]]) {
      const mark = pull.clone().project(camera)
      const edge = Math.min((1-Math.abs(mark.x))*w/2,(1-Math.abs(mark.y))*h/2)
      assert(Math.abs(mark.z)<1 && edge>=18,'pull beyond reach at '+where)
    }
    for (const t of [0,.5,1]) {
      const p = moonArc(ctx,t,new Vector3())
      const depth = -p.clone().applyMatrix4(camera.matrixWorldInverse).z
      const radius = moonSize(ctx)*h*camera.projectionMatrix.elements[5]/(2*depth)
      p.project(camera)
      assert(Math.min((1-Math.abs(p.x))*w/2,(1-Math.abs(p.y))*h/2)>radius,
        'moon beyond reach at '+where)
    }
    const keeper = new Vector3(0,2.9,0).project(camera)
    assert(Math.abs(keeper.x)<.7 && Math.abs(keeper.y)<.8,'keeper at the edge '+where)
    ctx.controls.zoom = 1
    at(0)
    assert(camera.matrixWorld.equals(home) && camera.projectionMatrix.equals(lens),'changed normal view '+where)
    rig.dispose?.()
  }
})

test('a steady horizontal drag at the far end of a phone pinch cannot reverse the view', () => {
  for (const [w,h] of phones) for (const direction of [-1,1]) {
    const { camera, ctx, rig, at } = setup(w,h)
    const point = new Vector3()
    ctx.controls.zoom = .8
    let previous = Infinity
    for (let i=0;i<=40;i++) {
      ctx.controls.yaw = direction*i*.005
      at(0)
      const x = point.set(0,2.8,0).project(camera).x*direction
      assert(x <= previous+1e-5,'reversed at '+w+'×'+h+' yaw '+ctx.controls.yaw)
      previous = x
    }
    rig.dispose?.()
  }
})

test('a portrait pinch on the flooded harbor keeps the pair and their door in view', () => {
  for (const [w,h] of [...phones,[390,625],[768,1024]]) for (const still of [false,true]) {
    const { camera,ctx,rig,at } = setup(w,h,still)
    ctx.sim.moon=0
    at(68.7)
    const view=camera.matrixWorld.clone(), lens=camera.projectionMatrix.clone()
    for (const zoom of [1.15,1.3,1.45]) {
      ctx.controls.zoom=zoom
      at(68.7)
      for (const p of [
        new Vector3(14.1,2.1,-68.37), new Vector3(14.02,2.74,-70.19),
        new Vector3(14.685,4.52,-70.18), new Vector3(14.48,6.85,-78.85),
      ]) {
        p.project(camera)
        assert((1-Math.abs(p.x))*w/2>30 && (1-Math.abs(p.y))*h/2>92,
          'cropped welcome at '+w+'×'+h+' / '+zoom)
      }
      const moon=moonArc(ctx,0,new Vector3()).project(camera)
      assert(Math.abs(moon.x)<.8 && Math.abs(moon.y)<.85)
    }
    ctx.controls.zoom=1
    at(68.7)
    assert(camera.matrixWorld.equals(view)&&camera.projectionMatrix.equals(lens))
    rig.dispose?.()
  }
})
