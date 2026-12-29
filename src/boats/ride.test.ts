import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Scene, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { coupleGravity, releaseGravity } from '../water/gravity'
import { hullFrames } from './footprint'
import { hullMotion } from './motion'
import * as hull from './hulls'
import boats from './index'
import { landingEye, tiePoint, towPath } from './moorings'
import { Dinghy } from './physics'
import { ride } from './ride'

test('a tilted water plane lifts the pivot and turns the two support axes with the correct signs', () => {
  const o = BOATS[1], b = new Dinghy(o, 1, hull, tiePoint(1, bed), createSim())
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw)
  const wave = (x: number, z: number) => .064 + .024*(c*(x-o.x)-s*(z-o.z)) - .033*(s*(x-o.x)+c*(z-o.z))
  const p = b.position.clone(), q = b.rotation.clone()
  const delta = ride(b, p, q, wave)
  const lift = .12*Math.tanh(.064/.12)
  const pitch = .05*Math.tanh(Math.atan(.033)/.05), heel = .065*Math.tanh(Math.atan(.024)/.065)
  assert.ok(Math.abs(p.y-b.position.y-lift) < 1e-9)
  assert.ok(delta.distanceTo(new Vector3(Math.sin(heel)*Math.cos(pitch), lift, -Math.sin(pitch))) < 1e-9)
  b.clearance = .08001
  assert.ok(ride(b, p.copy(b.position), q.copy(b.rotation), wave).length() < 1e-7)
})

test('a new crossing cannot inherit the other fleet’s pose', () => {
  const first = createSim(), second = createSim()
  const a = coupleGravity(first, hullFrames(new Scene()))
  const b = coupleGravity(second, hullFrames(new Scene()))
  try {
    a.passenger.makeTranslation(0, .09, 0)
    assert.ok(hullMotion.get(first) === a && hullMotion.get(second) === b)
    assert.equal(b.passenger.elements[13], 0)
    releaseGravity(first)
    assert.ok(!hullMotion.has(first) && hullMotion.get(second) === b)
    const again = coupleGravity(first, hullFrames(new Scene()))
    assert.equal(again.passenger.elements[13], 0)
    assert.ok(hullMotion.get(first) === again)
  } finally {
    releaseGravity(first)
    releaseGravity(second)
  }
})

test('the rendered fleet rides a reversal while the same fixed-step hulls ground, refloat and dock', () => {
  const sim = createSim(), story = opening(), control = opening(), scene = new Scene()
  const fleet = boats({ scene, sim, story }), tide = coupleGravity(sim, hullFrames(scene))
  const bodies: Dinghy[] = scene.userData.boats, tow = towPath(scene)
  const peers = BOATS.map((o,i) => new Dinghy(o, i, hull, i===2 ? landingEye() : tiePoint(i,bed),
    sim, i===2 ? hull.sternEye(o.length) : undefined))
  const visible = peers.map((_,i) => scene.getObjectByName('Ferry '+(i+1))!)
  const peaks = peers.map(() => new Vector3()), previous = peaks.map(p => p.clone())
  const a = new Vector3(), b = new Vector3(), tested = [0,0]
  const shell = visible[2].children[0]
  assert.ok(shell instanceof Mesh)
  const vertices = shell.geometry.getAttribute('position'), timber = new Map<string,Vector3>()
  for (let j=0; j<vertices.count; j++) if (vertices.getY(j)<=.08) {
    a.fromBufferAttribute(vertices,j)
    timber.set(a.toArray().join(','),a.clone())
  }
  scene.userData.terrier = { a:{jump:0}, b:{jump:0,crouch:0} }
  try {
    for (let t=0; t<840; t++) {
      sim.moon = t<420 ? 1 : 0
      story.haul = control.haul = t<625 ? .45 : 1
      sim.step(STEP)
      fleet.update!(STEP)
      for (const peer of peers) peer.step(sim,STEP,control)
      tide.update(STEP)
      fleet.render!(STEP,1)
      assert.ok(story.hauled===control.hauled && story.afloat===control.afloat && story.secured===control.secured)
      if (t===419) assert.ok(bodies.every(h => h.grounded))
      for (const h of bodies) {
        const i=h.index, mesh=visible[i], peer=peers[i], d=tide.rides[i]
        assert.ok(h.position.equals(peer.position) && h.rotation.equals(peer.rotation) && h.clearance===peer.clearance)
        peaks[i].max(a.set(Math.abs(d.x),Math.abs(d.y),Math.abs(d.z)))
        if (h.clearance<=.08 || h.grounded) {
          assert.ok(d.lengthSq()===0 && mesh.position.distanceTo(h.position)<1e-12)
          assert.ok(Math.abs(mesh.quaternion.dot(h.rotation))>1-1e-12)
        }
        if (h.clearance<.15) assert.ok(d.distanceTo(previous[i])<.035,'sudden check near bottom')
        previous[i].copy(d)
        for (const c of h.contacts) {
          a.set(c.x,0,c.z).applyQuaternion(mesh.quaternion).add(mesh.position)
          b.set(c.x,0,c.z).applyQuaternion(h.rotation).add(h.position)
          assert.ok(Math.abs(a.y-b.y-d.y-c.x*d.x-c.z*d.z)<1e-9)
        }
        if (i!==2) continue
        a.set(0,.51,-1.28).applyQuaternion(h.rotation).add(h.position).applyMatrix4(tide.passenger)
        b.set(0,.51,-1.28).applyQuaternion(mesh.quaternion).add(mesh.position)
        assert.ok(a.distanceTo(b)<1e-8,'passenger slipped')
        assert.ok(a.copy(h.eye).applyQuaternion(mesh.quaternion).add(mesh.position).distanceTo(tow[0])<1e-7)
        if (!d.lengthSq() || h.clearance>.32) continue
        for (const point of timber.values()) {
          a.copy(point).applyQuaternion(mesh.quaternion).add(mesh.position)
          assert.ok(a.y>bed(a.x,a.z),'moving skiff crossed the bed')
          tested[sim.moon]++
        }
      }
    }
    assert.ok(story.secured && story.afloat && tested.every(n=>n>0))
    assert.ok(peaks.every(p=>p.x>.01 && p.y>.04 && p.z>.01),'missing heel, heave or pitch')
  } finally { releaseGravity(sim); fleet.dispose!() }
})
