import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { roadX } from '../../layout'
import { salvage } from './salvage'

for(const low of [false,true]) {
  test('post lashings bear against oak and the mooring line has no open joint on '+(low?'low':'high'),()=>{
    const positions:number[]=[],indices:number[]=[],alloy:number[]=[]
    const posts:Vector3[]=[]
    salvage(low,(a,b,w,h)=>{
      if(w===.087 && h===.085)posts.push(b.clone())
    },{positions,indices,alloy,colors:[],uv:[]})
    assert.equal(posts.length,5)
    const point=new Vector3()
    for(const post of posts){
      // All five posts have the same 15 mm chamfer. Allow compression
      // against any face, but a rope cannot run through the post core.
      let gap=Infinity
      for(let i=0;i<alloy.length;i++){
        if(alloy[i]!==3)continue
        point.fromArray(positions,3*i).sub(post)
        if(point.y>0||point.y<-.39)continue
        const x=Math.abs(point.x),z=Math.abs(point.z)
        gap=Math.min(gap,Math.max(x-.0425,z-.0435,(x+z-.071)*Math.SQRT1_2))
      }
      assert(gap>=-.006&&gap<=.001,'bad lashing contact at '+post.toArray()+' gap '+gap)
    }

    // The top winding and hanging end use separate UVs. After welding
    // matching positions, every edge at their junction must be shared.
    const x=roadX(-46.27)+2.21
    const vertices=alloy.map((tag,i)=>{
      if(tag!==3)return
      point.fromArray(positions,3*i)
      if(Math.abs(point.x-x)<.045 && point.y>1.804 && point.z> -46.23)return point.toArray().join(',')
    })
    const edges=new Map<string,number>()
    for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
      const a=vertices[indices[i+j]],b=vertices[indices[i+(j+1)%3]]
      if(!a||!b)continue
      const key=a<b?a+'|'+b:b+'|'+a
      edges.set(key,(edges.get(key)??0)+1)
    }
    assert(edges.size>0,'missing line at the bollard')
    for(const degree of edges.values())assert.equal(degree,2,'open edge in the bollard rope')
  })
}
