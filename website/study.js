// A muted capture of one full game cycle. No movie data is requested on arrival.
(() => {
  const root = document.querySelector('.study')
  const video = root.querySelector('video')
  const toggle = root.querySelector('.toggle-loop')
  const replay = root.querySelector('.again')
  const status = root.querySelector('.loop-status')
  const link = root.querySelector('.gif')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const pool = video.parentElement
  let saving = Boolean(navigator.connection?.saveData)
  let paused = false, optedIn = false
  let inView = false, ticket = 0, alternative, loading
  let useGIF = !video.canPlayType('video/mp4')
  const active = () => !paused && inView && !document.hidden && (optedIn || !(reduce.matches || saving))

  function label(running) {
    toggle.classList.toggle('running', running)
    toggle.querySelector('span').textContent = running ? 'Pause loop' : 'Play loop'
  }
  function stop() {
    ++ticket
    clearTimeout(loading)
    video.pause()
    if (alternative) {
      alternative.onload = alternative.onerror = null
      alternative.removeAttribute('src')
      alternative.remove()
    }
    alternative = null
    video.hidden = false
    status.textContent = ''
    label(false)
  }
  function fallback() {
    if (useGIF) return
    stop()
    useGIF = true
    video.removeAttribute('src')
    video.load()
    sync()
  }
  function animate() {
    const image = new Image()
    const request = ++ticket
    alternative = image
    image.alt = video.getAttribute('aria-label')
    image.onload = () => {
      if (request !== ticket || !active()) return
      clearTimeout(loading)
      video.hidden = true
      video.after(image)
      label(true)
      status.textContent = ''
    }
    image.onerror = () => {
      if (request !== ticket) return
      paused = true
      stop()
      useGIF = !video.canPlayType('video/mp4')
      status.textContent = 'Could not load the loop. Press Play loop to retry.'
    }
    image.src = link.href
  }
  async function sync() {
    if (!active()) return stop()
    if (alternative || !video.paused) return
    clearTimeout(loading)
    loading = setTimeout(() => { status.textContent = 'Loading the loop…' }, 750)
    label(true)
    if (useGIF) return animate()
    if (!video.getAttribute('src')) video.src = video.dataset.src
    const request = ++ticket
    try {
      video.muted = true
      await video.play()
      if (request !== ticket) return
      clearTimeout(loading)
      status.textContent = ''
    } catch (error) {
      if (request !== ticket) return
      if (error.name !== 'NotAllowedError') return fallback()
      paused = true
      stop()
    }
  }
  function poster() {
    if (!video.getAttribute('poster')) video.poster = video.dataset.poster
  }
  function visible() {
    const box = pool.getBoundingClientRect()
    const shown = Math.min(box.bottom,innerHeight) - Math.max(box.top,0)
    return shown > Math.min(110,box.height * .35)
  }
  function onScroll() {
    const next = visible()
    if (next === inView) return
    inView = next
    if (inView) poster()
    sync()
  }
  function restore() {
    inView = visible()
    if (inView) poster()
    sync()
  }
  function playHere() {
    if (!visible()) pool.scrollIntoView({block:'center', behavior:'instant'})
    paused = false
    optedIn = true
    restore()
  }
  toggle.hidden = replay.hidden = false
  toggle.addEventListener('click', () => {
    if (!toggle.classList.contains('running')) return playHere()
    paused = true
    optedIn = false
    stop()
  })
  replay.addEventListener('click', () => {
    stop()
    if (!useGIF && video.hasAttribute('src')) {
      if (video.readyState < video.HAVE_FUTURE_DATA) video.load()
      else video.currentTime = 0
    }
    playHere()
  })
  video.addEventListener('error', fallback)
  video.addEventListener('waiting', () => {
    if (!active() || useGIF || video.paused) return
    clearTimeout(loading)
    loading = setTimeout(() => { if (active()) status.textContent = 'Buffering the loop…' }, 950)
  })
  video.addEventListener('playing', () => {
    if (useGIF || video.paused) return
    clearTimeout(loading)
    status.textContent = ''
  })
  reduce.addEventListener('change', () => {
    if (reduce.matches) optedIn = false
    restore()
  })
  navigator.connection?.addEventListener?.('change', () => {
    const next = Boolean(navigator.connection.saveData)
    if (next === saving) return
    saving = next
    if (saving) optedIn = false
    restore()
  })
  document.addEventListener('visibilitychange', restore)
  addEventListener('pagehide', stop)
  addEventListener('pageshow', restore)
  root.addEventListener('focusin', poster, {once:true})
  document.querySelector('.jump').addEventListener('click', poster, {once:true})
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(onScroll, {threshold:[0,.1,.2,.3,.36,.5,1]}).observe(pool)
  } else {
    addEventListener('scroll', onScroll, {passive:true})
    addEventListener('resize', onScroll)
    onScroll()
  }
})()
