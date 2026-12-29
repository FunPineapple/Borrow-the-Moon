import { checkpoints } from '../story/checkpoints'

type Reader = typeof import('./cuts').readCut
export let readCut: Reader | undefined
export let readField: ((key: string) => Float32Array | undefined) | undefined

// Only the hosted crossing has a stretch of water before the first step.
// Preserve complete takes for bookmarks, fixed frames and offline mixing.
const stream = typeof document !== 'undefined' && typeof location !== 'undefined' &&
  (location.protocol === 'http:' || location.protocol === 'https:') &&
  !document.getElementById('pack/sky/dusk.bin') &&
  !checkpoints.fixed && !checkpoints.bookmark
export { stream as streamFoley }

async function load() {
  try {
    // The two sets of takes share one deferred chunk. Publish both readers
    // together so a layered buffer can switch on the very next contact.
    const bank = await import('./field/cuts')
    readField = bank.readField
    readCut = bank.readCut
  } catch { /* Keep the synthesized mix if the recordings are unavailable. */ }
}
export const initialFoley = stream ? undefined : load()

export function requestFoley(signal: AbortSignal) {
  if (!stream) return
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => { void load() })
  })
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), {once:true})
}

// If a contact beats the request, reuse its dry mix until the next contact
// after delivery. Never rewrite a buffer that is already playing.
export function layered<T>(make: () => T) {
  let reader: Reader | undefined, clip: T | undefined
  return () => {
    if (clip === undefined || reader !== readCut) {
      clip = make()
      reader = readCut
    }
    return clip
  }
}
