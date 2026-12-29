import { Group, InstancedMesh, Mesh, type Material } from 'three'
import type { Context, System } from '../api'
import { shingleMap } from './grit'
import { addRockpools } from './rockpool'
import { addRuins } from './ruins'
import { addDoor } from './door'
import { addLandfall } from './landfall'
import { makeShelf } from './shelf'
import { skerries } from './skerries'
import { wetMap } from './wetMap'
import { addressState, resetAddress } from './address'
import { answerLight } from './answerLight'

export default function terrain(ctx: Context): System {
  const group = new Group()
  group.name = 'Tidal shore'
  const grit = shingleMap()
  addRockpools(ctx, group, grit)
  const slabs = group.children.filter((object): object is InstancedMesh => object instanceof InstancedMesh)
  const shelf = makeShelf(ctx, grit, slabs)
  group.add(shelf.mesh, skerries(ctx.sim, grit))
  const state=addressState(ctx.sim),ghost={value:0}
  const fourteen=addRuins(ctx, group, grit, ghost)
  const twelve=addDoor(ctx, group, grit)
  const shore = addLandfall(group, ctx.quality === 'low', grit, ctx.sim)
  ctx.scene.add(group)
  return {
    render() {
      shelf.sample()
      const now=ctx.sim.time,reduced=ctx.controls.reduced
      if(state.twelve!==-Infinity)twelve(now-state.twelve,reduced)
      if(state.fourteen!==-Infinity)fourteen(now-state.fourteen,reduced)
      ghost.value=answerLight(now-state.replyAt,reduced)
    },
    reset() {
      resetAddress(ctx.sim)
      twelve(0)
      fourteen(0)
      ghost.value=0
      wetMap(ctx.sim, true)
    },
    dispose() {
      resetAddress(ctx.sim)
      shore.dispose()
      const materials = new Set<Material>()
      group.traverse(object => {
        if (!(object instanceof Mesh)) return
        if (object instanceof InstancedMesh) object.dispose()
        object.geometry.dispose()
        for (const mat of [object.material].flat()) materials.add(mat)
      })
      materials.forEach(m => m.dispose())
      grit.dispose()
      wetMap(ctx.sim).dispose()
      group.removeFromParent()
    },
  }
}
