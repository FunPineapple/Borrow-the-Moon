import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {Mesh,MeshBasicMaterial,Scene,ShaderLib,type WebGLRenderer} from 'three'
import type {Context} from '../api'
import village from './index'
import {roomPlates} from './roomPlates'
import {Batch} from './batch'
import {RoomMapping} from './roomMapping'

test('the shipped atlas and bake list agree with the occupied cells',()=>{
  const read=(file:string)=>readFileSync(new URL('../../'+file,import.meta.url))
  const baked=JSON.parse(read('tools/rooms/assets.json').toString()) as {id:number,front?:string}[]
  const ids=[7,12,13,19,20,21,23,25,30,31,41,51,56,65]
  assert.deepEqual(baked.map(p=>p.id).sort((a,b)=>a-b),ids)
  assert.deepEqual(roomPlates.map(p=>p.id),ids)
  // Cell origins in the 16 by 8 grid, counted from the top left.
  const cell=([x,y,w]:number[])=>w?(x*1024-4)/64+(y*512-4)/4:-1
  assert.deepEqual(roomPlates.map(p=>cell(p.back)),[79,8,14,68,12,4,0,64,66,44,94,70,78,46])
  assert.deepEqual(roomPlates.map(p=>cell(p.front)),[-1,100,104,74,102,98,96,110,72,106,-1,76,-1,108])
  for(const p of roomPlates)assert.equal(!!baked.find(r=>r.id===p.id)?.front,!!p.front[2])
  // The three occluded openings keep physical stock and glazing only.
  assert.ok(!roomPlates.some(p=>(p.seed===3 && p.y>2) || (p.seed===4 && p.x<0) || (p.seed===1 && p.x<0)))
  for(const [tier,hash] of [
    ['high','c2d41d3c6ad7584f26892e0781f05b0d6915a920137210d9172c2b3a47824d07'],
    ['low','cc46889ecfdfd09e3cd9dff7dd0644dca65a0024dcaae13600339c9b7f62ab95'],
  ]){
    const file=read('public/village/rooms/'+tier+'.webp')
    assert.equal(createHash('sha256').update(file).digest('hex'),hash)
  }
})

test('a finished village releases its own room atlas without consulting the builder',t=>{
  const {proxy,revoke}=Proxy.revocable(new Batch(true),{})
  const rooms=new RoomMapping(true)
  const dispose=t.mock.method(rooms,'dispose')
  proxy.rooms=rooms
  const scene=proxy.finish()
  revoke()
  scene.setReply(.4)
  scene.dispose()
  assert.equal(dispose.mock.callCount(),1)
})

test('the two mip chains have distinct, aligned and padded room tiles',()=>{
  // Both rear walls and the west cheek of the physical attic share
  // the last cell of the sixth row. It cannot hold a projected room.
  const used=new Set<string>(['960/320'])
  for(const plate of roomPlates){
    assert.notEqual(plate.seed,11,'the answering house is furnished in geometry')
    for(const tile of [plate.back,plate.front]){
      if(!tile[2])continue
      const x=tile[0]*1024-4,y=tile[1]*512-4,n=tile[2]*1024+8
      assert.ok([64,128,256].includes(n) && n===tile[3]*512+8)
      assert.ok(x%64===0 && y%64===0 && x>=0 && y>=0 && x+n<=1024 && y+n<=512)
      for(let i=x;i<x+n;i+=64)for(let j=y;j<y+n;j+=64){
        const cell=i+'/'+j
        assert.ok(!used.has(cell),'room collision at '+cell)
        used.add(cell)
      }
    }
  }
  assert.equal(used.size,128,'an atlas cell has no receiver')
})

for(const quality of ['high','low'] as const)test(quality+' room rays start inside their rear grid',()=>{
  const scene=new Scene()
  const system=village({scene,controls:{reduced:false},sim:{time:0,sea:1.46},keeper:{home:false},quality} as Context)
  try {
    const mesh=scene.getObjectByName('Headland · lit') as Mesh
    const material=mesh.material
    assert.ok(material instanceof MeshBasicMaterial)
    const shader={...ShaderLib.basic,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(shader,{} as WebGLRenderer)
    const table=shader.uniforms.roomTable.value as Float32Array
    assert.equal(table.length,20*roomPlates.length)
    for(const [i,p] of roomPlates.entries()){
      const gain=quality==='low' ? p.lowGain??p.gain : p.gain
      assert.equal(table[i*20+3],Math.fround(gain))
      if(p.lowGain!==undefined)assert.ok(p.gain<p.lowGain && p.lowGain<0)
    }
    const {roomIndex:tags,position}=mesh.geometry.attributes
    assert.ok(tags.array instanceof Uint8Array && tags.count===position.count)
    const counts=new Uint16Array(roomPlates.length)
    for(let i=0;i<tags.count;i++){
      const id=tags.getX(i)
      if(!id)continue
      assert.ok(id<=roomPlates.length)
      const j=(id-1)*20
      const x=position.getX(i)-table[j],y=position.getY(i)-table[j+1],z=position.getZ(i)-table[j+2]
      assert.ok(Math.abs(x*table[j+8]+z*table[j+9])<.0001,'nonplanar room '+id)
      assert.ok(Math.abs(x*table[j+4]+z*table[j+5])<1 && Math.abs(y*table[j+6])<1,'outside room '+id)
      counts[id-1]++
    }
    const grids=quality==='low'?[6,9,16]:[6,9,25,36]
    assert.ok(counts.every(n=>grids.includes(n)),'missing or overlapping room')
    const home=scene.getObjectByName('Headland · home') as Mesh
    assert.ok(!home.geometry.hasAttribute('roomIndex'))
    const lining=home.material
    assert.ok(lining instanceof MeshBasicMaterial)
    const attic={...ShaderLib.basic,uniforms:{}} as Parameters<typeof lining.onBeforeCompile>[0]
    lining.onBeforeCompile(attic,{} as WebGLRenderer)
    assert.ok(attic.uniforms.dormerArt===shader.uniforms.roomMap)
    assert.ok(attic.uniforms.dormerReady===shader.uniforms.roomReady)
  } finally {
    system.dispose?.()
  }
})
