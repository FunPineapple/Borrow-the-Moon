/** A pressure front crosses the sole, from the outside corner of the heel
 * to the ball of the foot. The tread catches and slips on the stone. */
export function keeperSoles(ac: BaseAudioContext, noise: AudioBuffer, seed: () => number) {
  const hz = 22050, dust = noise.getChannelData(0)

  function contact(random: () => number, wet = false, plank = false) {
    const clip = ac.createBuffer(1, Math.ceil(hz * (wet ? .24 : .27)), hz)
    const data = clip.getChannelData(0)
    // Times in milliseconds. A short load, followed by the much smaller
    // shearing forces from the tread sliding across individual grains.
    function press(at: number, rise: number, tail: number, load: number, shear: number) {
      const release = Math.exp(-1000 / (hz * tail)), attack = Math.exp(-1000 / (hz * rise))
      let j = Math.floor(random() * dust.length), fade = 1, onset = 1, bite = 0
      for (let i = Math.round(at * hz / 1000); i < data.length && fade > .002; i++) {
        const grain = dust[j++]
        if (j === dust.length) j = 0
        bite = Math.abs(grain) > (wet ? .976 : .993) ? 1 : bite * (wet ? .925 : .963)
        data[i] += (1 - onset) * fade * (load * fade + shear * grain * ((wet ? .43 : .24) + bite))
        fade *= release
        onset *= attack
      }
    }
    // Broad, heavily damped response. The stiff edges pass the brief
    // scratches while the rubber compresses slowly under the same load.
    function finish() {
      let edge = 0, tread = 0, weight = 0, rest = 0, speed = 0, peak = .0001
      const cut = wet ? .65 : plank ? .28 : .39
      const fast = plank ? .064 : .093
      for (let i = 0; i < data.length; ++i) {
        edge += .73 * (data[i] - edge)
        tread += cut * (edge - tread)
        if (wet) weight += .24 * (tread - weight)
        else {
          // The sole loads and returns partly through the heel pad. Follow
          // its mass as well as the much quicker surface scratches.
          speed += fast * (tread - weight - 1.14 * speed)
          weight += fast * speed
        }
        const force = (wet ? .46 : plank ? .19 : .24) * tread + weight
        rest += (wet ? .082 : .023) * (force - rest)
        const x = force - rest
        data[i] = x / (1 + .88 * Math.abs(x)) * Math.min(1, i / 38, (data.length - 1 - i) / 390)
        peak = Math.max(peak, Math.abs(data[i]))
      }
      const gain = (wet ? .68 : .56) / peak
      for (let i = 0; i < data.length; i++) data[i] *= gain
      return clip
    }
    return {press,finish}
  }
  // Each heel catches at its own angle. The outside corner strikes, the
  // heel takes up the load, and successive rows of lugs turn onto the stone.
  function boot(toe: number, rub: number, heel: number, load: number, random: () => number, plank = false) {
    const {press,finish} = contact(random,false,plank)
    press(.19 * heel, .42, 3.9, .12, .76 * rub)
    press(heel, .41 * heel, 9 + heel, load, .89)
    press(heel * 2.8 + 1.4, 1.18, plank ? 30 : 18, -.24 * load, .71 * rub)
    press(toe * .38, 5.4, toe * .72, .06, .86 * rub)
    press(toe, 1.31 * rub, 12, .31 / load, .78)
    press(toe + heel * 3.9, 2.4, 19, -.11, .54 * rub)
    return finish()
  }
  // Reserve only the random choices at unlock. Render each contact on
  // its first use, leaving the order of the harbor's random stream intact.
  function reserve(count: number, render: (draw: () => number) => AudioBuffer) {
    const choices = Float64Array.from({length:count}, () => seed())
    let clip: AudioBuffer | undefined, i = 0
    return () => clip ??= render(() => choices[i++])
  }
  const sole = reserve(6, draw => boot(48,.94,2.7,1.07,draw))
  const left = reserve(6, draw => boot(55,1.04,4.1,.98,draw))
  const splash = reserve(1 + 20 * 4, draw => {
    const water = contact(draw,true)
    water.press(0, 1.6, 32, .28, .99)
    for (let i = 0; i < 20; i++) {
      const d = draw()
      water.press(3 + 137 * d * d, .18 + .45 * draw(), 2 + 8 * draw(), .37 - .58 * d, .95 - .61 * d)
    }
    return water.finish()
  })
  // Use the same pressure envelope while the field recordings are still
  // loading. A film of water cushions the heel, delaying some of its weight
  // by about 1 ms. Never filter a buffer that is already playing.
  function tread(make: () => AudioBuffer) {
    let dry: AudioBuffer | undefined, film: AudioBuffer | undefined
    return (damp = false) => {
      dry ??= make()
      if (!damp) return dry
      if (film) return film
      const base = dry.getChannelData(0)
      film = ac.createBuffer(1,base.length,hz)
      const data = film.getChannelData(0)
      let weight = 0
      for (let i=0; i<data.length; i++) {
        weight += .19*((i<16 ? 0 : base[i-16])-weight)
        data[i] = .23*base[i] + .68*weight
      }
      return film
    }
  }
  // A different catch on a short stride. Keep these variations separate
  // from the shared stream used by the rack, the bell and the gulls.
  function grain(word: number) {
    return () => ((word = (Math.imul(word,1664525)+1013904223) >>> 0) / 4294967296)
  }
  const rightHeel = tread(sole), leftHeel = tread(left)
  const foreRight = tread(() => boot(44,.92,3.5,1.1,grain(0x616e6368)))
  const foreLeft = tread(() => boot(47,.84,2.9,1.03,grain(0x6d6f6f72)))
  return {
    get sole() { return sole() },
    get left() { return left() },
    get splash() { return splash() },
    heel: (left:boolean, damp = false) => left ? leftHeel(damp) : rightHeel(damp),
    scrape: tread(() => boot(71,1.29,3.1,.97,grain(0x46544c54))),
    timber: tread(() => boot(44,.71,3.8,1.14,grain(0x54494d42),true)),
    turnover: (left:boolean, damp = false) => left ? foreLeft(damp) : foreRight(damp),
  }
}
