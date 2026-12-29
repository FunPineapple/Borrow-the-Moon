import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, type Mesh } from 'three'
import { Batch } from '../batch'
import { tackle } from './tackle'
import { wicker } from './wicker'

for(const low of [false,true])test('the two coils keep their spacing and the hawser bears on both horns / '+(low?'low':'high'),()=>{
  for(const build of [wicker,tackle]){
    const b=new Batch(low)
    build(b)
    const model=b.finish()
    try{
      const g=(model.group.getObjectByName('Headland · joinery') as Mesh).geometry
      const p=g.getAttribute('position'),uv=g.getAttribute('uv'),n=g.getAttribute('normal')
      const sides=low?6:9
      const rings:Vector3[]=[],v=new Vector3(),q=new Vector3()
      const contacts=[0,0]
      let ground=Infinity
      for(let i=0;i<p.count;i++){
        // The circumferential UV cut has two coincident edges. Lighting
        // must be continuous here, including below the crossed turns.
        if(Math.abs(32*uv.getX(i)-31.125)>.001)continue
        const last=i+sides
        assert.ok(Math.abs(32*uv.getX(last)-31.875)<.001)
        assert.equal(uv.getY(i),uv.getY(last))
        for(const field of [p,n]){
          v.fromBufferAttribute(field,i)
          q.fromBufferAttribute(field,last)
          assert.equal(q.distanceToSquared(v),0)
        }
        const centre=new Vector3()
        for(let j=0;j<sides;j++){
          q.fromBufferAttribute(p,i+j)
          centre.add(q)
          v.fromBufferAttribute(n,i+j)
          assert.ok(Math.abs(v.length()-1)<.01,'collapsed normal')
          const {x,y,z}=q,d=Math.abs(z+65.73)
          ground=Math.min(ground,y)
          if(d<=.133 || d>=.26 || y<3.44)continue
          // Side profile of the horn, from the foot to the upsweep.
          const a=Math.min(1,(d-.133)/.059),c=Math.max(0,(d-.192)/.068)
          const dx=x-(19.556-.005*a-.012*c),dy=y-(3.551+.013*(d/.343)**4)
          const r=Math.hypot(dx/(.044-.005*a-.004*c),dy/(.041-.004*a-.005*c))
          assert.ok(r>.9,'the eye entered the casting')
          if(r<1.08)contacts[z+65.73>0?0:1]++
        }
        rings.push(centre.multiplyScalar(1/sides))
      }
      assert.ok(ground>=2.098&&ground<2.106,'the bottom turn must lie on the flags')
      if(build===wicker)assert.ok(contacts.every(t=>t>=2),'a turn lifted off a horn')
      // Skip neighbours on the same bend. Leave room for 16% compression
      // of the section where the two layers of the coil cross each other.
      const diameter=build===wicker?.042:.046
      assert.ok(rings.length>260)
      for(let i=0;i<rings.length;i++){
        let along=0
        for(let j=i+1;j<rings.length;j++){
          along+=rings[j].distanceTo(rings[j-1])
          if(along>2.25*diameter)
            assert.ok(rings[i].distanceToSquared(rings[j])>(.84*diameter)**2,'interpenetrating turns')
        }
      }
    }finally{model.dispose()}
  }
})
