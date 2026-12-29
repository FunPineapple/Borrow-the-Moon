import type { Context, System } from '../api'
import { granite } from './film'
import { createGate } from './gate'
import { createPavers } from './pavers'
import { createPosts } from './posts'
import { createRefuges } from './refuges'

export default function street(ctx: Context): System {
  const film=granite(ctx)
  const systems:System[]=[
    film, createPavers(ctx,film.material), createRefuges(ctx,film.material),
    createPosts(ctx,film.material), createGate(ctx,film.material),
  ]
  return {
    update(dt){for(const s of systems)s.update?.(dt)},
    render(delta,alpha){for(const s of systems)s.render?.(delta,alpha)},
    reset(){for(const s of systems)s.reset?.()},
    dispose(){for(const s of systems)s.dispose?.()},
  }
}
