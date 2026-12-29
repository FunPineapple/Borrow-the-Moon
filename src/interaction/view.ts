import type { Context } from '../api'

type Offsets = Pick<Context['controls'],'yaw'|'pitch'|'zoom'>
type Frame = {
  story?: Context['story']
  canvas: Pick<HTMLCanvasElement,'dataset'>
  keeper: Pick<Context['keeper'],'z'>
  controls: Offsets
}

export function adjustedView({yaw,pitch,zoom}: Offsets) {
  return Math.abs(yaw) + Math.abs(pitch) + Math.abs(zoom - 1) >= 1e-5
}

// The camera starts its move toward the wheel at 3.68 m. From then on,
// undo an orbit or pinch before offering the original shore view.
// Resolve this before the input handler clears the manual offsets.
export function viewAction({story,canvas,keeper,controls}: Frame) {
  if (!story) return 'restore'
  if (canvas.dataset.follow==='off') return 'follow'
  if (keeper.z > -3.68) return 'restore'
  return adjustedView(controls) ? 'follow' : 'shore'
}
