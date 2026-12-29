import { strict as assert } from 'node:assert'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import { signature } from '../camera'
import { targetLevel } from '../sim/flow'
import { moonArc } from '../sky/arc'
import { skerries } from './skerries'

test('the outer rocks meet the lowest trough and leave the ebb reflection open', () => {
  const { geometry, material } = skerries()
  try {
    const p = geometry.getAttribute('position'), index = geometry.getIndex()
    assert(index && index.count > 0 && index.count % 3 === 0)
    const trough = targetLevel(1) - .08
    const camera = new PerspectiveCamera(44, 16/9)
    const { x,y,z } = signature(camera.aspect)
    camera.position.set(x,y,z)
    const moon = moonArc({ camera } as Context, 1, new Vector3()).sub(camera.position)
    // Keep a strip six metres wide per hundred metres of open water.
    const side = new Int8Array(p.count)
    for (let i=0; i<p.count; ++i) {
      const depth = z - p.getZ(i)
      const offset = p.getX(i) - x + depth * moon.x / moon.z
      if (Math.abs(offset) > .03*depth) side[i] = Math.sign(offset)
    }
    // Every edge that can break the surface needs a second face with
    // opposite winding, including along each split in the crest.
    const open = new Set<number>()
    function edge(a: number, b: number) {
      if (p.getY(a) < trough && p.getY(b) < trough) return
      if (!open.delete(b*p.count + a)) open.add(a*p.count + b)
    }
    let offshore = 0
    for (let i=0; i<index.count; i+=3) {
      const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2)
      assert(Math.max(a,b,c) < p.count)
      if (Math.max(p.getY(a),p.getY(b),p.getY(c)) < trough) continue
      edge(a,b)
      edge(b,c)
      edge(c,a)
      if (Math.min(p.getZ(a),p.getZ(b),p.getZ(c)) >= z) continue
      ++offshore
      assert(Math.abs(side[a]+side[b]+side[c]) === 3, 'rock crosses the moon lane')
    }
    assert(offshore > 0)
    assert.equal(open.size, 0, 'exposed edges without neighbours')
  } finally {
    geometry.dispose()
    material.dispose()
  }
})

test('the outlying beds face up and keep a flooded cleft across the eastern shelf', () => {
  const { geometry, material } = skerries()
  try {
    const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal')
    const index = geometry.getIndex()
    assert(index && index.array instanceof Uint16Array)
    const trough = targetLevel(1) - .08
    // A crest and its intertidal spur must stay separate even at the
    // bottom of the trough. Connect only the dry parts of each triangle.
    const parent = Int32Array.from({ length:p.count }, (_,i) => i)
    function root(i: number) {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]]
      return i
    }
    function link(a: number, b: number) {
      if (p.getY(a) > trough && p.getY(b) > trough) parent[root(a)] = root(b)
    }
    for (let i=0; i<index.count; i+=3) {
      const a = index.getX(i), b = index.getX(i+1), c = index.getX(i+2)
      const dx = p.getX(b)-p.getX(a), dz = p.getZ(b)-p.getZ(a)
      const area = dz*(p.getX(c)-p.getX(a)) - dx*(p.getZ(c)-p.getZ(a))
      assert(area > 0, 'folded or degenerate section at triangle ' + i/3)
      link(a,b)
      link(b,c)
      link(c,a)
    }
    const heads = new Set<number>()
    let high = 0
    for (let i=0; i<p.count; ++i) {
      const length = Math.hypot(n.getX(i),n.getY(i),n.getZ(i))
      assert(Math.abs(length-1) < .01, 'invalid normal at vertex ' + i)
      if (Math.abs(p.getX(i)-134) > 18 || Math.abs(p.getZ(i)+52) > 22) continue
      if (p.getY(i) > .4) heads.add(root(i))
      if (p.getY(i) > targetLevel(0)+.08) ++high
    }
    assert(heads.size >= 2 && high > 0, 'missing eastern shelf or tidal cut')
  } finally {
    geometry.dispose()
    material.dispose()
  }
})
