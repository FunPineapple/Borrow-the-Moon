import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { emptyDash } from '../village/reunion'
import { createReunion } from './reunion'

const up=new Vector3(0,1,0)
const fore=new Vector3(0,0,-1)

for(const low of [false,true])
test('a terrier can turn on any landing with a pair of toes bearing his weight '+(low?'low':'high'),()=>{
  const gait=createReunion(low),dash={...emptyDash(),active:true,launch:1}
  const point=new Vector3(),step={delta:new Vector3(),angle:0,yaw:0}
  function prints(){
    const body=gait.pose(dash,2.35,point,-1.64)
    return [0,1,2,3].map(i=>{
      gait.paw(i,step)
      const toe=new Vector3(.009,-.034,-.040)
      toe.applyAxisAngle(new Vector3(1,0,0),step.angle).applyAxisAngle(up,step.yaw)
      return toe.add(step.delta).applyAxisAngle(up,body.yaw).add(point)
    })
  }
  const pair=(before:Vector3[],after:Vector3[],paws:number[])=>{
    for(const i of paws)assert.ok(before[i].distanceTo(after[i])<1e-7,
      'paw '+i+' slid at '+dash.stride+' turning '+dash.turn)
  }
  for(const direction of [1,-1] as const){
    for(let n=1;n<=16;n++){
      dash.direction=direction
      dash.stride=direction===1 ? n-1 : n
      const start=prints()
      dash.stride+=.15*direction
      pair(start,prints(),[2,3])
      dash.stride=direction===1 ? n : n-1
      const end=prints()
      dash.stride-=.1*direction
      pair(end,prints(),[0,1])
      dash.stride=n
      const before=prints()
      const facing=fore.clone().applyAxisAngle(up,gait.pose(dash,2.35,point,-1.64).yaw)
      dash.direction=direction===1 ? -1 : 1
      dash.pivot=true
      pair(before,prints(),[0,1,2,3])
      for(let beat=0;beat<4;beat++){
        const old=prints()
        dash.turn=(beat+1)/4
        pair(old,prints(),beat%2===0 ? [0,3] : [1,2])
      }
      const after=prints()
      dash.turn=0
      dash.pivot=false
      pair(after,prints(),[0,1,2,3])
      const heading=gait.pose(dash,2.35,point,-1.64).yaw
      assert.ok(facing.dot(fore.clone().applyAxisAngle(up,heading))<-.99999)
    }
  }
  dash.stride=16
  dash.direction=1
  const standing=prints()
  for(const sit of [.15,.4,.68,.89,1]){
    dash.sit=sit
    pair(standing,prints(),[0,1])
  }
})
