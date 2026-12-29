import { readField, streamFoley } from './layers'

/** Fresh mono samples at 24 kHz, or undefined before delivery or for a missing take. */
export function fieldTake(key: string): Float32Array | undefined {
  return readField?.(key)
}

// The first audible frame can ask for several long beds. In live play,
// let only one start decoding per frame while the other voices keep their
// synthesized buffers. Timed captures and the offline mixer need every bed
// immediately. A tab with suspended frame callbacks must never get stuck.
let nextLoop = 0
export function fieldLoop(key: string): Float32Array | undefined {
  if (!streamFoley || document.hidden || typeof requestAnimationFrame !== 'function') return fieldTake(key)
  const now = performance.now()
  if (now < nextLoop) return
  const pcm = fieldTake(key)
  if (pcm) {
    nextLoop = now + 150
    requestAnimationFrame(() => { nextLoop = 0 })
  }
  return pcm
}
