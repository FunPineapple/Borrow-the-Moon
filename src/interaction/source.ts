// The single-file edition carries the ZIP and notices as inert script text.
// Its pack builder reuses the art already embedded for play.
const files = [
  ['credits', 'LICENSES.txt', 'Full license and notices'],
  ['source', 'Borrow-the-Moon-source.zip', 'Download corresponding source ZIP'],
  ['art', 'Borrow-the-Moon-art.bin', 'Download prepared art pack'],
] as const
type FileKey = typeof files[number][0]
type Pack = () => Blob

export function embeddedFile(key: FileKey, read: (id: string) => string, pack?: Pack): Blob {
  if (key === 'art') {
    const blob = pack?.()
    if (!blob?.size) throw Error('Missing prepared art')
    return blob
  }
  const text = read(key === 'credits' ? 'credits' : 'source-zip')
  if (!text.trim()) throw Error('Missing embedded file')
  if (key === 'credits') return new Blob([text], { type:'text/plain;charset=utf-8' })
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type:'application/zip' })
}

function destination(link: HTMLAnchorElement, file: string, url: string) {
  link.href = url
  if (file === 'LICENSES.txt') {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  } else link.download = file
}

function populate(source: HTMLDetailsElement) {
  const embedded = location.protocol === 'file:' || !!document.getElementById('source-zip')
  source.insertAdjacentHTML('beforeend', `
    <p>Copyright © 2026 Borrow the Moon contributors. You may copy, modify and redistribute this game under GNU GPL version 3 only. It comes without warranty.</p>`)
  for (const [key, file, label] of files) {
    const action = embedded ? document.createElement('button') : document.createElement('a')
    action.dataset.file = key
    action.textContent = label
    const view = key === 'credits'
    if (view) action.setAttribute('aria-label', label + ' (opens in a new tab)')
    const path = view ? 'M5 15 15 5M6 5h9v9' : 'M10 2v11m-4-4 4 4 4-4M3 14v3h14v-3'
    action.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`)
    if (action instanceof HTMLAnchorElement) destination(action, file, './' + file)
    else {
      action.type = 'button'
      action.onclick = () => {
        try {
          const { borrowMoonArtPack } = globalThis as { borrowMoonArtPack?: Pack }
          const blob = embeddedFile(key, id => document.getElementById(id)?.textContent ?? '', borrowMoonArtPack)
          const link = document.createElement('a')
          const url = URL.createObjectURL(blob)
          // Let a new tab or download take ownership before releasing our copy.
          setTimeout(() => URL.revokeObjectURL(url), 5000)
          destination(link, file, url)
          link.click()
        } catch {
          action.textContent = label + ' (unavailable in this copy)'
        }
      }
    }
    source.append(action)
  }
  source.insertAdjacentHTML('beforeend',
    '<small>For a quicker build from GitHub, save the art pack beside <code>package.json</code>.</small>')
}

export function bindSource(dialog: HTMLDialogElement) {
  const source = dialog.querySelector<HTMLDetailsElement>('.guide-source')!
  const first = dialog.querySelector<HTMLButtonElement>('header button')!
  const summary = source.querySelector('summary')!
  // Create links only on disclosure. No download or decoding until activation.
  source.ontoggle = () => {
    if (!source.open || !dialog.open) return
    if (!source.querySelector('[data-file]')) populate(source)
    source.scrollIntoView({block:'start'})
  }
  // Keep both ends inside the sheet, including the native links when open.
  dialog.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
    const last = source.open ? source.querySelector<HTMLElement>('[data-file=art]') ?? summary : summary
    if (e.target !== (e.shiftKey ? first : last)) return
    e.preventDefault()
    if (e.shiftKey) last.focus()
    else {
      dialog.scrollTop = 0
      first.focus({preventScroll:true})
    }
  })
}
