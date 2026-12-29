import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4, Vector3} from 'three'
import {aperture,sashFlux} from './windowSpill'

const shape={w:.82,h:1,rail:-.165}
const sash=aperture(new Matrix4(),.19,.11,shape)
const facing=(x:number,y:number,z:number,nz=-1)=>{
  const u=sash.x-x,v=sash.y-y
  return sashFlux(sash,u,v,-z,0,0,nz,u*u+v*v+z*z)
}

test('direct light reaches the inward face, with separate shadows for rail, bar and sill',()=>{
  // Evaluate a receiver 112 mm from the glass. The ray to its lamp
  // intersects the pane halfway along the line.
  const lit=facing(.19,.11,.112)
  assert.ok(lit>4*facing(.19,.11,.112,1))
  assert.ok(facing(-.19,.11,.112)<lit*.39)
  assert.ok(facing(.19,2*shape.rail-.11,.112)<lit*.31)
  assert.ok(facing(.19,-.61,-.12)<facing(.19,.61,-.12)*.2)
  assert.equal(facing(.19,.11,-.41),0)
  assert.ok(facing(.19,.11,.45)>facing(.19,.11,1.3))
})

test('lamp is registered to a scaled and rotated reveal, independent of parcel translation',()=>{
  const t=new Matrix4().makeRotationY(1.13).scale(new Vector3(.82,.74,1.22)).setPosition(17,5,-68)
  const a=aperture(t,.19,.11,shape)
  const expected=aperture(new Matrix4(),.19*.82,.11*.74,{w:.82*shape.w,h:.74,rail:shape.rail*.74})
  const rotation=new Matrix4().makeRotationY(1.13)
  for(const [u,v,w] of [[.06,.04,.08],[.12,-.11,-.225],[-.24,.39,-.11],[.47,.24,-.01]]){
    const n=new Vector3(.23,.51,-.69).normalize()
    const d2=u*u+v*v+w*w
    const ref=sashFlux(expected,u,v,w,n.x,n.y,n.z,d2)
    const d=new Vector3(u,v,w).applyMatrix4(rotation)
    n.applyMatrix4(rotation)
    const measured=sashFlux(a,d.x,d.y,d.z,n.x,n.y,n.z,d2)
    assert.ok(Math.abs(measured-ref)<1e-12)
  }
})

test('a splayed jamb catches more light on its return, and only installed bars cast shadows',()=>{
  const jamb=(nx:number)=>sashFlux(sash,sash.x-sash.halfW,0,.09,nx,0,0,
    (sash.x-sash.halfW)**2+.09**2)
  assert.ok(jamb(-1)>1.5*jamb(1))
  const received=(y:number,cut:Partial<typeof shape>&{single?:boolean,transom?:boolean,extra?:boolean})=>{
    const glass=aperture(new Matrix4(),0,y,{...shape,...cut})
    return sashFlux(glass,0,0,-.12,0,0,-1,.12**2)
  }
  assert.ok(received(.11,{single:true})>1.75*received(.11,{}))
  assert.ok(received(-.26,{transom:true})>1.75*received(-.26,{}))
  assert.equal(received(.11,{transom:true}),received(.11,{}))
  assert.ok(received(.237,{single:true,extra:true})<.6*received(.237,{single:true}))
})
