import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {Mesh, Raycaster, Vector3} from 'three'
import {Batch} from '../batch'
import {pierLight, tableLight} from './lamps'
import {practicals} from './practicalMap'

// Project the bearings and limiting slopes used by the shader through
// the actual ironwork. The depth baker excludes this part of each lamp.
const shader=readFileSync(new URL('./quayLight.ts',import.meta.url),'utf8')
function pairs(name:string){
  const start=shader.indexOf('vec2 '+name+'=oil?')
  assert.ok(start>=0,'missing lamp '+name)
  const line=shader.slice(start,shader.indexOf(';',start))
  return [...line.matchAll(/vec2\(([\d.]+),([\d.]+)\)/g)].map(m=>[Number(m[1]),Number(m[2])])
}

for(const low of [false,true])test('Quay lamp projections fit their frames on '+(low?'low':'high'),()=>{
  const axis=pairs('axis'),lip=pairs('lip')
  assert.equal(axis.length,2)
  assert.equal(lip.length,4)
  const batch=new Batch(low)
  pierLight(batch,11.63,2.663,-68.426,1.64)
  tableLight(batch,11.715,3.03,-66.98)
  pierLight(batch,10.66,4.05,-64.21,1.92)
  const model=batch.finish()
  try{
    const metal=model.group.getObjectByName('Headland · joinery')
    assert.ok(metal instanceof Mesh)
    for(const row of [0,2,3]){
      const [x,y,z]=practicals[row], origin=new Vector3(x,y,z)
      const oil=row===2,n=oil?4:6,[c,s]=axis[oil?0:1]
      assert.ok(Math.abs(Math.hypot(c,s)-1)<.00001)
      const blocked=(a:number,slope=0)=>{
        const dir=new Vector3(Math.sin(a),slope,Math.cos(a)).normalize()
        return new Raycaster(origin,dir,.04,.324).intersectObject(metal,false).length>0
      }
      for(let i=0;i<n;i++){
        const a=Math.atan2(s,c)+2*Math.PI*i/n, middle=a+Math.PI/n
        const id=' at lamp '+row+', pane '+i
        assert.ok(blocked(a)&&!blocked(middle),'bar shadow'+id)
        for(const sign of [-1,1]){
          const [radius,height]=lip[(oil?0:2)+(sign>0?1:0)]
          const limit=sign*height/radius
          assert.ok(!blocked(middle,limit*.75)&&blocked(middle,limit*1.25),'lip shadow'+id)
        }
      }
      if(oil)assert.ok(blocked(Math.PI/2)&&blocked(-Math.PI/2),'guard shadow')
    }
  }finally{model.dispose()}
})
