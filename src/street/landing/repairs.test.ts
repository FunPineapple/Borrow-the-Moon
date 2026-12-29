import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Line3, Vector3 } from 'three'
import { repairs } from './repairs'

test('the repaired landings leave room for the turning coat and swinging lamp',()=>{
  // World-space points on the posed meshes that caught the first rail.
  // At the beacon the lamp already passes the skew flight on the road.
  const contacts=[
    new Vector3(7.937,1.261,-31.500), // approach
    new Vector3(8.132,1.369,-31.511), // sleeve on the climb
    new Vector3(9.533,2.014,-31.368), // hem beside the cleat
    new Vector3(8.664,1.886,-31.494), // lamp on the descent
    new Vector3(14.796,1.138,-51.539),
    new Vector3(14.766,1.518,-51.529),
    new Vector3(15.141,1.931,-51.523),
  ]
  const nearest=new Vector3()
  for(const low of [false,true]){
    const gaps=contacts.map(()=>Infinity)
    repairs(low,(a,b,w,h,_color,_metal,_sides,taper=1)=>{
      // Enclose each chamfered beam or bolt in a conservative capsule.
      const axis=new Line3(a,b), radius=.5*Math.hypot(w,h)*Math.max(1,taper)
      contacts.forEach((point,i)=>{
        if(Math.abs(a.z-point.z)>1)return
        axis.closestPointToPoint(point,true,nearest)
        gaps[i]=Math.min(gaps[i],point.distanceTo(nearest)-radius)
      })
    })
    gaps.forEach((gap,i)=>assert.ok(Number.isFinite(gap)&&gap>.08,
      `low=${low}, contact ${i}, clearance ${gap} m`))
  }
})
