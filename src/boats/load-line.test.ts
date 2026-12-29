import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { MathUtils, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS, roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, returnLine, towPath } from './moorings'
import { Dinghy } from './physics'

for(const low of [false,true]){
  const tier=low?'low':'high',sides=low?10:13,span=low?36:56
  function fixture(){
    const origin=BOATS[2],story=opening()
    const boat=new Dinghy(origin,2,hull,landingEye(),createSim(),hull.sternEye(origin.length))
    const lines=mooringLines([boat],bed,low)
    story.afloat=true
    boat.rotation.identity()
    boat.position.copy(boat.anchor).sub(boat.eye)
    boat.position.x-=5.58
    boat.position.z-=.445
    boat.position.y=1.84-boat.eye.y
    const dispose=()=>{lines.mesh.geometry.dispose();lines.mesh.material.dispose()}
    return {boat,story,lines,dispose}
  }
  test('The wet bend straightens before the skiff moves on '+tier,()=>{
    const {boat,story,lines,dispose}=fixture()
    const picks=towPath(lines.mesh)
    const draw=(t:number,reset=false)=>{
      lines.soak(story,1.46,t,reset)
      lines.update(0,boat.position,boat.rotation,1.46,t)
    }
    try{
      draw(0,true)
      const start=picks[4].clone(),stern=picks[0].clone()
      story.haul=story.towTension=1
      for(let i=1;i<=15;i++)draw(i*STEP)
      assert(picks[0].distanceTo(stern)<1e-6)
      assert(picks[4].z-start.z>.10,'a loose span must first take up')
      assert(picks[4].y-start.y>.045,'the cork must lift')
      const taut=picks[4].clone()
      lines.update(0,boat.position,boat.rotation,1.46,15*STEP,false)
      assert(picks[4].distanceTo(taut)<1e-6,'hidden pickup follows the same line')
      story.haul=story.towTension=0
      draw(0,true)
      assert(picks[4].distanceTo(start)<1e-6,'reset must let the line go')
    } finally {dispose()}
  })
  test('The keeper seats the nearer bight at a shallow refloat on '+tier,()=>{
    const {boat,story,lines,dispose}=fixture()
    const pickup=new Vector3(roadX(-26)-.18,roadY(-26)+.69,-25.627)
    const axis=new Vector3(.96,-.23,.16).normalize()
    const palm=pickup.clone().add(new Vector3(-.31,.11,-.12))
    const path=returnLine(lines.mesh)!.points
    const positions=lines.mesh.geometry.attributes.position
    const before=path.slice(),v=new Vector3(),delta=new Vector3()
    const grip=low?16:21
    try{
      story.towTension=.8
      let step=0
      for(let i=0;i<=32;i++){
        const t=Math.min(i,32-i)/16,seated=MathUtils.smoothstep(t,.74,1)
        lines.soak(story,.31,i*STEP,i===0)
        lines.update(0,boat.position,boat.rotation,.31,i*STEP)
        lines.belay!(palm,axis,t,seated,seated,t,pickup)
        if(i)for(let j=0;j<path.length;j+=3)
          step=Math.max(step,v.fromArray(path,j).distanceTo(delta.fromArray(before,j)))
        if(i===16){
          assert(v.fromArray(path,(grip-1)*3).distanceTo(palm)<.000003)
          for(let k=0;k<sides;k++){
            v.fromBufferAttribute(positions,(span+15+grip)*sides+k).sub(palm)
            assert(Math.abs(v.length()-.010)<.000003 && Math.abs(v.dot(axis))<.000003)
          }
        }
        before.set(path)
      }
      assert(step<.195,'discontinuous pickup '+step)
      lines.belay!(palm,axis,0,0,0,0)
      for(let j=0;j<path.length;j++)assert.equal(path[j],before[j])
    } finally {dispose()}
  })
}
