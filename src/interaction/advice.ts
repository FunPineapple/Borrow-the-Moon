import type { Context } from '../api'
import { getShelter, routeWater } from '../journey/safety'
import { waitingForPip } from '../story/cord'

// Dinghy.haul accepts the final notch at .94. The skiff can still be
// moving after that pull, before its eye reaches the cleat.
export function towNotice(haul: number) {
  return haul >= .94 ? 'The skiff is coming in. Keep the moon low.' : ''
}

type Crossing = Pick<Context,'keeper'|'sim'|'story'> & Partial<Pick<Context,'scene'>>

// Pip waits for the local stone and braces before takeoff. Once the
// target tide is low enough, neither step needs a higher moon.
export function landingStage({story,sim,scene}:Crossing) {
  if (story?.rescued || scene?.userData.terrier?.b?.jump > 0) return 'crossing'
  return routeWater(sim).low ? 'wait' : 'lift'
}

// Read the current crossing once, on opening Help. Let the player finish
// reading even if the water or the keeper moves on while the sheet is open.
export function advice(ctx: Crossing, opening: string,
  returned = false, knock = false) {
  const {keeper,sim,story}=ctx
  if (!story) return opening
  if (keeper.home) {
    const door = knock ? ' Tap the door ring or press K to knock.' : ''
    const greeting = 'Tap the person at the house to whistle.'+door+' Hold Pip or P to scratch his ears. Drag sideways to look through the glass.'
    if (returned || story.finish > 0) {
      // The doorway scene reverses once the moon passes .16 on the way up.
      return greeting+(sim.moon > .16 ? ' Lower the moon again to bring back the tide.' : ' Raise the moon to revisit the quay.')
    }
    const tide = sim.moon < .045 ? 'Wait for the tide to cover the road.'
      : 'Lower the moon fully or press Home to bring in the tide.'
    return tide+' '+greeting
  }
  if (keeper.waiting) {
    if (sim.gateTarget < .05) return 'The pool blocks the road. Tap the wheel or press G to lift the sluice. The keeper will cross when the stones are clear.'
    if (sim.gateTarget < .95) return 'Turn the wheel a little further to drain the pool. The keeper will cross when the stones are clear.'
    return 'The sluice is open. Keep the moon high and watch the pool drain into the harbor.'
  }
  if (story.stop === 'skiff') {
    if (story.secured) {
      const stage=landingStage(ctx)
      if (stage==='crossing') return 'Pip is on his way ashore.'
      if (stage==='wait') return 'The skiff is tied. Pip will jump when the stones are clear.'
      return 'The skiff is tied. Raise the moon to uncover the landing. Pip will jump when the stones are clear.'
    }
    if (story.afloat) return towNotice(story.haul) || 'Pull the skiff or its line toward the keeper. A few short pulls will do. You can also hold Space.'
    return 'Lower the moon to float the skiff. When it lifts off the sand, pull the boat or its line toward the keeper.'
  }
  if (story.stop === 'signal' && !story.lit[0])
    return 'Drag the beam to the small lens farther along the road. Hold it steady until the glass lights up, or hold Space.'
  if (story.stop === 'beacon') {
    if (story.shutter.ordered === 3) return 'Watch the lighthouse answer the last flash. Its beam will sweep the harbor again.'
    if (story.shutter.ordered === 2) return 'One long flash to go. Hold the brass lamp until it shines, then let go. You can also hold Space.'
    if (story.shutter.ordered === 1) return 'Tap the lamp once more. Then hold and release it for the long flash. You can also hold Space.'
    return 'Answer the lighthouse with two short flashes and a long one. Tap the lamp twice, then hold and release it. Or hold Space.'
  }
  if (story.stop === 'bell') return 'Pull the brass ring straight down until the bell swings, or hold Space.'
  if (getShelter(keeper) !== null) return 'The tide has covered the road. Raise the moon and give the water time to drain away.'
  if (waitingForPip(story)) return 'Tap Pip or press P to whistle. He can reach the red cord and light the way along the road.'
  return opening
}
