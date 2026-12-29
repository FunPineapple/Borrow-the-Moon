import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh } from 'three'
import { tidemarkGround } from '../../terrain/tidemark/ground'
import { Batch } from '../batch'
import { formation } from './formation'
import { waterfront } from './waterfront'

for(const low of [false,true]) {
  const quality=low?'low':'high'
  test('Every uploaded granite vertex belongs to a face on '+quality,()=>{
    const g=formation(low), sky=formation(low,true)
    try {
      const live=g.index!.array, full=sky.index!.array
      const p=g.getAttribute('position')
      assert.equal(live.length,full.length)
      assert.equal(new Set(live).size,p.count)
      assert.ok(p.count<sky.getAttribute('position').count)
      for(const key of ['position','normal','weather']){
        const a=g.getAttribute(key).array,b=sky.getAttribute(key).array
        for(let i=0;i<live.length;i++)for(let j=0;j<3;j++)
          assert.equal(a[3*live[i]+j],b[3*full[i]+j])
      }
      // Wind can move the tops by .035 m times the bend vector.
      g.computeBoundingSphere()
      const {center,radius}=g.boundingSphere!, mask=g.getAttribute('weather')
      for(let i=0;i<p.count;i++)if(mask.getZ(i)>.5)
        assert.ok(Math.hypot(p.getX(i)-center.x,p.getY(i)-center.y,p.getZ(i)-center.z)+.038<radius)
    }finally{g.dispose();sky.dispose()}
  })

  test('Open granite edges under the eastern jetty terminate in the shelf on '+quality,()=>{
    const g=formation(low)
    try {
      const {height}=tidemarkGround(low)
      const p=g.getAttribute('position'), index=g.index!.array
      const edges=new Map<number,number>()
      // Stop west of the continuous cliff grid. A single incident face
      // identifies an open edge on the outermost course of the talus.
      for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
        const a=index[i+j], b=index[i+(j+1)%3]
        if(p.getY(a)>-1.9||p.getY(b)>-1.9||p.getX(a)>28||p.getX(b)>28||
          p.getX(a)<=20.75||p.getX(b)<=20.75||
          p.getZ(a)<-65||p.getZ(b)<-65)continue
        const key=Math.min(a,b)*p.count+Math.max(a,b)
        edges.set(key,(edges.get(key)??0)+1)
      }
      let east=0
      for(const [key,count] of edges)if(count===1){
        const a=Math.floor(key/p.count),b=key%p.count
        east++
        for(const t of [0,.25,.5,.75,1]){
          const x=p.getX(a)*(1-t)+p.getX(b)*t, z=p.getZ(a)*(1-t)+p.getZ(b)*t
          const y=p.getY(a)*(1-t)+p.getY(b)*t
          assert.ok(y<height(x,z),'Exposed rock foot at '+[x,y,z].join(', '))
        }
      }
      assert.ok(east>40)
    } finally {g.dispose()}
  })

  test('Jetty piles penetrate the triangulated shelf on '+quality,()=>{
    const batch=new Batch(low)
    waterfront(batch)
    const model=batch.finish()
    try {
      const {height}=tidemarkGround(low)
      const mesh=model.group.getObjectByName('Headland · joinery') as Mesh
      const p=mesh.geometry.getAttribute('position')
      let count=0,clearance=Infinity
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        if(y> -3||z< -63||z> -61.7)continue
        count++
        clearance=Math.min(clearance,height(x,z)-y)
      }
      assert.ok(count>=16*8*2)
      assert.ok(clearance>0,'Minimum jetty pile embedment '+clearance)
    } finally {model.dispose()}
  })
}
