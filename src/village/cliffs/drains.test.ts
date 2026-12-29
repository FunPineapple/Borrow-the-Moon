import assert from 'node:assert/strict'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {Batch} from '../batch'
import {rainshed} from '../domestic'
import {market} from './market'

for(const low of [false,true])test('the market drains are bedded below the flags / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  market(b)
  const houses=[
    [10.32269,-79.86,.09,2.72,3.17,2.88,13,.198],
    [14.672,-80.68,-.11,4.84,3.84,4.11,11,.184]
  ]
  const outlets=houses.map(([x,z,yaw,w,d,h,seed,forward])=>{
    b.push(x,4.05,z,0)
    b.scale(.9,.86,.88)
    b.push(0,0,0,yaw)
    const frame=b.localFrame()
    rainshed(b,w,d,h,1.8,seed)
    b.pop()
    b.pop()
    return (offset:number)=>new Vector3(w*.5-.117,0,d*.5+.117+forward+offset).applyMatrix4(frame)
  })
  const model=b.finish()
  try{
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    function height(x:number,z:number){
      ray.ray.origin.set(x,4.075,z)
      const hit=ray.intersectObject(model.group,true)[0]
      assert.ok(hit,'hole through grate at '+[x,z])
      return hit.point.y
    }
    for(const x of [4.4,12.3,18.56,24.9]){
      for(let i=-3;i<=3;i++){
        const u=x+i*.077
        for(const v of [-.125,0,.125]){
          const top=height(u,-75.91+v)
          assert.ok(top>4.062&&top<4.064,'rib on the walking plane '+[u,v,top])
          if(i===3)continue
          const channel=height(u+.0385,-75.91+v)
          assert.ok(Math.abs(channel-4.053)<.0001,'stone through open slot '+[u,v,channel])
        }
      }
      for(const side of [-1,1]){
        const seat=height(x+.282*side,-75.91)
        const granite=height(x+.3*side,-75.91)
        assert.ok(Math.abs(seat-4.064)<.0001&&granite>seat&&granite<4.066)
      }
    }
    for(const point of outlets){
      const y=(v:number)=>{const p=point(v);return height(p.x,p.z)}
      const lip=y(.09),well=y(.066)
      assert.ok(lip>4.063&&lip<4.065,'downpipe drain sits flush')
      assert.ok(well>4.052&&well<4.053&&lip-well>.01,'clear opening under rain shoe')
    }
  }finally{model.dispose()}
})
