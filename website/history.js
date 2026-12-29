// Load the catalogue only when it is in reach. Only the visible image and
// one next image are kept when a visitor chooses to play the timelapse.
(() => {
  const chapter = document.querySelector('#history')
  const catalogue = document.currentScript.src
  const get = s => chapter.querySelector(s)
  const film = get('.reel')
  const frame = get('.negative')
  const status = get('.notice')
  const slider = get('input')
  const play = get('.run')
  const previous = get('.back')
  const next = get('.next')
  const retry = get('.retry')
  const number = new Intl.NumberFormat('en-US')
  const usd = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})
  const amount = cents => Number.isSafeInteger(cents) && cents >= 0 ? usd.format(cents / 100) : 'Unavailable'
  const ratio = new Intl.NumberFormat('en-US', {style:'percent', minimumFractionDigits:1, maximumFractionDigits:1})
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let list, opening = false, moving = false, current = -1, wanted = 0, ticket = 0
  let timeout, linger, seek, upcoming
  let description = ''
  const period = 700

  film.hidden = false
  function transport() {
    play.classList.toggle('running', moving)
    const action = moving ? 'Pause' : current === list?.length - 1 ? 'Replay' : 'Play'
    play.querySelector('span').textContent = action + ' timelapse'
    previous.setAttribute('aria-disabled', String(wanted === 0))
    next.setAttribute('aria-disabled', String(wanted === list?.length - 1))
  }
  function stop() {
    clearTimeout(timeout)
    // A decoded frame may arrive after a pause or a trip to another tab.
    if (moving && current >= 0 && frame.getAttribute('aria-busy') === 'true') {
      ++ticket
      clearTimeout(linger)
      status.textContent = ''
      frame.setAttribute('aria-busy', 'false')
      locate(current)
      slider.setAttribute('aria-valuetext', description)
    }
    moving = false
    transport()
  }
  function fail() {
    clearTimeout(linger)
    frame.setAttribute('aria-busy', 'false')
    stop()
    status.textContent = 'This checkpoint could not be loaded.'
    if (list) for (const node of [previous,next,slider]) node.disabled = false
    retry.removeAttribute('aria-disabled')
    retry.hidden = false
  }
  function picture(index) {
    if (upcoming?.index === index) return upcoming.promise
    upcoming?.cancel()
    const image = new Image(1280,720)
    image.alt = list[index].alt
    image.decoding = 'async'
    image.src = new URL(list[index].file, catalogue).href
    const loaded = image.decode ? image.decode() : new Promise((resolve, reject) => {
      if (image.complete) return image.naturalWidth ? resolve() : reject()
      image.onload = resolve
      image.onerror = reject
    })
    let limit
    const cancel = () => { if (!image.complete) image.removeAttribute('src') }
    const deadline = new Promise(resolve => { limit = setTimeout(() => { cancel(); resolve(null) }, 15000) })
    const promise = Promise.race([loaded.then(() => image, () => null), deadline]).finally(() => clearTimeout(limit))
    upcoming = {index, promise, cancel}
    return promise
  }
  function advance() {
    if (!moving) return
    if (current === list.length - 1) return stop()
    picture(current + 1)
    timeout = setTimeout(() => show(current + 1), period)
  }
  function locate(index) {
    wanted = index
    const position = String(index + 1)
    slider.value = position
    slider.setAttribute('aria-valuetext', 'Checkpoint ' + position + ' of ' + list.length + ', ' + list[index].label)
    get('.scale').style.setProperty('--head', (index / (list.length - 1)) * 100 + '%')
    transport()
  }
  async function show(index) {
    if (!list || index < 0 || index >= list.length) return
    const request = ++ticket
    clearTimeout(timeout)
    clearTimeout(seek)
    clearTimeout(linger)
    if (document.activeElement !== retry) retry.hidden = true
    locate(index)
    frame.setAttribute('aria-busy', 'true')
    status.textContent = current < 0 ? 'Loading the first view…' : ''
    linger = setTimeout(() => { status.textContent = 'Loading checkpoint ' + (index+1) + '…' }, 650)
    const image = await picture(index)
    if (request !== ticket) return
    clearTimeout(linger)
    if (!image || image.naturalWidth === 0) { upcoming = null; return fail() }
    const row = list[index]
    current = index
    status.textContent = ''
    frame.replaceChildren(image)
    frame.setAttribute('aria-busy', 'false')
    get('.number').textContent = String(row.checkpoint).padStart(2,'0')
    get('.caption').textContent = row.label
    const total = row.cumulativeTokens
    get('.total').textContent = total == null ? 'Unavailable' : number.format(total)
    get('.cached').textContent = total && row.cachedTokens != null
      ? ratio.format(row.cachedTokens / total) + ' cached input' : ''
    // Commit money together with the decoded photograph, never on a pending seek.
    const estimate = amount(row.estimateCents)
    const since = index === 0 ? '' : amount(row.sinceCents)
    const label = index === 0 ? 'First checkpoint' : 'Since previous checkpoint'
    get('.estimate').textContent = estimate
    get('.since-label').textContent = label
    get('.since').textContent = since
    get('.through').textContent = String(row.checkpoint)
    get('.cache-units').textContent = number.format(row.cachedTokens)
    get('.input-units').textContent = number.format(row.uncachedInputTokens)
    get('.output-units').textContent = number.format(row.outputTokens)
    get('.sum-units').textContent = get('.total').textContent
    get('.cache-usd').textContent = amount(row.cachedInputCents)
    get('.input-usd').textContent = amount(row.uncachedInputCents)
    get('.output-usd').textContent = amount(row.outputCents)
    get('.sum-usd').textContent = estimate
    get('.breakdown').hidden = false
    description = slider.getAttribute('aria-valuetext') + '. ' + get('.total').textContent +
      ' cumulative tokens. ' + get('.cached').textContent + '. Estimated API equivalent ' +
      estimate + ' USD. ' + label + (since ? ' ' + since : '') + '.'
    slider.setAttribute('aria-valuetext', description)
    if (!moving && chapter.contains(document.activeElement) && document.activeElement !== slider) {
      get('.announce').textContent = description
    }
    for (const node of [play,previous,next,slider]) node.disabled = false
    if (document.activeElement === retry) play.focus()
    retry.hidden = true
    retry.removeAttribute('aria-disabled')
    transport()
    advance()
  }
  async function start() {
    if (opening || list) return
    opening = true
    frame.setAttribute('aria-busy', 'true')
    status.textContent = 'Loading the first view…'
    const controller = new AbortController()
    const deadline = setTimeout(() => controller.abort(), 15000)
    try {
      const inline = document.getElementById('local-history')
      const data = inline ? JSON.parse(inline.textContent) : await fetch('./history.json', {signal:controller.signal}).then(response => {
        if (!response.ok) throw Error('History unavailable')
        return response.json()
      })
      if (data.frames.length < 2 || data.frames.some((row,i) =>
        row.checkpoint !== i+1 || row.file !== 'history/' + String(i+1).padStart(2,'0') + '.webp')) throw Error('Invalid sequence')
      list = data.frames
      slider.max = String(list.length)
      get('.count').textContent = String(list.length)
      get('.context').textContent = data.note
      get('.scale').style.setProperty('--step', 100 / (list.length - 1) + '%')
      await show(0)
    } catch { fail() }
    finally { clearTimeout(deadline); opening = false }
  }
  play.addEventListener('click', () => {
    if (moving) return stop()
    moving = true
    transport()
    if (current !== wanted) return show(wanted)
    if (current === list.length-1) return show(0)
    advance()
  })
  const step = by => {
    const index = wanted + by
    if (!list || index < 0 || index >= list.length) return
    stop()
    show(index)
  }
  previous.addEventListener('click', () => step(-1))
  next.addEventListener('click', () => step(1))
  slider.addEventListener('input', () => {
    const index = slider.valueAsNumber - 1
    stop()
    clearTimeout(seek)
    clearTimeout(linger)
    ++ticket
    locate(index)
    seek = setTimeout(() => show(wanted), 48)
  })
  slider.addEventListener('change', () => show(slider.valueAsNumber - 1))
  slider.addEventListener('keydown', event => {
    if (event.key === ' ') { event.preventDefault(); if (!event.repeat) play.click() }
  })
  retry.addEventListener('click', () => {
    if (retry.getAttribute('aria-disabled') === 'true') return
    retry.setAttribute('aria-disabled', 'true')
    if (list) show(wanted)
    else start()
  })
  // Receiving keyboard focus should never itself press the retry button.
  const begin = () => { if (retry.hidden) start() }
  chapter.addEventListener('focusin', begin)
  document.querySelector('.to-history').addEventListener('click', begin)
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop() })
  addEventListener('pagehide', stop)
  reduce.addEventListener('change', stop)
  if ('IntersectionObserver' in window) {
    const nearby = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting && e.intersectionRect.height > 0)) { nearby.disconnect(); begin() }
    }, {threshold:[0,.01]})
    nearby.observe(chapter)
    new IntersectionObserver(entries => {
      if (!entries[entries.length - 1].isIntersecting) stop()
    }).observe(frame)
  } else {
    const near = () => {
      if (chapter.getBoundingClientRect().top >= innerHeight) return
      removeEventListener('scroll',near)
      begin()
    }
    addEventListener('scroll',near,{passive:true})
    near()
  }
})()
