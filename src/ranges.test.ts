import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh,
  Mesh, MeshBasicMaterial, MeshDepthMaterial, OrthographicCamera, PerspectiveCamera,
  Scene, Vector3, WebGLCoordinateSystem, WebGPUCoordinateSystem, type WebGLRenderer,
} from 'three'
import {trimMasonry} from './ranges'
import {hangPull} from './terrain/pull'

function quarry() {
  const positions: number[] = [], indices: number[] = []
  for (const x of [-40, 0, 40]) {
    const start = positions.length / 3
    positions.push(x - .5, -1, -5, x + .5, -1, -5, x, 1, -5)
    for (let i = 0; i < 4096; ++i) indices.push(start, start+1, start+2)
  }
  const mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial())
  mesh.geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.geometry.setIndex(indices)
  mesh.castShadow = true
  return mesh
}

test('Static batches keep separate camera and shadow ranges and restore every index after each pass', () => {
  const scene = new Scene(), parent = new Group(), mesh = quarry()
  parent.position.x = 6
  parent.add(mesh)
  scene.add(parent)
  scene.updateMatrixWorld(true)
  let callbacks = 0
  mesh.onBeforeRender = () => { ++callbacks }
  const g = mesh.geometry, m = mesh.material
  trimMasonry(scene)
  const camera = new PerspectiveCamera(50, 1, .1, 100)
  const light = new OrthographicCamera(-3, 3, 3, -3, .1, 100)
  camera.position.x = 6
  light.position.x = 46
  camera.updateMatrixWorld()
  light.updateMatrixWorld()
  const r = {} as WebGLRenderer
  const unit = 4096 * 3
  const all = {start: 0, count: Infinity}
  mesh.onBeforeRender(r, scene, camera, g, m, parent)
  assert.deepEqual(g.drawRange, {start: unit, count: unit})
  mesh.onAfterRender(r, scene, camera, g, m, parent)
  assert.deepEqual(g.drawRange, all)
  mesh.onBeforeShadow(r, scene, camera, light, g, m, parent)
  assert.deepEqual(g.drawRange, {start: 2 * unit, count: unit})
  mesh.onAfterShadow(r, scene, camera, light, g, m, parent)
  assert.deepEqual(g.drawRange, all)
  camera.position.x = 200
  camera.updateMatrixWorld()
  mesh.onBeforeRender(r, scene, camera, g, m, parent)
  assert.equal(g.drawRange.count, 0)
  mesh.onAfterRender(r, scene, camera, g, m, parent)
  assert.deepEqual(g.drawRange, all)
  assert.equal(callbacks, 2)
})

test('Masonry clipping ignores transparency, instances and pre-existing draw ranges', () => {
  const glass = quarry(), partial = quarry(), source = quarry()
  glass.material.transparent = true
  partial.geometry.setDrawRange(12, 222)
  const copies = new InstancedMesh(source.geometry, source.material, 2)
  const items = [glass, partial, copies]
  const original = items.map(mesh => mesh.onBeforeRender)
  trimMasonry(new Group().add(...items))
  items.forEach((mesh, i) => assert.equal(mesh.onBeforeRender, original[i]))
})

test('Large pull batches require a swept range, even under a shared finish', () => {
  const bare = quarry(), swept = quarry(), still = quarry(), room = quarry(), moving = quarry()
  for (const mesh of [bare,swept]) {
    const g=mesh.geometry
    const n=g.getAttribute('position').count
    g.setAttribute('normal',new BufferAttribute(new Int16Array(3*n),3,true))
    g.setAttribute('color',new BufferAttribute(new Uint16Array(3*n),3,true))
    hangPull(g,{first:3,count:3,pivot:new Vector3(0,0,-5),front:new Vector3(0,0,1)},.44,.11,{value:0})
  }
  swept.geometry.userData.swing={first:3,end:6,bounds:new Box3(new Vector3(-2,-2,-7),new Vector3(2,2,-3))}
  still.material=bare.material
  room.geometry.setAttribute('homeBand',new BufferAttribute(new Uint8Array(9),1))
  const position=moving.geometry.getAttribute('position') as BufferAttribute
  position.setUsage(DynamicDrawUsage)
  const all=[bare,swept,still,room,moving]
  const hooks=all.map(o=>[o.onBeforeRender,o.onBeforeShadow])
  trimMasonry(new Group().add(...all))
  for (const [i,o] of all.entries()) {
    const selected=o===swept||o===still
    assert.equal(o.onBeforeRender!==hooks[i][0],selected)
    assert.equal(o.onBeforeShadow!==hooks[i][1],selected)
  }
})

