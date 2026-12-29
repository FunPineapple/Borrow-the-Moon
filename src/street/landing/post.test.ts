import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { refugeHalf, roadX } from '../../layout'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'

for(const quality of ['high','low']) {
  test('landing posts keep grain scale through the bevels and seat their fittings on '+quality,()=>{
    const scene=new Scene(),stone=new MeshStandardMaterial()
    const system=createRefuges({scene,quality,sim:createSim()} as unknown as Context,stone)
    try{
      const g=(scene.children[0] as Mesh).geometry
      const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv')
      const tag=g.getAttribute('alloy'),used=new Uint8Array(p.count)
      for(const i of g.index!.array)used[i]=1
      const a=new Vector3(),b=new Vector3()
      function inspect(x:number,z:number,tower=false) {
        const near:number[]=[]
        for(let i=0;i<p.count;i++)if(used[i]&&Math.abs(p.getZ(i)-z)<.063&&Math.abs(p.getX(i)-x)<.063)near.push(i)
        // Find the sawn end independently of collar height and seed.
        const end=near.filter(i=>tag.getX(i)===-1).sort((a,b)=>p.getY(b)-p.getY(a)).slice(0,8)
        assert.equal(end.length,8)
        const head=new Vector3()
        for(const i of end)head.add(a.fromBufferAttribute(p,i))
        head.multiplyScalar(1/8)
        assert.ok(Math.hypot(head.x-x,head.z-z)<.00001,'shifted upright at '+z)
        const y=head.y
        const ring=near.filter(i=>tag.getX(i)===0&&Math.abs(p.getY(i)-y)<.004)
          .sort((a,b)=>uv.getX(a)-uv.getX(b))
        assert.equal(ring.length,9,'missing timber seam at '+z)
        for(let j=0;j<8;j++){
          const i=ring[j],k=ring[j+1]
          const metres=a.fromBufferAttribute(p,i).distanceTo(b.fromBufferAttribute(p,k))
          const scale=metres/(uv.getX(k)-uv.getX(i))
          assert.ok(scale>.145&&scale<.17,'distorted grain on face '+j+' at '+z)
        }
        for(const attr of [p,n]){
          a.fromBufferAttribute(attr,ring[0])
          b.fromBufferAttribute(attr,ring[8])
          assert.ok(a.distanceTo(b)<.00001,'open timber seam at '+z)
        }
        const cap=near.filter(i=>p.getY(i)>y-.04&&tag.getX(i)>.27&&tag.getX(i)<=1)
        const h=cap.map(i=>p.getY(i)-y)
        const radius=cap.map(i=>Math.hypot(p.getX(i)-x,p.getZ(i)-z))
        assert.ok(Math.abs(Math.min(...h)+(tower?.034:.002))<.00001,'loose hem at '+z)
        assert.ok(Math.abs(Math.max(...h)-(tower?.01:.044))<.00001,'bad crown height at '+z)
        assert.ok(Math.max(...radius)>.055&&Math.max(...radius)<.06,'bad rim clearance at '+z)
        assert.ok(h.some(t=>Math.abs(t-(tower?-.014:.018))<.004),'missing pins at '+z)
        if(tower&&quality==='high'){
          const chips=near.filter(i=>p.getY(i)>y-.113&&Math.abs(tag.getX(i)-.51)<.00001)
          const paint=near.filter(i=>p.getY(i)>y-.115&&Math.abs(tag.getX(i)-.18)<.00001)
          const front=Math.max(...paint.map(i=>p.getZ(i)))
          for(const side of [-1,1]){
            const offsets=chips.filter(i=>side*(p.getX(i)-x)>0).map(i=>p.getZ(i)-front)
            assert.ok(Math.min(...offsets)<0&&Math.max(...offsets)>0&&Math.max(...offsets)<.001,
              'unseated enamel at '+z)
          }
        }
      }
      for(const site of [-21,-41,-56]) {
        const z=site-refugeHalf(site)+.006
        for(const x of [.27,2.49])inspect(roadX(z)+x,z)
      }
      for(const [site,x] of [[-26,1.992],[-26,2.564],[-31,2.12],[-36,.795],[-36,2.27]]) {
        inspect(roadX(site-.308)+x,site-(site===-26?.538:.308),true)
      }
    }finally{
      system.dispose?.()
      stone.dispose()
    }
  })
}
