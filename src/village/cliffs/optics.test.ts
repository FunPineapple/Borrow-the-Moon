import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, Vector3 } from 'three'
import { installGlass } from './optics'

test('Packed glass planes keep straight returns and the reflected jet inside each pane',()=>{
  const group=new Group(), dispose=installGlass(group)
  try {
    const shell=group.children[0]
    assert.ok(shell instanceof Mesh)
    const g=shell.geometry, p=g.getAttribute('position'), origin=g.getAttribute('origin')
    const plane=g.getAttribute('facet')
    assert.ok(plane?.normalized && plane.itemSize===4)
    assert.equal(p.count,94*4)
    assert.equal(plane.array.byteLength,p.count*8)
    assert.equal(g.index!.count,94*6)
    let worstFit=0,worstShift=0,worstRay=0
    for(let i=0;i<p.count;i+=4) {
      const centre=new Vector3().fromBufferAttribute(origin,i)
      const [a,b,c,d]=[0,1,2,3].map(j=>new Vector3().fromBufferAttribute(p,i+j).sub(centre))
      const axis=new Vector3().fromBufferAttribute(plane,i)
      const radius=plane.getW(i)*.25/axis.length()
      const n=axis.normalize(), tangent=new Vector3(n.z,0,-n.x)
      const half=origin.getW(i), gas=half>.15, slope=Math.tan(Math.PI/(gas?6:8))
      const across=(v:Vector3)=>v.dot(tangent)/((radius-n.y*v.y)*slope)
      for(const v of [a,b,c,d])worstFit=Math.max(worstFit,Math.abs(v.dot(n)-radius))
      // Opposite sides of the diagonal used to have different UV gradients.
      for(const h of [.03,.27,.55,.87,.98])for(const u of [-.82,.17,.72]){
        const v=a.clone().lerp(d,h).lerp(b.clone().lerp(c,h),.5+.5*u)
        worstShift=Math.max(worstShift,Math.abs(across(v)-u))
      }
      // Construct the mirror image from the actual triangle rather than
      // the packed data. Send three sightlines back via the packed plane.
      const normal=b.clone().sub(a).cross(d.clone().sub(a)).normalize()
      const flame=new Vector3(0,gas?.168*.4-.086:.109*.4-.062,0)
      const image=flame.clone().addScaledVector(normal,2*(normal.dot(a)-.003-normal.dot(flame)))
      for(const angle of [-.24,0,.24]){
        const eye=new Vector3(normal.x,0,normal.z).multiplyScalar(-6)
          .addScaledVector(tangent,6*Math.tan(angle))
        const dir=image.clone().sub(eye).normalize()
        const travel=(radius-.003-n.dot(eye))/n.dot(dir)
        const hit=eye.addScaledVector(dir,travel)
        assert.ok(travel>6 && Math.abs(across(hit))<.78 && Math.abs(hit.y)<half*.78,'missed pane '+i/4)
        const toJet=flame.clone().sub(hit), reflected=dir.reflect(n)
        assert.ok(toJet.dot(reflected)>0,'reflected away from burner '+i/4)
        worstRay=Math.max(worstRay,toJet.cross(reflected).length())
      }
    }
    assert.ok(worstFit<.00002,'plane fit in metres '+worstFit)
    assert.ok(worstShift<.0004,'return shift in pane widths '+worstShift)
    assert.ok(worstRay<.00008,'reflected jet error in metres '+worstRay)
  } finally { dispose() }
})
