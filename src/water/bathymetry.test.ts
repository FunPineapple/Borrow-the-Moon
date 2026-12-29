import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COURT, roadWidth, roadX } from '../layout'
import { tideMesh } from './bathymetry'

for(const low of [false,true])test('the tide and court share one continuous grid on '+(low?'low':'high'),()=>{
  const mesh=tideMesh(low)
  const p=mesh.attributes.position, pool=mesh.attributes.pool, index=mesh.index!
  const n=p.count
  let court=0, gate=0, area=0
  const used=new Uint8Array(n)
  const edges=new Map<number,number>()
  function inset(i:number){
    const x=p.getX(i),z=p.getZ(i)
    return Math.max(COURT.left-x,x-COURT.right,COURT.far-z,z-COURT.near)
  }
  // Each interior edge must be shared by exactly two faces with opposite
  // directions. Vertical displacement cannot separate a shared vertex.
  function edge(a:number,b:number){
    const key=Math.min(a,b)*n+Math.max(a,b), sign=a<b?1:-1
    const previous=edges.get(key)
    if(previous===undefined)edges.set(key,sign)
    else if(previous===-sign)edges.set(key,0)
    else throw Error('repeated edge '+a+' to '+b)
  }
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    used[a]=used[b]=used[c]=1
    const x=p.getX(a),z=p.getZ(a)
    const twice=(p.getZ(b)-z)*(p.getX(c)-x)-(p.getX(b)-x)*(p.getZ(c)-z)
    if(!(twice>0))throw Error('inverted triangle at '+x+','+z)
    // All interpolation between the two heads stays in the wall core.
    if(pool.getX(a)!==pool.getX(b) || pool.getX(a)!==pool.getX(c))
      for(const i of [a,b,c])assert.ok(Math.abs(inset(i))<.06001)
    area+=twice/2
    edge(a,b);edge(b,c);edge(c,a)
  }
  for(const [key,sign] of edges){
    if(!sign)continue
    const a=Math.floor(key/n),b=key%n
    const x=p.getX(a),z=p.getZ(a)
    if(Math.abs(x)===370 && x===p.getX(b))continue
    if(Math.abs(z)===370 && z===p.getZ(b))continue
    throw Error('open edge at '+x+','+z)
  }
  for(let i=0;i<n;i++){
    const x=p.getX(i),z=p.getZ(i)
    const inside=x>COURT.left && x<COURT.right && z>COURT.far && z<COURT.near
    if(!used[i] || pool.getX(i)!==Number(inside))throw Error('unowned station at '+x+','+z)
    if(inside)++court
    if(x>4.52 && x<6.35 && Math.abs(z-COURT.near)<.07){
      assert.ok(Math.abs(z-COURT.near)<.021)
      ++gate
    }
  }
  assert.ok(gate>=10)
  assert.ok(index.array instanceof Uint16Array)
  assert.equal(court,(low?21:37)**2)
  assert.ok(Math.abs(area-740*740)<.0001)
  // Both sides of each .240–.263 m half-width cap and both returns.
  const missing=new Set<string>()
  const key=(x:number,z:number)=>Math.fround(x)+','+Math.fround(z)
  for(const d of [-.294,-.206,.206,.294]){
    missing.add(key(COURT.left+d,-10))
    missing.add(key(COURT.right+d,-10))
    missing.add(key(COURT.left+1,COURT.far+d))
    missing.add(key(COURT.right-5/3,COURT.near+d))
  }
  // The first hollow follows the mortar rows. The two samples at 80
  // and 160 mm inboard put the changing head beneath each curb.
  for(let j=0;j<=27;j++){
    const z=-6.5+j*.125,x=roadX(z),h=roadWidth(z)*.5
    for(let i=0;i<20;i++)missing.add(key(x+(2*h-.53)*((i+.5)/20-.5),z))
    for(const side of [-1,1])for(const d of [.26,.16,.08,-.02])
      missing.add(key(x+side*(h-d),z))
  }
  for(let i=0;i<n && missing.size;i++)missing.delete(key(p.getX(i),p.getZ(i)))
  assert.equal(missing.size,0)
  mesh.dispose()
})