function district(runs: [number,number][], wide = false) {
  const positions: number[] = []
  const indices = new (wide ? Uint32Array : Uint16Array)(3 * runs.reduce((n, r) => n + r[1], 0))
  let cursor = 0
  for (const [x, n] of runs) {
    const v = positions.length / 3
    positions.push(x, -.5, -5, x+.5, -.5, -5, x, .5, -5)
    for (let i=0; i<n; i++) {
      indices[cursor++] = v
      indices[cursor++] = v+1
      indices[cursor++] = v+2
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setIndex(new BufferAttribute(indices,1))
  const mesh = new Mesh(g, new MeshBasicMaterial())
  mesh.castShadow = true
  const scene = new Scene().add(mesh)
  const eye = new OrthographicCamera(-2,2,2,-2,.1,100)
  const light = eye.clone()
  return {mesh, g, m: mesh.material, scene, eye, light}
}

for (const wide of [false,true]) test('One ordered interior cut per pass, including a partial final block / ' + (wide?32:16), () => {
  const {mesh,g,m,scene,eye,light} = district([[45,93],[0,821],[-29,23561],[0,549],[38,21000],[0,5],[127,88]],wide)
  const depth = new MeshDepthMaterial(), ix = g.index!
  let caster = false, count = 0
  const r = {renderBufferDirect(c, s, geo, material, object, group) {
    assert.ok(c === (caster?light:eye) && s === (caster?null:scene), 'camera or scene changed')
    assert.ok(geo === g && material === (caster?depth:m) && object === mesh && group === null, 'draw inputs changed')
    assert.deepEqual(geo.drawRange, {start:(93+821+23561)*3, count:(549+21000+5)*3})
    count++
  }} as WebGLRenderer
  trimMasonry(scene)
  const first = {start:93*3,count:821*3}
  const restored = {start:0,count:Infinity}
  mesh.onBeforeRender(r,scene,eye,g,m,null!)
  assert.deepEqual(g.drawRange,first)
  mesh.onAfterRender(r,scene,eye,g,m,null!)
  assert.deepEqual(g.drawRange,restored)
  caster = true
  mesh.onBeforeShadow(r,scene,eye,light,g,depth,null!)
  assert.deepEqual(g.drawRange,first)
  mesh.onAfterShadow(r,scene,eye,light,g,depth,null!)
  assert.deepEqual(g.drawRange,restored)
  assert.equal(count,2)
  // An override, an explicit material group or a custom shadow uses only
  // the contiguous range. No duplicate material or object callbacks.
  for (const [material,group] of [[depth,null!],[m,new Group()]] as const) {
    mesh.onBeforeRender(r,scene,eye,g,material,group)
    assert.equal(g.drawRange.count,(821+23561+549+21000+5)*3)
    mesh.onAfterRender(r,scene,eye,g,material,group)
  }
  mesh.customDepthMaterial = depth
  mesh.onBeforeShadow(r,scene,eye,light,g,depth,null!)
  mesh.onAfterShadow(r,scene,eye,light,g,depth,null!)
  assert.equal(count,2)
  assert.ok(ix===g.index && ix.version===0 && g.drawRange.count===Infinity)
})

test('A failed second submission still restores the range before user hooks', () => {
  const {mesh,g,m,scene,eye,light} = district([[0,819],[40,32576],[0,11]])
  const depth = new MeshDepthMaterial()
  let after = 0
  function check() {
    assert.equal(g.drawRange.start,0)
    assert.equal(g.drawRange.count,Infinity)
    after++
  }
  mesh.onAfterRender = check
  mesh.onAfterShadow = check
  const r = {renderBufferDirect(){throw Error('secondary')}} as unknown as WebGLRenderer
  trimMasonry(scene)
  mesh.onBeforeRender(r,scene,eye,g,m,null!)
  assert.throws(()=>mesh.onAfterRender(r,scene,eye,g,m,null!),/secondary/)
  mesh.onBeforeShadow(r,scene,eye,light,g,depth,null!)
  assert.throws(()=>mesh.onAfterShadow(r,scene,eye,light,g,depth,null!),/secondary/)
  assert.equal(after,2)
})

test('Wind, hinge motion and small absolute or relative gaps stay in the submitted range', () => {
  for (const kind of ['wind','hinge','short','fraction','quarter']) {
    const {scene,eye,g,m,mesh} = district(kind==='fraction'
      ? [[0,60000],[29,21000],[0,60000]]
      : kind==='quarter' ? [[0,32000],[29,21000],[0,32000]]
      : [[0,5421],[kind==='wind'?2.045:29,kind==='short'?9600:25983],[0,639]])
    if(kind==='wind')g.setAttribute('weather',new Float32BufferAttribute(new Float32Array(27),3))
    if(kind==='hinge')g.userData.swing={first:3,end:6,bounds:new Box3(new Vector3(1,0,-6),new Vector3(30,1,-4))}
    const r = {renderBufferDirect(){throw Error('unexpected extra draw')}} as unknown as WebGLRenderer
    trimMasonry(scene)
    mesh.onBeforeRender(r,scene,eye,g,m,null!)
    assert.deepEqual(g.drawRange,{start:0,count:g.index!.count})
    mesh.onAfterRender(r,scene,eye,g,m,null!)
  }
})

test('a wind-blown tip can enter an orthographic view past a fixed stone edge', () => {
  const scene = new Scene(), parent = new Group()
  const camera = new OrthographicCamera(-3, 3, 3, -3, .1, 100)
  const r = {} as WebGLRenderer
  // The middle span starts 29 mm beyond the left clip plane.
  camera.position.x = 3.529
  camera.updateMatrixWorld()
  scene.add(parent)
  const stone = quarry(), tips = quarry()
  const weather = new Float32Array(3 * tips.geometry.attributes.position.count).fill(1)
  tips.geometry.setAttribute('weather', new Float32BufferAttribute(weather, 3))
  parent.add(stone, tips)
  scene.updateMatrixWorld(true)
  trimMasonry(scene)
  for (const mesh of [stone, tips]) {
    const g = mesh.geometry, m = mesh.material
    mesh.onBeforeRender(r, scene, camera, g, m, parent)
    assert.equal(g.drawRange.count, mesh === tips ? 4096 * 3 : 0)
    mesh.onAfterRender(r, scene, camera, g, m, parent)
    assert.equal(g.drawRange.count, Infinity)
  }
})

test('Consecutive draws pick up projection, view, object and clip-space changes in place', () => {
  const {mesh,g,m,scene,eye} = district([[-20,8192],[0,8192],[20,8192]])
  const r = {} as WebGLRenderer
  trimMasonry(scene)
  function draw(part:number) {
    mesh.onBeforeRender(r,scene,eye,g,m,null!)
    assert.equal(g.drawRange.start,Math.max(0,part)*8192*3)
    assert.equal(g.drawRange.count,part<0 ? 0 : 8192*3)
    mesh.onAfterRender(r,scene,eye,g,m,null!)
    assert.equal(g.drawRange.count,Infinity)
  }
  draw(1)
  eye.projectionMatrix.elements[12] = -10
  draw(2)
  eye.projectionMatrix.elements[12] = 0
  eye.matrixWorldInverse.makeTranslation(-20,0,0)
  draw(2)
  mesh.matrixWorld.makeTranslation(40,0,0)
  draw(0)
  mesh.matrixWorld.identity()
  draw(2)
  eye.projectionMatrix.identity()
  eye.matrixWorldInverse.makeTranslation(0,0,4.5)
  draw(1)
  eye.coordinateSystem = WebGPUCoordinateSystem
  draw(-1)
  eye.coordinateSystem = WebGLCoordinateSystem
  draw(1)
})

test('A rejected gap can span several groups that straddle the eye', () => {
  const runs:[number,number][] = [[0,200]]
  for (let i=0;i<34;i++) runs.push([i%2?55:-55,450])
  runs.push([55,6500])
  for (let i=0;i<10;i++) runs.push([i%2?55:-55,450])
  runs.push([0,350])
  const {mesh,g,m,scene,eye} = district(runs)
  let calls=0
  const r = {renderBufferDirect(){
    assert.deepEqual(g.drawRange,{start:(200+44*450+6500)*3,count:350*3})
    calls++
  }} as unknown as WebGLRenderer
  trimMasonry(scene)
  mesh.onBeforeRender(r,scene,eye,g,m,null!)
  assert.deepEqual(g.drawRange,{start:0,count:200*3})
  mesh.onAfterRender(r,scene,eye,g,m,null!)
  assert.equal(g.drawRange.count,Infinity)
  assert.equal(calls,1)
})

test('Two equally large gaps split once at the first one', () => {
  const {mesh,g,m,scene,eye} = district([[0,210],[48,25500],[0,340],[-48,25500],[0,222]])
  let calls=0
  const r = {renderBufferDirect(){
    assert.deepEqual(g.drawRange,{start:(210+25500)*3,count:(340+25500+222)*3})
    calls++
  }} as unknown as WebGLRenderer
  trimMasonry(scene)
  mesh.onBeforeRender(r,scene,eye,g,m,null!)
  assert.deepEqual(g.drawRange,{start:0,count:210*3})
  mesh.onAfterRender(r,scene,eye,g,m,null!)
  assert.equal(calls,1)
})

test('All six rejecting planes can change priority in one draw and between cameras', () => {
  // The groups around the centre fall outside right, top, near, left,
  // bottom and far in turn. The return groups visit a different order.
  const points:[number,number,number][] = [
    [38,0,-5], [0,38,-5], [0,0,24], [-38,0,-5], [0,-38,-5], [0,0,-160], [0,0,-5],
  ]
  const order = [0,1,2,3,4,5,6,3,2,4,1,5,0]
  const size = 1536
  const {mesh,g,m,scene,eye,light} = district(order.map(id=>[points[id][0],size]))
  const pos = g.attributes.position
  for (const [i,id] of order.entries()) {
    const [,y,z] = points[id]
    for (let j=i*3;j<i*3+3;j++) {
      pos.setY(j,pos.getY(j)+y)
      pos.setZ(j,z)
    }
  }
  const r = {} as WebGLRenderer, depth = new MeshDepthMaterial()
  trimMasonry(scene)
  for (const [i,id] of [6,1,4,2,3,5,0,6].entries()) {
    const c = i%2 ? light : eye
    const [x,y] = points[id]
    c.position.set(x,y,id===2?110:id===5?-110:0)
    c.updateMatrixWorld()
    if (c===eye) mesh.onBeforeRender(r,scene,eye,g,m,null!)
    else mesh.onBeforeShadow(r,scene,eye,light,g,depth,null!)
    const first=order.indexOf(id), last=order.lastIndexOf(id)
    assert.deepEqual(g.drawRange,{start:first*size*3,count:(last-first+1)*size*3})
    if (c===eye) mesh.onAfterRender(r,scene,eye,g,m,null!)
    else mesh.onAfterShadow(r,scene,eye,light,g,depth,null!)
    assert.equal(g.drawRange.count,Infinity)
  }
})

test('A large cut can justify a second draw even below one third of the trimmed batch', () => {
  const {mesh,g,m,scene,eye} = district([[0,77000],[40,53000],[0,76000]])
  let calls=0
  const r = {renderBufferDirect(){
    assert.deepEqual(g.drawRange,{start:130000*3,count:76000*3})
    calls++
  }} as unknown as WebGLRenderer
  trimMasonry(scene)
  mesh.onBeforeRender(r,scene,eye,g,m,null!)
  assert.deepEqual(g.drawRange,{start:0,count:77000*3})
  mesh.onAfterRender(r,scene,eye,g,m,null!)
  assert.equal(calls,1)
})
