import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { createFollow } from '../keeper/follow'
import { moonArc, moonSize } from '../sky/arc'
import { opening } from '../story/state'
import { homecoming } from '../village/homecoming'
import { runPoint } from '../village/reunion'
import harborCamera from './index'

function visit(aspect: number, reduced = false) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const ctx = {
    camera, scene: {userData:{}}, story: opening(),
    controls: {yaw:0, pitch:0, zoom:1, reduced},
    canvas: Object.assign(new EventTarget(), {dataset:{}}),
    keeper: {x:14.685, y:2.1, z:-68.7, home:true},
    sim: {moon:1, time:80, sea:-.94, sample:()=>({depth:0})},
  } as unknown as Context
  const walk = homecoming(ctx)
  ctx.scene.userData.entrance = walk
  const rig = harborCamera(ctx)
  rig.update!(STEP)
  rig.render!(30, 1)
  const landing = camera.matrixWorld.clone()
  ctx.sim.moon = 0
  function advance(frames = 1) {
    for (let i=0; i<frames; i++) {
      ctx.sim.time += STEP
      rig.update!(STEP)
      walk.update(STEP)
      rig.render!(STEP, 1)
    }
  }
  return {ctx, camera, landing, walk, rig, advance}
}

test('follow the run past the keeper and see the greeting before withdrawing', () => {
  for (const aspect of [360/950, 9/21, 390/844, .75, 1, 4/3, 3/2, 16/9, 21/9]) {
    const {ctx,camera,walk,advance,rig} = visit(aspect)
    const pip = new Vector3(), p = new Vector3(), lens = camera.position
    const lane = createFollow(aspect < 1)
    let close = 0
    for (let i=0; i<1400; i++) {
      p.copy(lens)
      advance()
      assert(p.distanceTo(lens) < .155, 'abrupt departure')
      const {stride, touch} = walk.dash
      if (stride > 0 && stride < 8) {
        // The line from the camera to the terrier's chest must pass
        // above the hood or to one side of the keeper's body.
        runPoint(stride, pip)
        const t = (-70.177-lens.z)/(pip.z-lens.z)
        if (t > 0 && t < 1) {
          p.copy(pip)
          p.y += .36
          p.lerpVectors(lens,p,t)
          assert(p.y > 4.52 || Math.abs(p.x-ctx.keeper.x) > .32, 'Pip behind the coat')
        }
      }
      if (touch > .40 && touch < 1.70) {
        runPoint(16,pip)
        const feet = p.copy(pip).project(camera).y
        pip.y += .55
        // Keep the gesture legible even at the edges of the aspect range.
        assert(pip.project(camera).y - feet > (aspect >= 1 ? .15 : .11), 'lost the greeting')
        close++
      }
      if (walk.follow.stride >= 13 && touch < 2.6) {
        // Leave room for the coat between the approach to the door
        // and the sight line through the right rim of the small lamp.
        lane.pose(walk.follow,p)
        const t = (p.z-lens.z)/(-78.28-lens.z)
        assert(p.x - (lens.x+(14.93-lens.x)*t) > .37, 'sleeve across the lamp')
      }
      if (i%10 === 0) for (const phase of [0, .5, 1]) {
        moonArc(ctx,phase,p).applyMatrix4(camera.matrixWorldInverse)
        const r = moonSize(ctx)*camera.projectionMatrix.elements[5]/-p.z
        p.applyMatrix4(camera.projectionMatrix)
        assert(Math.abs(p.x)+r/aspect < .99 && Math.abs(p.y)+r < .98, 'moon cropped')
      }
    }
    assert(close >= 75 && lens.z > -42)
    rig.dispose!()
  }
})

test('a held moon, an early ebb and a late ebb return control without replaying the climb', () => {
  for (const at of [540, 805, 820, 1420]) {
    const {ctx,camera,walk,advance,rig,landing} = visit(390/844)
    advance(at)
    const before = camera.matrixWorld.clone()
    ctx.canvas.dataset.dragging = 'moon'
    advance(30)
    assert(camera.matrixWorld.equals(before))
    delete ctx.canvas.dataset.dragging
    ctx.sim.moon = 1
    if (at === 1420) {
      // The wide shot returns in 6.9 s, ahead of the keeper's last
      // footfalls. Stay with the landing while he catches up.
      advance(470)
      assert(camera.matrixWorld.equals(landing), 'late return missed the landing')
      advance(220)
    } else {
      // During the close shot, wait for the last boot to return to
      // tread four. A reversal mid-stride can still finish a footfall.
      for (let t=0; t<460 && walk.follow.active; t++) {
        assert.equal(walk.climb,4)
        assert(!camera.matrixWorld.equals(landing), 'left the keeper behind')
        advance()
      }
      assert(!walk.follow.active, 'missed the fourth tread')
      advance(270) // four treads, a weight transfer and lens damping
    }
    assert(!walk.apron && !walk.dash.active && camera.matrixWorld.equals(landing), 'missed the landing')
    advance(140)
    assert(!walk.dash.active && camera.matrixWorld.equals(landing))
    rig.dispose!()
  }
  const still = visit(390/844, true)
  still.advance()
  const wide = still.camera.matrixWorld.clone()
  still.advance(1340)
  assert(!still.walk.dash.active && still.camera.matrixWorld.equals(wide))
  still.rig.dispose!()
})

