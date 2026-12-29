import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, MeshStandardMaterial, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { Batch } from './batch'
import { cottage } from './shed'
import { threshold } from './threshold'

// The shader selects the projected stops from the existing quad UVs.
// Check the cut list, including the two panes sharing each meeting rail.
for(const low of [false,true])test('six front sashes keep distinct cuts through a swing / '+(low?'low':'high'),()=>{
  const batch=new Batch(low)
  batch.push(14*.973+1.05,4.05,-80.68,0)
  batch.scale(.9,.86,.88)
  cottage(batch,-.11,4.84,3.84,4.11,11,true,true)
  batch.pop()
  const model=batch.finish()
  try {
    const pane=model.group.getObjectByName('Headland · pane') as Mesh
    const mat=pane.material as MeshStandardMaterial
    const shader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0]
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    const frame=shader.uniforms.sashFrame.value as Matrix4
    assert.ok(frame.equals(batch.answeringSash!.clone().invert()))
    assert.equal(shader.fragmentShader.match(/textureLod\(cloudTransfer/g)?.length,1)
    const position=pane.geometry.getAttribute('position'), uv=pane.geometry.getAttribute('uv')
    const swing=threshold(batch,model.group), p=new Vector3()
    function cut(i:number) {
      p.fromBufferAttribute(position,i).applyMatrix4(frame)
      p.x-=1.4762
      if(Math.abs(p.x)<=.8||Math.abs(p.x)>=2||Math.abs(p.z)>=.55||p.y<=-2.6||p.y>=2.3)return ''
      const loft=p.y>1
      const x=loft?(p.x<0?-1.1428:1.1858):Math.sign(p.x)*1.4762
      const y=loft?1.79:p.y< -1?-1.99:0
      const across=p.x-x-(32*uv.getX(i)-.5)*(loft?.229:.352)
      const above=p.y-y-(32*uv.getY(i)-.5)*(loft?.28:.50)
      assert.ok(Math.min(Math.abs(across),Math.abs(above))>.04,'ambiguous sash cut')
      return [x,y,Math.sign(across),Math.sign(above)].join('/')
    }
    for(const open of [0,.35,.75,1,0]) {
      swing(open)
      const cuts=new Set<string>()
      for(let i=0;i<position.count;i+=4) {
        const key=cut(i)
        for(let k=1;k<4;k++)assert.equal(cut(i+k),key,'split pane')
        if(!key)continue
        assert.ok(!cuts.has(key),'a fanlight or gable entered a front sash')
        cuts.add(key)
      }
      assert.equal(cuts.size,24)
    }
  } finally {model.dispose()}
})
