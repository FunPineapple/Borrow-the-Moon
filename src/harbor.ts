import './interaction/hud.css'
import './interaction/guide.css'
import './interaction/help.css'
import air from './sky/air'
import terrain from './terrain'
import street from './street'
import village from './village'
import boats from './boats'
import keeper from './keeper'
import terrier from './terrier'
import crossing from './story'
import water from './water'
import interaction from './interaction'
import audio from './audio'
import { initialFoley } from './audio/layers'
import { DefaultLoadingManager as assets } from 'three'

// A bookmarked chapter can open on a footfall or bell. Its recorded
// detail shares the usual map timeout and graphics-recovery grace.
if (initialFoley) {
  const item = 'harbor:foley'
  assets.itemStart(item)
  void initialFoley.then(() => assets.itemEnd(item))
}

// These systems follow the camera and sky. Reflections must see the
// current lantern and boat positions before the first display pass.
export const harbor = { terrain, street, village, boats, keeper, terrier, crossing, air, water, interaction, audio }
