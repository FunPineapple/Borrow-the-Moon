import { getWeather } from '../weather'
import { Group } from 'three'
import { STEP, type Context, type System } from '../../api'
import { harborAir } from './hearths'
import { windTexture } from './noise'
import { quayRoost } from './roost'

export default function air(ctx: Context): System {
  if (typeof location!=='undefined' && new URLSearchParams(location.search).has('noAir')) return {}
  const noise=windTexture()
  const airLayer=harborAir(ctx,noise)
  const group=new Group()
  group.name='Harbor air'
  group.add(airLayer.object)
  const birds=ctx.story&&quayRoost(ctx)
  if(birds)group.add(birds.object)
  ctx.scene.add(group)
  let wind=0
  function render(_dt=0,alpha=1) {
    if (!ctx.controls.reduced) wind=Math.max(0,ctx.sim.time+(alpha-1)*STEP)
    const dusk=getWeather(ctx.scene)?.dusk.value ?? ctx.story?.dusk ?? 0
    airLayer.update(wind,dusk)
    birds?.render(alpha)
  }
  render()
  return {
    render,
    update:birds?.update,
    reset(){wind=0;birds?.reset();render()},
    dispose(){
      group.removeFromParent()
      birds?.dispose()
      airLayer.dispose()
      noise.dispose()
    },
  }
}
