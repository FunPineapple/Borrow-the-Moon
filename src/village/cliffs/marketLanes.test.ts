import test from 'node:test'
import assert from 'node:assert/strict'
import { type Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from '../batch'
import { marketLanes } from './marketLanes'

for(const low of [false,true]){
  test('Both passages clear the home approach and the stair meets the upper street on '+(low?'low':'high'),()=>{
    const b=new Batch(low)
    marketLanes(b)
    // Six or twelve hollowed noses and two fractured edges cost 36/84
    // triangles. The joints in the two cheeks add another 36/60.
    const relief=low?36+36:84+60
    assert.ok(b.count<=(low?175:300)+relief,'alley triangle budget '+b.count)
    assert.equal(b.cursor('schist'),0)
    const drawing=b.finish()
    try {
      assert.equal(drawing.group.children.length,2)
      const levels=new Set<number>()
      let wall=Infinity,foot=Infinity
      for(const child of drawing.group.children){
        const p=(child as Mesh).geometry.getAttribute('position')
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
          assert.ok(z< -78.65&&z> -82.75,'alley crossed market seam or rear terrace')
          if(child.name==='Headland · joinery'&&x<12.3){
            const u=(x-10.32269)/.9*Math.cos(.09)-(z+79.86)/.88*Math.sin(.09)
            wall=Math.min(wall,u-1.36)
            foot=Math.min(foot,y)
          }
          if(y<4.07)continue
          const u=(x-14.672)/.9*Math.cos(.11)+(z+80.68)/.88*Math.sin(.11)
          assert.ok(Math.abs(u)>2.46,'object in the plinth or approach to No. 13')
          if(x<16)continue
          const a=(x-20.83109)/.9,c=(z+79.84)/.88
          assert.ok(a*Math.cos(.64)+c*Math.sin(.64)< -2.32||
            c*Math.cos(.64)-a*Math.sin(.64)>1.617,'step in fishmonger plinth')
          if(child.name==='Headland · stone'){
            const level=(y-4.05)*12/2.14
            if(Math.abs(level-Math.round(level))<.001)levels.add(Math.round(level))
          }
        }
      }
      assert.ok(wall>-.008&&wall<.002,'blade misses the net store '+wall)
      assert.ok(foot>4.056&&foot<=4.061,'oar misses flag '+foot)
      for(let i=1;i<=12;i++)assert.ok(levels.has(i),'missing stair level '+i)
    } finally {drawing.dispose()}
  })

  test('The side flight bears on stone up to the last tread and under every rail foot on '+(low?'low':'high'),()=>{
    const b=new Batch(low)
    marketLanes(b)
    const drawing=b.finish()
    try {
      const stone=drawing.group.getObjectByName('Headland · stone') as Mesh
      const posts=drawing.group.getObjectByName('Headland · joinery') as Mesh
      const ray=new Raycaster(),along=new Vector3(1.17,0,-3.205).normalize()
      const top=(x:number,z:number)=>{
        ray.ray.origin.set(x,7,z)
        ray.ray.direction.set(0,-1,0)
        const hit=ray.intersectObject(stone,false)[0]
        assert.ok(hit,'gap at '+x+','+z)
        return hit.point.y
      }
      const height=(u:number,t:number)=>top(16.82+1.17*t+u,-79.45-3.205*t)
      // Cross both cheek joints and the path over the middle of the stair.
      for(const u of [.099,.11,.32,.61,.93,1.116,1.127]){
        for(let j=0;j<320;j++){
          const t=(j+.5)/320,h=height(u,t)-4.05-2.14*t
          assert.ok(h>-.05&&h<.29,'open bed or raised kerb at '+u+','+t)
        }
      }
      let hollow=0
      for(let i=0;i<12;i++){
        for(const u of [.13,.41,.76,1.09]){
          const h=height(u,(i+.55)/12)
          assert.ok(Math.abs(h-4.05-2.14*(i+1)/12)<.035,'unsupported tread '+(i+1))
        }
        // Look uphill just below each nose. Compare the middle of the
        // actual riser with the chord between the two ends of the stone.
        const front=(u:number)=>{
          ray.ray.origin.set(16.82+u,4.05+2.14*i/12+.095,-79.45)
          ray.ray.origin.addScaledVector(along,-.1)
          ray.ray.direction.copy(along)
          const hit=ray.intersectObject(stone,false)[0]
          assert.ok(hit,'open riser '+(i+1))
          const inset=-79.45-hit.point.z-3.205*i/12
          assert.ok(Math.abs(inset)<.07,'displaced stone '+(i+1))
          return inset
        }
        const a=front(.143),c=front(1.083)
        if(front(.613)>(a+c)/2+.008)hollow++
      }
      assert.ok(hollow>=3,'lost the wear across the lower steps')
      const p=posts.geometry.getAttribute('position'),corners=new Set<string>()
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        const grade=4.05+2.14*(-79.45-z)/3.205
        if(x<16.8||Math.abs(y-grade-.248)>.02)continue
        const socket=top(x,z)-y
        assert.ok(socket>0&&socket<.05,'rail foot outside coping at '+x+','+z)
        corners.add(x+','+z)
      }
      assert.equal(corners.size,low?12:16)
    } finally {drawing.dispose()}
  })
}
