/**
 * Stereo companion to record.mjs. A tick log includes the poses actually
 * presented to the camera. Replay the hydraulic inputs through the shipping
 * solver and check them against every recorded surface before writing audio.
 *
 *   node tools/mix.mjs captures short portrait full rescue
 *
 * Each take produces a 48 kHz / 24-bit WAV and a JSON sync report. A trimmed
 * take retains its whole pre-roll in the mix so filtering and tails continue.
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { open, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const [directory = 'captures', ...takes] = process.argv.slice(2)
if (!takes.length) takes.push('short', 'full')
const sha256 = data => createHash('sha256').update(data).digest('hex')
const root = fileURLToPath(new URL('../', import.meta.url))
const bundle = await build({
  absWorkingDir: root, bundle: true, write: false, minify: true,
  stdin: {resolveDir: root, contents: `
    import { harbor } from './src/audio'
    import { RACK_BITE_MS } from './src/audio/impacts'
    import { RACK_SLACK } from './src/audio/rack'
    import { createSim } from './src/sim'
    import { makeGravity } from './src/water/gravity'
    import { hullMotion } from './src/boats/motion'
    import { STEP } from './src/api'
    import { aperture } from './src/story/state'
    import { homecoming } from './src/village/homecoming'
    import { FIRST_LIGHT } from './src/village/kitchen'
    window.replay = { homecoming, harbor, createSim, STEP, aperture, FIRST_LIGHT, RACK_BITE_MS, RACK_SLACK, makeGravity, hullMotion }
  `},
})

// A complete crossing can run for at most 130 s. Check the sidecar and
// the exact trace bytes before sending a potentially stale take to Chrome.
async function readCapture(filename, limit) {
  const file = await open(filename, 'r')
  try {
    const info = await file.stat()
    if (!info.isFile() || !info.size || info.size > limit) throw Error('Invalid capture size: ' + filename)
    return await file.readFile()
  } finally {
    await file.close()
  }
}

async function loadTake(path, name) {
  if (!['probe', 'short', 'portrait', 'full', 'rescue'].includes(name)) throw Error('Unknown take')
  const video = JSON.parse((await readCapture(path + '.json', 512 * 1024)).toString('utf8'))
  const {fps, skip, encoded, seconds, width, height, scale, excerpt, traceSha256} = video
  if (video.name !== name || fps !== 60 || !Number.isInteger(skip) || skip < 0 ||
      !Number.isInteger(encoded) || encoded < 1 || skip + encoded > 130 * fps ||
      seconds !== encoded / fps || ![width, height, scale].every(v => Number.isInteger(v) && v > 0) ||
      (name === 'rescue' ? !skip || excerpt?.from !== skip || excerpt?.to !== skip + encoded : skip !== 0)) {
    throw Error('Invalid recording range for ' + name)
  }
  const bytes = await readCapture(path + '-ticks.json', 32 * 1024 * 1024)
  if (sha256(bytes) !== traceSha256) throw Error('Trace differs from the recording for ' + name)
  // The rescue excerpt inherits full marks but ends before the stairs.
  const reunion = name === 'full' && Number.isInteger(video.marks?.reunion) ? video.marks.reunion : undefined
  return {source: bytes.toString('utf8'), traceSha256, expected: {fps, skip, encoded, seconds, width, height, scale, reunion}}
}

// This entire function runs in Chrome. Update the same objects held by the
// mixer's spatial voices, including the pet reference held during a whistle.
async function mix({source, name, expected}) {
  const {homecoming, harbor, createSim, STEP, aperture, FIRST_LIGHT, RACK_BITE_MS, RACK_SLACK} = window.replay
  const trace = JSON.parse(source)
  const {frames, fps, skip} = trace
  if (name !== trace.name || 1 / fps !== STEP ||
      ['fps', 'skip', 'seconds', 'width', 'height', 'scale'].some(k => trace[k] !== expected[k]) ||
      !Array.isArray(frames) || frames.length !== skip + expected.encoded ||
      !frames.every((frame, i) => frame?.tick === i + 1)) {
    throw Error('Expected a matching 60 Hz take with a nonempty delivery range')
  }
  const sampleRate = 48000, samples = sampleRate / fps, offset = samples * skip
  const ac = new OfflineAudioContext(2, samples * frames.length, sampleRate)
  const sim = createSim()
  // The two surf banks read the same crests as the hulls in a manual draw.
  const tide = window.replay.makeGravity(sim)
  window.replay.hullMotion.set(sim, tide)
  const {keeper, story, boats, camera} = structuredClone(frames[0])
  const terrier = {b: frames[0].terrier}
  const ctx = {sim, keeper, story, camera, scene: {userData: {boats, terrier}},
    gatePosition: {x: 5.45, z: -7}, controls: {muted: false}}

  // Monitor actual starts without replacing any sound. Distinctive clip
  // lengths identify a handful of key events in the known recording bank.
  const clips = {}, starts = {}, reference = {}
  const checkRun = expected.reunion !== undefined
  const effects = {
    [RACK_BITE_MS]: 'rack', 124: 'pawl', 449: 'seat',
    7200: 'bell', 1180: 'window', 557: 'latch', 470: 'lock', 370: 'dock', 860: 'shake',
    385: 'whistle', 231: 'yap', 174: 'reply', 590: 'wood', 230: 'haul', 310: 'cargo', 460: 'snuffle',
    220: 'tag', 160: 'paw', 94: 'detent', 250: 'strain', 307: 'pilot',
    758: 'outerGull', 996: 'innerGull',
  }
  const makeSource = ac.createBufferSource.bind(ac)
  ac.createBufferSource = () => {
    const node = makeSource()
    const start = node.start.bind(node)
    node.start = (...args) => {
      const length = Math.round(node.buffer.duration * 1000)
      clips[length] = (clips[length] ?? 0) + 1
      const key = checkRun && length === 160 && entrance.dash.active ? 'runPaw'
        : checkRun && length === 483 ? 'palm' : effects[length]
      if (key) (starts[key] ??= []).push(Math.max(ac.currentTime, args[0] || 0))
      start(...args)
    }
    return node
  }
  const entrance = ctx.scene.userData.entrance = homecoming(ctx)
  const bus = harbor(ctx, ac)
  let skew = 0, error = 0, rendered = 0
  let appeared = keeper.z <= -18.75
  const answering = r => !!r && r.age >= (r.sent === 2 ? .75 : .25) + .14
  const struck = s => s.bellStruck ?? (s.bell >= 1)
  function update(i) {
    const frame = frames[i], p = frames[i - 1]
    if (i !== rendered) throw Error('Non-contiguous tick at frame ' + i)
    sim.moon = frame.moon
    sim.gateTarget = frame.gateTarget
    sim.gateByHand = !!frame.gateByHand
    if (frame.rim !== undefined) {
      if (!Number.isFinite(frame.rim) || frame.rim < 0 || frame.rim > 1) throw Error('Invalid rim input')
      sim.gate = frame.rim
      sim.gateVelocity = 0
    }
    sim.step(STEP)
    tide.update(STEP)
    tide.render(1)
    for (const key of ['gate', 'sea', 'court', 'flow']) {
      const difference = Math.abs(frame[key] - sim[key])
      if (!(difference < 1e-7)) throw Error('Divergence at tick ' + frame.tick + ' for ' + key)
      error = Math.max(error, difference)
    }
    const time = i / fps
    skew = Math.max(skew, Math.abs(ac.currentTime - time))
    Object.assign(keeper, frame.keeper)
    Object.assign(camera, frame.camera)
    if (boats.length !== 3 || frame.boats.length !== 3) throw Error('Missing hull pose')
    for (let b = 0; b < boats.length; b++) Object.assign(boats[b], frame.boats[b])
    Object.assign(story.pet, frame.story.pet)
    Object.assign(story, frame.story, {pet: story.pet})
    terrier.b = frame.terrier
    if (![keeper.x, keeper.z, story.pet.x, story.pet.z, camera.position.z,
          camera.quaternion.w, terrier.b.cycle, terrier.b.shake, story.callAt].every(Number.isFinite)) {
      throw Error('Missing listener or animation data at tick ' + frame.tick)
    }
    function expect(key, delay = 0) {
      (reference[key] ??= []).push(time + delay)
    }
    if (story.callAt >= 0 && p?.story.callAt !== story.callAt) {
      expect('whistle')
      expect('yap', .56)
      expect('reply', .87)
    }
    // The first glimpse uses the same soft yap as the second half of a reply.
    if (!appeared && keeper.z <= -18.75) {
      appeared = true
      if (sim.time - story.callAt > 2 && keeper.z > -20 && !story.rescued) expect('reply')
    }
    // Every take starts closed. A tiny movement within the slack does
    // not engage the rack, even if a hull creaks on that same tick.
    if (!reference.gate && frame.gate > 0 && Math.max(frame.gate, frame.gateTarget) >= RACK_SLACK) expect('gate')
    if (frame.gate === 1 && p?.gate < 1) expect('seat')
    if (story.stop === 'skiff' && !reference.snuffle) expect('snuffle')
    if (story.secured && !p?.story.secured) expect('dock')
    if (terrier.b.jump > 0 && !reference.leap) expect('leap')
    if (story.rescued && !p?.story.rescued) expect('landing')
    if (story.rescued && terrier.b.shake > .045 && !reference.shake) expect('shake')
    for (let j = 0; j < 2; ++j) if (story.lit[j] && !p?.story.lit[j]) expect('lock')
    if (story.pipLine >= .31 && p?.story.pipLine < .31) expect('lanyard')
    if (story.pipLine >= .56 && p?.story.pipLine < .56) {
      expect('catch')
      expect('catch', .045)
    }
    if (p && (aperture(story) > .4) !== (aperture(p.story) > .4)) expect('shutter')
    if (answering(story.shutter) && !answering(p?.story.shutter)) expect('pilot', .18)
    if (struck(story) && p && !struck(p.story)) {
      expect('bell', .018)
      // Two separate voices should reach this particular listener.
      // Use the filmed ear position and the surveyed quay coping.
      const ear = camera.position
      const travel = Math.hypot(ear.x - 21.5, ear.y - 4.21, ear.z + 63.95) / 343
      expect('outerGull', .172 + travel)
      expect('innerGull', .401 + travel)
    }
    if (keeper.home && !p?.keeper.home) expect('window', .12)
    if (story.welcomeAt >= 0 && !reference.latch && sim.time - story.welcomeAt > FIRST_LIGHT) {
      expect('latch', .055)
    }
    entrance.update(STEP)
    if (checkRun) {
      const {dash, previousDash} = entrance
      // A forepaw crosses each stair sooner than it crosses a market flag.
      const n = reference.runPaw?.length ?? 0
      if (n < 16 && dash.stride >= n + (n < 8 ? .73 : .80)) expect('runPaw')
      if (dash.touch > 0 && !previousDash.touch && frame.tick !== expected.reunion) {
        throw Error('Doorway timing differs from the recording')
      }
      if (dash.pat >= .86 && !reference.palm) expect('palm')
    }
    bus.render(STEP)
    rendered++
  }
  // 800 samples per video frame. Web Audio suspends at render-quantum
  // boundaries. Take the nearest boundary, then measure the actual offset.
  update(0)
  const resumes = []
  for (let i = 1; i < frames.length; i++) {
    const t = (Math.round(i * samples / 128) * 128 + .001) / sampleRate
    resumes.push(ac.suspend(t).then(() => {
      try { update(i) } finally { void ac.resume() }
    }))
  }
  const [out] = await Promise.all([ac.startRendering(), Promise.all(resumes)])
  if (rendered !== frames.length || skew > 128 / sampleRate + 1e-7) throw Error('Audio clock drift')
  let cueError = 0
  // Check the first loaded bite separately from any later re-grabs.
  // The launch and landing clips also recur on the walk.
  const bank = {gate: 'rack', leap: 'tag', landing: 'paw', shutter: 'detent',
                lanyard: 'strain', catch: 'detent'}
  if (name === 'full' && (reference.shutter?.length !== 6 || reference.pilot?.length !== 3)) {
    throw Error('Expected three complete shutter cycles in the full take')
  }
  if (name === 'full' && (!reference.lanyard || !reference.catch || !reference.latch)) {
    throw Error('Missing line release or doorstep light in the full take')
  }
  if (name === 'full' && reference.bell?.length !== 1) {
    throw Error('Expected one clapper strike in the full take')
  }
  if (checkRun && (reference.runPaw?.length !== 16 || !reference.palm)) {
    throw Error('Incomplete run to the door')
  }
  for (const key of ['gate', 'seat', 'snuffle', 'dock', 'leap', 'landing', 'shake', 'lock', 'shutter', 'pilot',
                     'lanyard', 'catch', 'bell', 'outerGull', 'innerGull', 'window', 'latch',
                     'whistle', 'yap', 'reply', 'runPaw', 'palm']) {
    const expected = reference[key] ?? [], actual = starts[bank[key] ?? key] ?? []
    if (!bank[key] && actual.length !== expected.length) throw Error('Cue count mismatch for ' + key)
    for (const t of expected) {
      const nearest = actual.reduce((a, b) => Math.abs(a - t) < Math.abs(b - t) ? a : b, Infinity)
      const delta = Math.abs(nearest - t)
      if (!(delta < .003)) throw Error('Missing or late ' + key + ' at ' + t)
      if (bank[key]) (starts[key] ??= []).push(nearest)
      cueError = Math.max(cueError, delta)
    }
  }
  delete starts.detent
  delete starts.strain
  delete starts.tag
  delete starts.paw
  const left = out.getChannelData(0).subarray(offset)
  const right = out.getChannelData(1).subarray(offset)
  const count = left.length
  let peak = 0, l = 0, r = 0, lr = 0
  function smooth(t) {
    return t >= 1 ? 1 : t * t * (3 - 2 * t)
  }
  for (let i = 0; i < count; i++) {
    const fade = smooth((count - 1 - i) / (.48 * sampleRate)) *
      (skip ? smooth(i / (.05 * sampleRate)) : 1)
    const a = left[i] *= fade, b = right[i] *= fade
    l += a*a
    r += b*b
    lr += a*b
    peak = Math.max(peak, Math.abs(a), Math.abs(b))
  }
  const correlation = lr / Math.sqrt(l * r)
  if (!(Math.abs(correlation) < .9999 && peak > .001 && peak < 1)) throw Error('Invalid stereo signal')
  // One gain for the entire take. Leave space for intersample peaks in AAC.
  const gain = Math.min(3.55, .80 / peak)
  window.rendered = {left, right, gain}
  const events = Object.fromEntries(Object.entries(starts).map(([key, times]) => [
    key, times.map(t => +(t - skip / fps).toFixed(6)).filter(t => t >= 0 && t < count / sampleRate),
  ]))
  return {name, fps, sampleRate, channels: 2, bits: 24, frames: rendered - skip, skip,
    samples: count, seconds: count / sampleRate, gain, inputPeak: peak, peak: peak * gain,
    rms: [Math.sqrt(l / count) * gain, Math.sqrt(r / count) * gain], correlation,
    maxHydraulicError: error, maxTickSkewMs: skew * 1000, maxCueSkewMs: cueError * 1000,
    events, sourceCountsWithPrerollByDurationMs: clips}
}

function pcm({first, last}) {
  const {left, right, gain} = window.rendered
  const bytes = new Uint8Array(6 * (last - first))
  let pos = 0
  for (let i = first; i < last; i++) {
    const l = Math.round(left[i] * gain * 8388607), r = Math.round(right[i] * gain * 8388607)
    bytes[pos++] = l
    bytes[pos++] = l >> 8
    bytes[pos++] = l >> 16
    bytes[pos++] = r
    bytes[pos++] = r >> 8
    bytes[pos++] = r >> 16
  }
  if (typeof bytes.toBase64 === 'function') return bytes.toBase64()
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(s)
}

function waveHeader({samples, sampleRate, channels, bits}) {
  const stride = channels * bits / 8, size = samples * stride
  const wav = Buffer.alloc(44)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + size, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(channels, 22)
  wav.writeUInt32LE(sampleRate, 24)
  wav.writeUInt32LE(sampleRate * stride, 28)
  wav.writeUInt16LE(stride, 32)
  wav.writeUInt16LE(bits, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(size, 40)
  return wav
}

// Keep just one block of PCM in Node. Replace the previous WAV only
// after the last block and a clean browser close for this take.
async function saveWave(filename, result, page, errors) {
  const temporary = filename + '.' + randomUUID() + '.tmp'
  const hash = createHash('sha256')
  const file = await open(temporary, 'wx')
  async function append(bytes) {
    await file.writeFile(bytes)
    hash.update(bytes)
  }
  try {
    try {
      await append(waveHeader(result))
      const block = 4 * result.sampleRate
      for (let first = 0; first < result.samples; first += block) {
        const last = Math.min(result.samples, first + block)
        const bytes = Buffer.from(await page.evaluate(pcm, {first, last}), 'base64')
        if (bytes.length !== (last - first) * 6) throw Error('Incomplete PCM read')
        await append(bytes)
      }
    } finally {
      await file.close()
    }
    await page.close()
    if (errors.length) throw Error(errors.join('\n'))
    await rename(temporary, filename)
  } catch (error) {
    await unlink(temporary)
    throw error
  }
  return hash.digest('hex')
}

const browser = await chromium.launch(windowsChromeQA({channel: 'chrome', headless: true}))
try {
  for (const name of takes) {
    const path = join(directory, name)
    const {source, traceSha256, expected} = await loadTake(path, name)
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addScriptTag({content: bundle.outputFiles[0].text})
    const result = await page.evaluate(mix, {source, name, expected})
    result.traceSha256 = traceSha256
    result.wavSha256 = await saveWave(path + '.wav', result, page, errors)
    await writeFile(path + '-mix.json', JSON.stringify(result, null, 2) + '\n')
    console.log(name, result.seconds + ' s stereo', 'peak', result.peak.toFixed(3),
      'max cue skew', result.maxCueSkewMs.toFixed(3) + ' ms')
  }
} finally {
  await browser.close()
}
