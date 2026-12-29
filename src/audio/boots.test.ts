import test from 'node:test'
import assert from 'node:assert/strict'
import { fieldBoots } from './boots'
import { keeperSoles } from './sole'
import { initialFoley } from './layers'
import { fieldTake } from './field'

function bench() {
  let draws = 0, bytes = 0
  function buffer(_channels:number, n:number, rate:number) {
    const data = new Float32Array(n)
    bytes += data.byteLength
    return {duration:n/rate,sampleRate:rate,getChannelData:()=>data} as unknown as AudioBuffer
  }
  const clock = {createBuffer:buffer} as unknown as BaseAudioContext
  const noise = buffer(1,24000,24000)
  const air = noise.getChannelData(0)
  for (let i=0; i<air.length; i++) air[i] = Math.sin(i*.78)
  bytes = 0
  const base = keeperSoles(clock,noise,() => (++draws*.1357)%1)
  return {clock,base,cost:()=>({draws,bytes})}
}

test('a late field bank affects the next planting and leaves sounding heels alone', () => {
  let loaded = false, reads = 0
  const b = bench()
  const take = new Float32Array(4300)
  take[42] = .61
  const boots = fieldBoots(b.clock,b.base,() => { reads++; return loaded ? take : undefined })
  assert.deepEqual(b.cost(),{draws:93,bytes:0})
  assert.equal(reads,0)
  const dry = boots.heel(true)
  const playing = dry.getChannelData(0).slice()
  assert.equal(dry.sampleRate,22050)
  assert.equal(boots.left,b.base.left)
  assert.equal(boots.sole,b.base.sole)
  assert.equal(boots.splash,b.base.splash)
  assert.equal(boots.sleeve(),undefined)
  loaded = true
  const shoe = boots.heel(true), film = boots.heel(true,true)
  assert.equal(shoe.sampleRate,24000)
  assert.equal(shoe.duration,.27)
  assert.equal(shoe.getChannelData(0)[42],take[42])
  assert.ok(film.getChannelData(0)[42] < take[42])
  assert.deepEqual(dry.getChannelData(0),playing)
  assert.equal(boots.left,b.base.left)
  assert.equal(boots.sole,b.base.sole)
  assert.equal(boots.splash.duration,.24)
  assert.equal(boots.sleeve(true)?.duration,.35)
  assert.equal(b.cost().draws,93)
})

test('the field contacts land once per step, avoid recent repeats and replay from cache', async () => {
  await initialFoley
  const b = bench()
  const names = new Set<string>()
  const boots = fieldBoots(b.clock,b.base,name => {
    const take = fieldTake(name)
    assert.ok(take,name)
    names.add(name)
    return take
  })
  function walk() {
    const road: AudioBuffer[] = [], deck: AudioBuffer[] = [], water: AudioBuffer[] = []
    for (let i=0; i<180; i++) {
      const left = i%2 === 1
      road.push(i%9 === 1 ? boots.scrape() : i%5 < 3 ? boots.heel(left) : boots.turnover(left))
      deck.push(boots.timber())
      water.push(boots.splash)
      boots.sleeve(i%41===0)
    }
    for (const line of [road,deck,water]) {
      for (let i=0; i<line.length; i++) {
        assert.equal(line[i].sampleRate,24000)
        assert.equal(line[i].duration,line===water ? .24 : .27)
        assert.ok(!line.slice(Math.max(0,i-3),i).includes(line[i]))
      }
    }
    return road.concat(deck,water)
  }
  const first = walk(), cost = b.cost()
  assert.equal(names.size,33)
  assert.equal(cost.draws,93)
  assert.ok(cost.bytes < 900000)
  boots.resetSteps()
  assert.ok(walk().every((clip,i) => clip === first[i]))
  assert.deepEqual(b.cost(),cost)
})

test('freeing the lantern arm remembers shoulder movements across quiet walking steps', async () => {
  await initialFoley
  const b = bench()
  const boots = fieldBoots(b.clock,b.base)
  function reach() {
    return Array.from({length:12},(_,i) => {
      for (let n = 0; n < (13*i)%29; n++) boots.sleeve()
      const fold = boots.sleeve(true)
      assert.ok(fold && fold.duration === .35 && fold.sampleRate === 24000)
      return fold
    })
  }
  const folds = reach()
  for(let i=3;i<folds.length;i++) assert.equal(new Set(folds.slice(i-3,i+1)).size,4)
  boots.resetSteps()
  assert.ok(reach().every((buf,i) => buf===folds[i]))
})

test('a wet planting flattens the extra strike without losing the later drops', () => {
  const b = bench()
  const take = new Float32Array(4500)
  take[42] = .8
  take[2400] = -.33
  const boot = fieldBoots(b.clock,b.base,() => take)
  const splash = boot.splash.getChannelData(0)
  assert.ok(splash[42] > 0 && splash[42] < take[42] * .4)
  assert.equal(splash[2400],take[2400])
  assert.equal(boot.heel(true).getChannelData(0)[42],take[42])
})

test('Spray cycles through three cached contacts while the harbor takes are still loading', () => {
  const b = bench()
  const reads: string[] = []
  const boots = fieldBoots(b.clock, b.base, key => { reads.push(key); return undefined })
  assert.equal(b.cost().bytes, 0)
  const takes = [boots.pool(), boots.pool(), boots.pool()]
  assert.deepEqual(reads, [])
  assert.equal(new Set(takes).size, 3)
  for (const clip of takes) {
    assert.equal(clip.sampleRate, 24000)
    assert.ok(clip.duration >= .25 && clip.duration <= .5)
    assert.ok(clip.getChannelData(0).some(x => Math.abs(x) > .08))
  }
  const cost = b.cost()
  assert.equal(boots.pool(), takes[0])
  boots.resetSteps()
  assert.equal(boots.pool(), takes[0])
  assert.deepEqual(b.cost(), cost)
  // Ordinarily the wet foot would draw a shallow splash. Replacing it
  // with spray should leave the keeper's next step exactly as it was.
  boots.heel(true)
  const heel = reads.at(-1)
  boots.resetSteps()
  void boots.splash
  boots.heel(true)
  assert.equal(reads.at(-1), heel)
})
