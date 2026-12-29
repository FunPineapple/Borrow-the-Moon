import { FramebufferTexture, LinearFilter, type WebGLRenderer } from 'three'

type Slot = { users: number, texture?: FramebufferTexture }
const copies = new WeakMap<WebGLRenderer, Slot>()

// Water reads the opaque copy before the finish overwrites it with the
// complete frame. Keep each copy operation, sharing only the storage.
export function fallbackColor(renderer: WebGLRenderer) {
  const slot: Slot = copies.get(renderer) ?? { users: 0 }
  copies.set(renderer, slot)
  let held = false
  return {
    get(width: number, height: number) {
      if (!held) {
        held = true
        slot.users++
      }
      if (!slot.texture || slot.texture.image.width !== width || slot.texture.image.height !== height) {
        slot.texture?.dispose()
        slot.texture = new FramebufferTexture(width, height)
        slot.texture.minFilter = slot.texture.magFilter = LinearFilter
      }
      return slot.texture
    },
    release() {
      if (!held) return
      held = false
      if (--slot.users === 0) {
        slot.texture?.dispose()
        slot.texture = undefined
      }
    },
  }
}
