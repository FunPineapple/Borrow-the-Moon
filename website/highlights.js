// The first plate is ordinary markup. All later illustrations are optional.
(() => {
  const panels = [...document.querySelectorAll('[data-highlight]')]
  const picks = [...document.querySelectorAll('[data-pick]')]
  const toggle = document.querySelector('[data-pause]')
  if (!toggle || !panels.length || panels.length !== picks.length) return
  const root = toggle.closest('[data-carousel]') || toggle.parentElement
  const announcement = root.querySelector('[role="status"]')
  const hero = document.querySelector('main')
  const photos = [...hero.querySelectorAll('[data-photo]')]
  const scene = hero.querySelector('picture.scene')
  const cover = scene.querySelector('img')
  const play = hero.querySelector('[data-play]')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const still = () => reduced.matches || Boolean(navigator.connection?.saveData)
  const duration = 7200
  let index = 0, manualPause = false, preferencePause = still()
  let hover = false, focus = false, visible = true
  let painted = false, playHover = false, playFocus = false
  let ticket = 0, timer, ahead, forced = false
  const paused = () => manualPause || preferencePause
  const suspended = () => !painted || paused() || !visible || document.hidden || playHover || playFocus || ((hover || focus) && !forced)
  const media = new Map()
  function prepare(n, manual = false) {
    if (manual && photos[n]?.dataset.src) photos[n].fetchPriority = 'high'
    if (media.has(n)) return media.get(n)
    const targets = [...panels[n].querySelectorAll('img[data-src]')]
    if (photos[n]?.dataset.src) targets.push(photos[n])
    const pending = Promise.all(targets.map(async image => {
      image.fetchPriority = manual ? 'high' : 'low'
      image.src = image.dataset.src
      if (image.decode) await image.decode()
      else if (!image.complete) await new Promise((resolve, reject) => {
        image.onload = resolve
        image.onerror = reject
      })
      if (!image.naturalWidth) throw Error('No image')
    })).then(() => true, () => { media.delete(n); return false })
    media.set(n, pending)
    return pending
  }
  function controls() {
    toggle.dataset.paused = String(paused())
    toggle.setAttribute('aria-label', paused() ? 'Resume highlights' : 'Pause highlights')
    toggle.title = toggle.getAttribute('aria-label')
    root.dataset.playing = String(!suspended())
  }
  function schedule() {
    clearTimeout(timer)
    clearTimeout(ahead)
    controls()
    if (suspended()) return
    const next = (index + 1) % panels.length
    // Only the next view is warmed, at low priority. Leave the first paint
    // and immediate trips through the Play link free of other photographs.
    ahead = setTimeout(() => prepare(next), 360)
    timer = setTimeout(() => select(next), duration)
  }
  async function select(n, manual = false) {
    const chosen = ++ticket
    if (manual) {
      manualPause = true
      forced = false
      announcement.textContent = ''
      schedule()
    }
    const ready = await prepare(n, manual)
    if (chosen !== ticket || (!manual && suspended())) return
    if (!ready) {
      manualPause = true
      if (manual) announcement.textContent = 'That view could not load. Select it again to retry.'
      schedule()
      return
    }
    index = n
    panels.forEach((panel, i) => {
      panel.classList.toggle('current', i === index)
      panel.setAttribute('aria-hidden', String(i !== index))
      picks[i].setAttribute('aria-pressed', String(i === index))
    })
    hero.dataset.plate = String(index)
    if (manual) announcement.textContent = panels[index].querySelector('em').textContent
    photos.forEach((photo, i) => {
      photo.classList.toggle('revealed', i === index)
      photo.setAttribute('aria-hidden', String(i !== index))
    })
    schedule()
  }
  picks.forEach((button, i) => {
    button.addEventListener('click', () => select(i, true))
    button.addEventListener('keydown', e => {
      const n = {ArrowLeft:(i+picks.length-1)%picks.length, ArrowRight:(i+1)%picks.length,
        Home:0, End:picks.length-1}[e.key]
      if (!Number.isInteger(n)) return
      e.preventDefault()
      picks[n].focus({preventScroll:true})
      select(n,true)
    })
  })
  toggle.addEventListener('click', () => {
    ticket++
    forced = paused()
    manualPause = !forced
    preferencePause = false
    schedule()
  })
  root.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return
    hover = true
    forced = false
    schedule()
  })
  root.addEventListener('pointerleave', () => { hover = false; schedule() })
  root.addEventListener('focusin', () => { focus = true; forced = false; schedule() })
  root.addEventListener('focusout', e => {
    if (!root.contains(e.relatedTarget)) { focus = false; schedule() }
  })
  document.addEventListener('visibilitychange', schedule)
  play.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { playHover = true; schedule() } })
  play.addEventListener('pointerleave', () => { playHover = false; schedule() })
  play.addEventListener('focus', () => { playFocus = true; schedule() })
  play.addEventListener('blur', () => { playFocus = false; schedule() })
  function preferenceChanged() {
    if (!manualPause) ticket++
    preferencePause = still()
    forced = false
    schedule()
  }
  reduced.addEventListener('change', preferenceChanged)
  let saving = Boolean(navigator.connection?.saveData)
  navigator.connection?.addEventListener?.('change', () => {
    const next = Boolean(navigator.connection.saveData)
    if (next === saving) return
    saving = next
    preferenceChanged()
  })
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].intersectionRatio >= .35
      schedule()
    }, {threshold:[0,.35]}).observe(hero)
  }
  root.classList.add('interactive')
  schedule()
  // The moon halo and lantern belong to the selected photograph. A rotated
  // screen can request a new source while the previous decode is in flight.
  let revision = 0
  async function lightCover() {
    const current = ++revision
    scene.classList.remove('lit')
    if (!cover.complete) return
    const source = cover.currentSrc
    let decoded = cover.naturalWidth > 0
    if (decoded && cover.decode) {
      try { await cover.decode() } catch { decoded = false }
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (current !== revision || !cover.complete || source !== cover.currentSrc) return
      scene.classList.toggle('lit', decoded)
      // A missing cover should still let the other photographs play.
      if (!painted) {
        painted = true
        schedule()
      }
    }))
  }
  cover.addEventListener('load', lightCover)
  cover.addEventListener('error', lightCover)
  matchMedia(scene.querySelector('source').media).addEventListener('change', lightCover)
  lightCover()
})()
