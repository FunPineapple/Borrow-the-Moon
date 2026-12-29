import { Group, type DataTexture } from 'three'
import type { Context } from '../api'
import { masonry } from './quayhouse/masonry'
import { hungDoor } from './quayhouse/hungDoor'
import { loft } from './quayhouse/loft'
import { addGear } from './quayhouse/gear'

export function addDoor(ctx:Pick<Context,'sim'|'quality'>, group:Group, grit:DataTexture) {
  const entrance=new Group()
  entrance.name='Net loft | the blue door'
  entrance.position.set(-3.55,0,4)
  entrance.rotation.y=1.55
  let seed=623
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  masonry(ctx,entrance,grit)
  const pull=hungDoor(ctx,entrance,grit)
  addGear(entrance,ctx.quality,grit)
  loft(entrance,grit,random)
  group.add(entrance)
  return pull
}