test('a new invitation during the return still shows the greeting', () => {
  for (const [first, level, duration, held] of [
    [598, .30, 1150, 0], [1400, 1, 90, 0], [1400, 1, 345, 0],
    [1400, .35, 490, 0], [1400, 1, 180, 820],
  ]) {
    const {ctx,camera,walk,advance,rig} = visit(390/844)
    advance(first)
    ctx.sim.moon = level
    advance(duration)
    ctx.sim.moon = 0
    if (held) {
      ctx.canvas.dataset.dragging = 'moon'
      advance(held)
      delete ctx.canvas.dataset.dragging
    }
    let seen = 0
    const prior = new Vector3()
    const moon = new Vector3()
    const bearing = moonArc(ctx,0,new Vector3()).sub(camera.position)
    for (let i = 0; i < 1550; i++) {
      prior.copy(camera.position)
      advance()
      assert(prior.distanceTo(camera.position) < .155, `abrupt return after ${duration} ticks`)
      assert(moonArc(ctx,0,moon).sub(camera.position).distanceTo(bearing) < 1e-10)
      if (walk.dash.touch > .2 && camera.position.z < -72.7) seen++
    }
    assert(seen >= 85 && camera.position.z > -42, 'missed the second greeting')
    rig.dispose!()
  }
})

test('a second moon press pauses a return, but a new orbit stays put until Follow', () => {
  for (const manual of [false, true]) {
    const {ctx,camera,landing,advance,rig} = visit(390/844)
    const {controls,canvas} = ctx
    ctx.sim.moon = 1
    controls.yaw = .52
    advance(60)
    ctx.sim.moon = 0
    advance(60)
    const paused = camera.matrixWorld.clone()
    canvas.dataset.dragging = 'moon'
    ctx.sim.moon = .25
    advance(40)
    ctx.sim.moon = 0
    advance(80)
    assert(camera.matrixWorld.equals(paused))
    delete canvas.dataset.dragging
    if (manual) Object.assign(controls, {yaw:.15,pitch:.03,zoom:1.14})
    advance(1300)
    ctx.sim.moon = 1
    advance(640)
    if (manual) {
      assert(Math.abs(controls.yaw-.15) < 1e-10 && controls.pitch === .03 && controls.zoom === 1.14)
      assert(camera.position.z > -45)
      canvas.dispatchEvent(new Event('follow-view'))
      advance(610)
    }
    assert(camera.matrixWorld.equals(landing), 'did not return to the landing')
    rig.dispose!()
  }
})

test('a tap or a partial moon lift during leveling still lets the next ebb follow the pair', () => {
  for (const aspect of [390/844, 16/9]) for (const partial of [false, true]) {
    const {ctx,camera,landing,advance,rig} = visit(aspect)
    const {controls,canvas} = ctx
    ctx.sim.moon = 1
    controls.yaw = .136
    advance(55)
    ctx.sim.moon = 0
    advance(60)
    const angle = controls.yaw
    assert(angle > 0 && angle < .136)
    canvas.dataset.dragging = partial ? 'moon' : 'orbit'
    if (partial) ctx.sim.moon = .30
    advance(6)
    delete canvas.dataset.dragging
    if (partial) advance(20)
    assert.equal(controls.yaw, angle)
    ctx.sim.moon = 0
    advance(1450)
    assert.equal(controls.yaw, 0)
    assert(camera.position.z > -45)
    ctx.sim.moon = 1
    advance(900)
    assert(camera.matrixWorld.equals(landing), 'left the pair above the harbor')
    rig.dispose!()
  }
})

test('a single drag can last through both turns and the entire return to the door', () => {
  const {ctx,camera,walk,advance,rig} = visit(16/9)
  advance(1400)
  const wide = camera.matrixWorld.clone()
  ctx.canvas.dataset.dragging = 'moon'
  ctx.sim.moon = 1
  advance(180)
  assert(walk.dash.retreat)
  ctx.sim.moon = 0
  advance(820)
  assert(walk.dash.touch > 2 && camera.matrixWorld.equals(wide))
  delete ctx.canvas.dataset.dragging
  let seen = 0
  for (let i = 0; i < 1400; i++) {
    advance()
    if (camera.position.z < -72.7) seen++
  }
  assert(seen >= 85 && camera.matrixWorld.equals(wide))
  rig.dispose!()
})
