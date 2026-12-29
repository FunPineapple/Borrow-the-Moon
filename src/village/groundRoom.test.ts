import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Ray, Vector3 } from 'three'
import { Batch } from './batch'
import { groundRoom } from './groundRoom'

for(const low of [false,true])test('depth and clearances of both rooms beside the hall / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  for(const west of [true,false]){
    b.push(west?-1.4762:1.4762,1.21,0,0)
    b.room(west?4:5,()=>groundRoom(b,west))
    b.pop()
  }
  const model=b.finish()
  try{
    const g=(model.group.getObjectByName('Headland · home') as Mesh).geometry
    const p=g.getAttribute('position'),bands=g.getAttribute('homeBand'),ix=g.index!
    assert.ok(ix.count/3<=(low?350:675),'furniture exceeded the two-room budget')
    const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i))
    const u=new Vector3(),v=new Vector3(),hit=new Vector3(),ray=new Ray()
    const faces:Vector3[][]=[]
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i),c=ix.getX(i+1),d=ix.getX(i+2),band=bands.getX(a)
      assert.ok((band===4||band===5)&&bands.getX(c)===band&&bands.getX(d)===band)
      const tri=[points[a],points[c],points[d]]
      assert.ok(u.subVectors(tri[1],tri[0]).cross(v.subVectors(tri[2],tri[0])).lengthSq()>1e-13)
      for(const q of tri){
        assert.ok(q.y>=.2499&&q.y<=2.5901&&q.z<=-.1949,'outside interior')
        if(band===4)assert.ok(q.x>=-2.2401&&q.x<=-1.0549&&q.z>=-1.3401,'west partition')
        else assert.ok(q.x>=1.0199&&q.x<=2.2401&&q.z>=-3.5801,'east partition')
      }
      faces.push(tri)
    }
    function depth(x:number,y:number,dx=0,dy=0){
      ray.origin.set(x,y,0)
      ray.direction.set(dx,dy,-1).normalize()
      let z=-Infinity
      for(const [a,c,d] of faces)if(ray.intersectTriangle(a,c,d,false,hit))z=Math.max(z,hit.z)
      return z
    }
    // Both of the former opaque backings were 29 mm ahead of the facade.
    assert.ok(Math.abs(depth(-1.4762,1.33)+1.34)<1e-4,'the west reveal was sealed')
    assert.ok(Math.abs(depth(1.4762,1.55)+3.58)<1e-4,'the long room was sealed')
    for(const x of [-1.72,-1.55,-1.39,-1.22])for(const y of [.83,1.19,1.44,1.61]){
      assert.ok(depth(x,y)<-.76,'a furnishing blocks the watcher')
    }
    // Trace to the middle of the flame from the portrait hinge
    // and wide follow eyes. Its image must move within the opening.
    const stops=[]
    for(const [x,y,z] of [[.119,2.634,6.285],[2.623,2.878,6.668]]){
      const dx=(1.601-x)/(z+.458),dy=(1.224-y)/(z+.458)
      const at=x+z*dx,above=y+z*dy
      stops.push(at+.143*dx)
      const reach=depth(at,above,dx,dy)
      assert.ok(reach<-.441&&reach>-.459,'the chimney hides its wick')
    }
    assert.ok(stops[0]>1.4932&&stops[1]<1.8212&&stops[1]-stops[0]>.08,'lamp lost its parallax')
    // Check the exposed wick, the widest part of the flame and the
    // gap beneath the rim independently of the colour shader.
    const radius=(q:Vector3)=>Math.hypot(q.x-1.601,q.z+.458)
    const flame=points.filter(q=>q.y>1.1919&&q.y<1.27&&radius(q)<.022)
    assert.ok(flame.some(q=>Math.abs(q.y-1.219)<1e-5&&Math.abs(radius(q)-.015)<1e-5))
    assert.ok(flame.some(q=>q.y>1.2659&&q.x>1.606),'missing flame tip')
    assert.ok(flame.every(q=>radius(q)<.0151&&q.y<1.2661),'flame exceeds its light source')
    assert.ok(depth(1.601,1.185)>-.459,'missing wick')
    assert.ok(depth(1.601,1.32)<-.458,'chimney obstructed')
    assert.ok(depth(1.601,1.422)>-.438,'missing front rim')
    for(const q of points){
      if(q.y>1.1781&&q.y<1.428&&radius(q)<.10){
        assert.ok(radius(q)<=.0681,'oversize chimney')
        if(q.y>1.267)assert.ok(radius(q)>=.0279,'glass inside the ignition selector')
      }
      const bottle=Math.hypot(q.x-1.305,q.z+.386)
      if(q.y>.922&&q.y<1.168&&bottle<.08)assert.ok(bottle<=.0441,'bottle outside its shadow')
    }
    for(const [x,z,r] of [[1.601,-.458,.089],[1.305,-.386,.044],[1.184,-.43,.034]]){
      const foot=points.some(q=>Math.abs(q.y-.921)<1e-5&&Math.abs(Math.hypot(q.x-x,q.z-z)-r)<1e-5)
      assert.ok(foot,'a foot has lifted off the table')
    }
  }finally{model.dispose()}
})
