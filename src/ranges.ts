import {
  Box3, BufferAttribute, Mesh, StaticDrawUsage, type Camera, type Material,
  type Object3D, type Scene, type WebGLRenderer,
} from 'three'
import { appendBox, boxClipper, boxStride as stride } from './clip'

const block = 128 * 3, group = 12 * block
const minimum = 20000 * 3

// Bound one run in index order. Keep the hot scan independent of the
// per-mesh draw callbacks and their captured state.
function boundSpan(ix: ArrayLike<number>, p: ArrayLike<number>, i: number, box: Box3) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
  const limit = Math.min(i + block - i % block, ix.length)
  let end = i
  for (; end < limit; end += 3) {
    const a = 3 * ix[end], x = p[a], y = p[a+1], z = p[a+2]
    // Split earlier when the next triangle jumps to another plot.
    if (end > i && (x < x0-3 || x > x1+3 || y < y0-3 || y > y1+3 || z < z0-3 || z > z1+3)) break
    const b = 3 * ix[end+1], c = 3 * ix[end+2]
    x0 = Math.min(x0,x,p[b],p[c]); x1 = Math.max(x1,x,p[b],p[c])
    y0 = Math.min(y0,y,p[b+1],p[c+1]); y1 = Math.max(y1,y,p[b+1],p[c+1])
    z0 = Math.min(z0,z,p[b+2],p[c+2]); z1 = Math.max(z1,z,p[b+2],p[c+2])
  }
  box.min.set(x0,y0,z0); box.max.set(x1,y1,z1)
  return end
}

/** Install before animated actors. Displaced water opts out of culling. */
export function trimMasonry(world: Object3D) {
  const {set,hit} = boxClipper()
  world.traverse(mesh => {
    if (!(mesh instanceof Mesh) || mesh.type !== 'Mesh' || 'isInstancedMesh' in mesh ||
        'isBatchedMesh' in mesh || 'isSkinnedMesh' in mesh || !mesh.frustumCulled ||
        Array.isArray(mesh.material) || mesh.material.transparent) return
    const shape = mesh.geometry, index = shape.index, pos = shape.getAttribute('position')
    if (!index || index.count < 24000 || index.count % 3 || index.itemSize !== 1 ||
        index.count !== index.array.length || !(pos instanceof BufferAttribute) ||
        pos.itemSize !== 3 || pos.normalized || shape.morphAttributes.position ||
        shape.drawRange.start !== 0 || shape.drawRange.count !== Infinity) return

    // The room owns its draw range. A moving pull needs an explicit sweep,
    // as on the old salt street, even if later details enlarge the batch.
    const swing = shape.userData.swing
    if (shape.hasAttribute('homeBand') ||
        (!swing && (shape.userData.dynamicPositions || pos.usage !== StaticDrawUsage))) return
    const spans:number[] = [], groups:number[] = [], box = new Box3(), coarse = new Box3()
    const p = pos.array, ix = index.array
    // Preserve 20 mm of clip tolerance even at full gorse bend.
    const padding = shape.hasAttribute('weather') ? .055 : .02
    let start = 0
    for (let i = 0; i < ix.length;) {
      const end = boundSpan(ix, p, i, box)
      box.expandByScalar(padding)
      if (swing) for (let j = i; j < end; ++j) {
        if (ix[j] >= swing.first && ix[j] < swing.end) { box.union(swing.bounds); break }
      }
      appendBox(spans,i,box)
      coarse.union(box)
      if (end === ix.length || end % group === 0) {
        appendBox(groups,start,coarse)
        start = spans.length
        coarse.makeEmpty()
      }
      i = end
    }
    groups.push(spans.length)
    spans.push(ix.length)

    let tail = 0, count = 0
    function trim(camera:Camera, split:boolean) {
      set(camera,mesh.matrixWorld)
      count = 0
      let a = 0, b = groups.length - 1
      while (a < b && !hit(groups,a)) a += stride
      while (a < b && !hit(groups,b-stride)) b -= stride
      a = groups[a]; b = groups[b]
      while (a < b && !hit(spans,a)) a += stride
      while (a < b && !hit(spans,b-stride)) b -= stride
      if (a >= b) return shape.setDrawRange(0,0)
      let end = spans[b]
      // A long interior cut must contain whole groups. Probe a few, then
      // refine only fully rejected runs. The original index order stays intact.
      if (split && end - spans[a] > minimum) {
        const first = Math.floor(spans[a]/group), last = Math.floor((end-1)/group)
        let needed = Math.max(minimum, Math.min((end-spans[a])/3, 50000*3))
        const step = Math.max(1, Math.floor(needed/group) - 1)
        for (let j = first + step; j < last; j += step) {
          if (hit(groups,j*stride)) continue
          let lo = j
          while (lo > first+1 && !hit(groups,(lo-1)*stride)) --lo
          while (j+1 < last && !hit(groups,(j+1)*stride)) ++j
          let left = groups[lo*stride], right = groups[(j+1)*stride]
          while (left > a && !hit(spans,left-stride)) left -= stride
          while (right < b && !hit(spans,right)) right += stride
          j = Math.floor(spans[right]/group)
          const size = spans[right] - spans[left]
          if (size < needed) continue
          needed = size + 1
          end = spans[left]; tail = spans[right]; count = spans[b] - tail
        }
      }
      shape.setDrawRange(spans[a],end-spans[a])
    }
    function finish(r:WebGLRenderer, s:Scene|null, c:Camera, m:Material) {
      try {
        if (!count) return
        shape.setDrawRange(tail,count)
        // Three uses the light camera and an empty scene for shadow draws.
        r.renderBufferDirect(c,s!,shape,m,mesh,null)
      } finally {
        count = 0
        shape.setDrawRange(0,Infinity)
      }
    }
    const before = mesh.onBeforeRender, after = mesh.onAfterRender
    mesh.onBeforeRender = function (r,s,c,g,m,pass) {
      before.call(this,r,s,c,g,m,pass)
      trim(c, !pass && m === mesh.material && !m.transparent && !('wireframe' in m && m.wireframe)
        && typeof r.renderBufferDirect === 'function')
    }
    mesh.onAfterRender = function (r,s,c,g,m,pass) {
      try { finish(r,s,c,m) }
      finally { after.call(this,r,s,c,g,m,pass) }
    }
    if (!mesh.castShadow) return
    const casting = mesh.onBeforeShadow, cast = mesh.onAfterShadow
    mesh.onBeforeShadow = function (r,s,c,light,g,m,pass) {
      casting.call(this,r,s,c,light,g,m,pass)
      trim(light, !pass && !mesh.customDepthMaterial && !mesh.customDistanceMaterial
        && typeof r.renderBufferDirect === 'function')
    }
    mesh.onAfterShadow = function (r,s,c,light,g,m,pass) {
      try { finish(r,null,light,m) }
      finally { cast.call(this,r,s,c,light,g,m,pass) }
    }
  })
}
