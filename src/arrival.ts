// A context may be restored before the coast has finished loading.
// Keep Tab and game shortcuts on hold until the first complete frame.
let restoreFocus = false
export function deferRestore() {
  const cover = document.getElementById('arrival')
  restoreFocus = !!cover && !cover.inert
  return restoreFocus
}

/** Hand the whole viewport to the player in the same turn as the first draw. */
export function revealHarbor(still: boolean) {
  const cover = document.getElementById('arrival')
  const canvas = document.getElementById('world')!
  const ready = document.getElementById('recovery')!.hidden
  if (ready) {
    canvas.inert = document.getElementById('ui')!.inert = false
    if (restoreFocus || cover?.contains(document.activeElement)) {
      // Keep the keyboard ring when the retry control gives way to play.
      canvas.dataset.tabFocus = '1'
      canvas.focus({ preventScroll: true })
    }
  }
  restoreFocus = false
  if (!cover) return
  cover.inert = true
  if (still || !ready || document.hidden || !cover.animate) return cover.remove()

  // This is a visual dissolve only. Even the first press reaches the game.
  const fade = cover.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' })
  fade.onfinish = fade.oncancel = () => cover.remove()
}
