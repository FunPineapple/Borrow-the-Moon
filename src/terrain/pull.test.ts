import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual as same } from 'node:util'
import { Box3, BufferAttribute, DataTexture, Group, Mesh, ShaderLib, Vector3, type Material, type WebGLRenderer } from 'three'
import { createSim } from '../sim'
import { doorAnchors, IMPACT_DELAY } from './address'
import { addDoor } from './door'
import { addRuins } from './ruins'

// The street is trimmed in runs of 128 triangles. Only runs containing
// the hoop use its swept box, including for the reflected view.
function insideRuns(mesh:Mesh,base:BufferAttribute,current:BufferAttribute){
  const ix=mesh.geometry.index!.array,p=new Vector3()
  const {start,count}=current.updateRanges[0]
  const swing=mesh.geometry.userData.swing
  assert(swing?.bounds instanceof Box3)
  assert.equal(3*swing.first,start)
  assert.equal(3*swing.end,start+count)
  const moving=(i:number)=>3*i>=start&&3*i<start+count
  for(let j=0;j<ix.length;j+=384){
    const end=Math.min(j+384,ix.length)
    let first=j
    while(first<end&&!moving(ix[first]))first++
    if(first===end)continue
    const box=new Box3()
    for(let i=j;i<end;i++)box.expandByPoint(p.fromBufferAttribute(base,ix[i]))
    box.expandByScalar(.02).union(swing.bounds)
    for(let i=first;i<end;i++)if(moving(ix[i])){
      p.fromBufferAttribute(current,ix[i])
      assert(swing.bounds.containsPoint(p)&&box.containsPoint(p),'Ring outside swept trim bounds')
    }
  }
}

for(const quality of ['high','low'] as const)for(const door of [12,14] as const){
  test('Door '+door+' strikes, settles and stays still with reduced motion on '+quality,()=>{
    const root=new Group(),grit=new DataTexture()
    const pull=(door===12?addDoor:addRuins)({sim:createSim(),quality},root,grit)
    try {
      root.updateMatrixWorld()
      const mesh=root.getObjectByName(door===12?'The net loft | forged ironwork':'The old salt street')
      assert(mesh instanceof Mesh)
      // The relief catches the light through a local material uniform.
      // No extra geometry upload and no effect on the missing plaque.
      const shader={...ShaderLib.standard,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
      assert(!Array.isArray(mesh.material))
      mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
      const catchLight=()=>shader.uniforms.uPlateCatch.value as number
      assert.equal(catchLight(),0)
      assert.ok(shader.fragmentShader.includes('diffuseColor.r*uPlateCatch'))
      if(door===14)assert.notEqual(shader.uniforms.uLostPlate,shader.uniforms.uPlateCatch)
      const attrs=['position','normal','color'].map(name=>mesh.geometry.getAttribute(name) as BufferAttribute)
      const [p,n,c]=attrs,base=attrs.map(a=>a.clone())
      const versions=()=>attrs.map(a=>a.version)
      const idle=versions()
      const unchanged=(i:number)=>same(attrs[i].array,base[i].array)
      const restored=()=>assert([0,1,2].every(unchanged),'Rest pose changed')
      pull(0)
      pull(.7)
      assert(same(idle,versions()),'Idle upload')
      pull(.09)
      assert(!unchanged(0)&&!unchanged(1)&&unchanged(2))
      const {start,count}=p.updateRanges[0]
      assert(count>0&&count<3000&&count%3===0)
      function isolated(i:number){
        const attr=attrs[i],a=attr.array,b=base[i].array
        assert.equal(attr.updateRanges.length,1)
        assert.equal(attr.updateRanges[0].start,start)
        assert.equal(attr.updateRanges[0].count,count)
        assert(same(a.subarray(0,start),b.subarray(0,start)))
        assert(same(a.subarray(start+count),b.subarray(start+count)))
      }
      isolated(0)
      isolated(1)
      if(door===14)insideRuns(mesh,base[0],p)
      let heel=start/3
      for(let i=heel;i<(start+count)/3;i++)if(base[0].getY(i)<base[0].getY(heel))heel=i
      const world=(attr:BufferAttribute)=>new Vector3().fromBufferAttribute(attr,heel).applyMatrix4(mesh.matrixWorld)
      const rest=world(base[0])
      const travel=(t:number)=>{
        pull(t)
        return world(p).sub(rest).dot(doorAnchors[door].normal)
      }
      assert(travel(.09)>.03)
      assert.equal(catchLight(),0)
      const impact=travel(IMPACT_DELAY)
      assert.ok(catchLight()>0&&catchLight()<1)
      const counts=versions()
      let last=-1
      for(let i=14;i<=39;i++){
        pull(i/60)
        const light=catchLight()
        if(i>=18&&i<=22)assert.equal(light,1)
        if(i>22)assert.ok(light<=last)
        if(door===14)assert.equal(shader.uniforms.uLostPlate.value,0)
        last=light
      }
      assert.equal(catchLight(),0)
      assert.equal(c.version,counts[2])
      pull(IMPACT_DELAY)
      assert(impact<-.01&&impact>-.08)
      if(door===14)insideRuns(mesh,base[0],p)
      assert(travel(IMPACT_DELAY-.01)>impact+.001&&travel(IMPACT_DELAY+.01)>impact+.001)
      assert(travel(IMPACT_DELAY+.12)>0&&Math.abs(travel(.64))<.001)
      pull(.65)
      restored()
      const {version:pv}=p,{version:nv}=n
      pull(IMPACT_DELAY,true)
      assert(p.version===pv&&n.version===nv&&unchanged(0)&&unchanged(1))
      assert(c.getX(heel)>base[2].getX(heel))
      isolated(2)
      const warm=versions()
      pull(IMPACT_DELAY+.12,true)
      assert(same(warm,versions()),'Held tone uploaded twice')
      assert.equal(catchLight(),1)
      pull(.09,false)
      assert(unchanged(2)&&!unchanged(0))
      pull(IMPACT_DELAY,true)
      assert(unchanged(0)&&unchanged(1)&&!unchanged(2))
      pull(0,true)
      restored()
      pull(IMPACT_DELAY)
      assert.equal(travel(IMPACT_DELAY),impact,'Accumulated rotation')
      assert.ok(catchLight()>0)
      pull(0)
      assert.equal(catchLight(),0)
      restored()
    } finally {
      root.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();o.material.dispose()}})
      grit.dispose()
    }
  })
}
