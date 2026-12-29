import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh, MeshLambertMaterial, ShaderLib, Vector3, type WebGLRenderer} from 'three'
import {Batch} from '../batch'
import {pierLight, tableLight} from './lamps'
import {dressQuay} from './quayLight'

for(const low of [false,true])test('The flame sees the inside of the folded metal on '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  const sample=()=>b.tri([0,0,0],[1,0,0],[0,1,0],0x335566,'joinery')
  sample()
  b.markMetal(sample)
  b.tri([0,0,0],[1,0,0],[0,1,0],0x898989)
  pierLight(b,11.63,2.663,-68.426,1.64)
  const cart=b.cursor('joinery')
  b.push(9.3,4.066,-74.65,-.32)
  const wick=new Vector3(.733,1.317,.365).applyMatrix4(b.localFrame())
  tableLight(b,.733,1.115,.365,-.35)
  b.pop()
  const model=b.finish(), dispose=dressQuay(model.group,{value:1},low)
  try{
    const mesh=model.group.getObjectByName('Headland · joinery')
    assert.ok(mesh instanceof Mesh)
    const g=mesh.geometry, lamps=g.getAttribute('harborLamps')
    const position=g.getAttribute('position'), normal=g.getAttribute('normal')
    assert.ok(lamps.normalized && lamps.itemSize===3 && lamps.array instanceof Uint8Array)
    for(let i=0;i<6;i++)assert.equal(lamps.getZ(i),i<3?0:1)
    const ray=new Vector3(), n=new Vector3(), jet=new Vector3(11.63,4.303,-68.426)
    for(const [start,end,source] of [[6,cart,jet],[cart,lamps.count,wick]] as const) {
      let positive=0, negative=0
      for(let i=start;i<end;i++) {
        const tag=Math.round(lamps.getZ(i)*255)
        assert.ok(tag>=143&&tag<=239,'fixture collided with the metal or wood code')
        ray.fromBufferAttribute(position,i).sub(source).negate()
        if(Math.abs(ray.y)>.28)assert.equal(tag,191,'direct flame reached the stem or flue')
        if(Math.abs(ray.y)>.16)continue
        const incidence=ray.normalize().dot(n.fromBufferAttribute(normal,i))
        if(incidence>.5){assert.ok(tag>191);positive++}
        if(incidence<-.5){assert.ok(tag<191);negative++}
      }
      assert.ok(positive>0 && negative>0,'missing a side of a fitting')
    }
    const compile=(name:string)=>{
      const object=model.group.getObjectByName('Headland · '+name)
      assert.ok(object instanceof Mesh && object.material instanceof MeshLambertMaterial)
      const material=object.material as MeshLambertMaterial
      const shader={...ShaderLib.lambert,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
      material.onBeforeCompile(shader,{} as WebGLRenderer)
      assert.ok(shader.vertexShader.includes('runoff=harborLamps.z'))
      return shader.fragmentShader
    }
    const source=compile('joinery')
    assert.ok(source===compile('stone'),'joinery should share the wall program')
    const cast=source.indexOf('vec3 baseMetal=')
    assert.ok(cast>0 && source.slice(cast,source.indexOf('#include <color_fragment>')).includes('vColor.rgb'))
    assert.ok(source.indexOf('burnerFace=clamp')>source.indexOf('#include <normal_fragment_begin>'))
  }finally{dispose();model.dispose()}
})
