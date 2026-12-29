import type { Context } from '../api'
import { isChapter, type Chapter } from './state'

const key = 'borrow-the-moon.completed.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

/** One crossing may be restarted many times in the same document. Only
 * the first full homecoming is remembered, never the player's position. */
export function createCheckpoints(search: string, storage: () => Store | undefined = () =>
  typeof window === 'undefined' ? undefined : window.localStorage) {
  const query = new URLSearchParams(search)
  const classic = query.has('classic')
  let unlocked = false
  if (!classic) {
    try { unlocked = storage()?.getItem(key) === 'true' }
    catch { /* Storage may be unavailable even for reading, e.g. a local file. */ }
  }

  function allowed(value: string | null): value is Chapter {
    return unlocked && isChapter(value)
  }

  // Resolve once, before the coast decides which assets it needs on frame one.
  // Earning a replay later must never activate an ignored startup request.
  const requested = query.get('chapter')
  const bookmark = allowed(requested) ? requested : null
  if (!bookmark) query.delete('chapter')
  const fixed = query.has('manual') || query.has('capture') || query.get('quality') === 'capture'

  return {
    query, bookmark, fixed, allowed,
    get unlocked() { return unlocked },
    observe({ keeper, story }: Pick<Context, 'keeper' | 'story'>) {
      if (unlocked || classic || !keeper.home || !story || !(story.finish > .88)) return
      unlocked = true
      try { storage()?.setItem(key, 'true') }
      catch { /* Replay stays available in this document, including after R. */ }
    },
  }
}

export const checkpoints = createCheckpoints(typeof location === 'undefined' ? '' : location.search)
