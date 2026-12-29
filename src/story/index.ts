import { Group, Mesh, type Material } from 'three'
import type { Context, System } from '../api'
import { warningBell } from './bell'
import { signal } from './signal'
import { finish } from './workshop'
import { lineAtTheBend } from './lead'
import { pilotLights } from './pilots'

export default function crossing(ctx:Context):System {
  const s=ctx.story
  if(!s)return {}
  const g=new Group()
  g.name='Keeper’s instruments'
  ctx.scene.add(g)
  const metal=finish()
  const lamps=[signal(ctx,s,g,metal,0),signal(ctx,s,g,metal,1)]
  const line=lineAtTheBend(ctx,s,g,finish(pilotLights(s)))
  const bell=warningBell(g,metal,ctx.quality==='low',s)
  return {
    update:bell.update,reset:bell.reset,
    render(dt,alpha){
      for(const lamp of lamps)lamp.render()
      line.render()
      bell.render?.(dt,alpha)
    },
    dispose(){
      line.dispose()
      const materials=new Set<Material>()
      g.traverse(obj=>{
        if(obj instanceof Mesh){obj.geometry.dispose();materials.add(obj.material)}
      })
      for (const m of materials)m.dispose()
      g.removeFromParent()
    },
  }
}
