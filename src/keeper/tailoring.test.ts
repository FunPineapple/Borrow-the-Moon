import assert from 'node:assert/strict'
import test from 'node:test'
import {Box3, Color, Mesh, Ray, Vector3} from 'three'
import {createFigure} from './figure'

test('each front snap sits partway through its own oilskin panel',()=>{
  const {torso}=createFigure()
  const cloth=torso.children.find(node=>node instanceof Mesh)
  assert.ok(cloth instanceof Mesh)
  const {index,attributes:{position,color}}=cloth.geometry
  const snap=new Color(0xc18c5c)
  const c=new Color(), point=new Vector3()
  // Find the brass by dye and height, independent of the order in which
  // the tailor cuts the panels, shapes the yoke or appends the hardware.
  const snaps:Box3[]=[]
  for(let i=0;i<position.count;i++){
    c.fromBufferAttribute(color,i)
    if(Math.abs(c.r-snap.r)+Math.abs(c.g-snap.g)+Math.abs(c.b-snap.b)>.00001)continue
    point.fromBufferAttribute(position,i)
    let box=snaps.find(b=>b.distanceToPoint(point)<.025)
    if(!box)snaps.push(box=new Box3())
    box.expandByPoint(point)
  }
  assert.equal(snaps.length,5)
  const ray=new Ray(new Vector3(),new Vector3(0,0,1))
  const a=new Vector3(),b=new Vector3(),d=new Vector3()
  const reveal=snaps.map(box=>{
    box.getCenter(ray.origin)
    ray.origin.z=-.3
    let depth=Infinity
    for(let i=0;i<index!.count;i+=3){
      c.fromBufferAttribute(color,index!.getX(i))
      // Exclude the leather strap and brass. Both panels use a yellow dye.
      if(c.b>.04*c.r || c.g<.37*c.r)continue
      a.fromBufferAttribute(position,index!.getX(i))
      b.fromBufferAttribute(position,index!.getX(i+1))
      d.fromBufferAttribute(position,index!.getX(i+2))
      if(ray.intersectTriangle(a,b,d,true,point))depth=Math.min(depth,point.z)
    }
    return 1000*(depth-box.min.z)
  })
  // Each cap is 12 mm deep. Its rounded head stays proud of the chest
  // while the shank remains buried, including the upper snap on the yoke.
  assert.ok(reveal.every(mm=>mm>3 && mm<9),'exposed mm '+reveal.map(mm=>mm.toFixed(2)).join(', '))
})
