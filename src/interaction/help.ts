import './help.css'

// The shoreline, mechanisms and landmarks mirror the order of the crossing.
const chapters = [
  ['reset', 'Shore', '<circle cx="12" cy="8" r="5"/><path d="M2 16q2.5-2 5 0t5 0 5 0 5 0M4 20q2-1.5 4 0t4 0 4 0 4 0"/>'],
  ['chapter-gate', 'Sluice', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M12 3.5V10m0 4v6.5M4.6 7.7l5.7 3.3m3.4 2 5.7 3.3m0-8.6L13.7 11m-3.4 2-5.7 3.3"/>'],
  ['chapter-skiff', 'Skiff', '<path d="M2 11q7 3 20-1l-4 6H6zM8 12l8-8M3 20q2-2 4 0t4 0 4 0 4 0"/>'],
  ['chapter-signal', 'Lamp', '<path d="M9 6a3 3 0 1 1 6 0m-8 3 2-3h6l2 3zm1 0-2 9h12l-2-9M6 18v3h12v-3m-6-6q-4 5 0 5t0-5z"/>'],
  ['chapter-cord', 'Pip', '<ellipse cx="5" cy="10" rx="1.6" ry="2.4"/><ellipse cx="9.5" cy="6.5" rx="1.6" ry="2.4"/><ellipse cx="14.5" cy="6.5" rx="1.6" ry="2.4"/><ellipse cx="19" cy="10" rx="1.6" ry="2.4"/><path d="M12 19c-2 0-6 2.6-6-1.4 0-2 3.6-6.1 6-6.1s6 4.1 6 6.1c0 4-4 1.4-6 1.4z"/>'],
  ['chapter-beacon', 'Beacon', '<path d="M8 21l2-11h4l2 11m-10 0h12M8 10h8M9 6h6v4H9zm-1 0 4-4 4 4M2 6l4 1m12 0 4-1M10 15l5-2"/>'],
  ['chapter-bell', 'Bell', '<path d="M4 17q3-2 3-7a5 5 0 0 1 10 0q0 5 3 7zM12 3v2m-2 14a2 2 0 0 0 4 0M3 10q0-3 2-5m16 5q0-3-2-5"/>'],
  ['chapter-return', 'Home', '<path d="M2 11l10-8 10 8M5 9v11h14V9M9 20v-7h5v7M16 6V4h2v4"/>'],
]

function symbol(body: string) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`
}

function keys(action: string, shortcut: string) {
  return `<div><dt>${action}</dt><dd>${shortcut}</dd></div>`
}

export function addChapters(dialog: HTMLDialogElement) {
  dialog.querySelector('.guide-settings')!.insertAdjacentHTML('beforebegin', `
    <section class="chapters" aria-labelledby="checkpoint-title">
      <h2 id="checkpoint-title">Play from a checkpoint</h2>
      <div>${chapters.map(([action, label, art]) =>
        `<button type="button" data-do="${action}">${symbol(art)}${label}</button>`
      ).join('')}</div>
    </section>`)
}

// Choose once before showModal. Rotating or using a keyboard while reading
// leaves the current focus, scroll position and disclosure alone.
export function prepareHelp(dialog: HTMLDialogElement, touch: boolean) {
  const source = dialog.querySelector<HTMLDetailsElement>('.guide-source')!
  source.open = false
  const shortcuts = dialog.querySelector<HTMLDetailsElement>('.guide-shortcuts')
  if (!shortcuts) return
  const gestures = dialog.querySelector<HTMLElement>('.guide-gestures')!
  const controls = dialog.querySelector('.guide-keys')!
  shortcuts.open = false
  gestures.hidden = shortcuts.hidden = !touch
  if (touch) {
    shortcuts.append(controls)
    // The last line often opens just above a phone's lower edge.
    shortcuts.ontoggle ??= () => {
      if (shortcuts.open && dialog.open) shortcuts.scrollIntoView({block:'start'})
    }
  } else gestures.before(controls)
}

export function helpMarkup(closeIcon: string, story = true): string {
  const view = keys('Drag the view', 'W A S D') + keys('Pinch or scroll', '+ &amp; −')
  return `<dialog class="guide-help tide-help" aria-labelledby="guide-title" aria-describedby="guide-intro">
    <header><h1 id="guide-title">Borrow the Moon</h1>${closeIcon}</header>
    <p id="guide-intro">Raise the moon to uncover the road. When the keeper lifts his lantern, open the sluice.${story ? ' Listen for a dog in the last boat. Zoom out at the shore to see both blue doors.' : ''}</p>
    <section class="guide-keys" aria-label="Controls">
      <dl>
        ${keys('Drag the moon', '↑ ↓ · End / Home')}
        ${keys('Turn or tap the wheel', 'G · [ ]')}
        ${story ? keys('Haul, aim, signal or ring', 'Hold Space') +
          keys('Tap the keeper or dog to whistle', 'P') +
          keys('Knock on a numbered door', 'K') +
          keys('Follow the keeper', 'F') : view}
      </dl>
      <dl>
        ${story ? view : ''}
        ${keys('Recenter · Restart', 'C · R')}
        ${keys('Inspect · Hide controls', 'I · H')}
        ${keys('Sound · Help', 'M · ?')}
      </dl>
    </section>
    ${story ? `<section class="guide-gestures" aria-label="Touch controls" hidden>
      <span>Drag the moon to change the tide.</span>
      <span>The wave icon shows water depth.</span>
      <span>Tap the wheel to open or shut the sluice.</span>
      <span>Drag to look around. Pinch to zoom.</span>
      <span>Tap the keeper or Pip to whistle.</span>
      <span>Tap a numbered door to knock.</span>
    </section>` : ''}
    <div class="guide-settings">
      <button type="button" data-do="motion">Reduced motion</button>
      <button type="button" data-do="hide">Hide controls</button>
      <small>Tap open water to bring controls back.</small>
    </div>
    ${story ? '<details class="guide-shortcuts" hidden><summary>Keyboard shortcuts</summary></details>' : ''}
    <details class="guide-source"><summary>Source &amp; license</summary></details>
  </dialog>`
}
