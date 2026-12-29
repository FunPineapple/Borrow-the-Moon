import assert from 'node:assert/strict'
import test from 'node:test'
import { keeperSoles } from './sole'
import { initialFoley } from './layers'

test('each tread renders once on demand without changing later random choices', () => {
  let draws = 0, allocations = 0
  const clock = {
    createBuffer(_channels:number,n:number,rate:number) {
      allocations++
      assert.equal(rate,22050)
      const samples = new Float32Array(n)
      return { getChannelData: () => samples }
    },
  }
  const noise = Float32Array.from({length:3200},(_,i) => Math.sin(.73*i))
  const steps = keeperSoles(clock as unknown as BaseAudioContext,
    {getChannelData:()=>noise} as unknown as AudioBuffer, () => (++draws*.103)%1)
  assert.equal(allocations,0)
  assert.equal(draws,93)
  const voices = () => [steps.heel(false),steps.heel(true),steps.scrape(),
    steps.timber(),steps.turnover(true),steps.turnover(false),steps.splash,
    steps.heel(false,true),steps.heel(true,true),steps.turnover(true,true),steps.turnover(false,true)]
  const first = voices(), count = allocations
  assert.equal(new Set(first).size,11)
  assert.ok(voices().every((clip,i)=>clip===first[i]))
  assert.equal(allocations,count)
  assert.equal(draws,93)
  for (const clip of first) {
    const pcm = clip.getChannelData(0)
    assert.ok(pcm.every(x=>Math.abs(x)<1))
    assert.ok(pcm.some(x=>Math.abs(x)>.01))
  }
})

test('the sole keeps its weight through the roll on both dry and damp stone', async () => {
  await initialFoley
  const clock = {createBuffer(_channels:number, count:number) {
    const data = new Float32Array(count)
    return {getChannelData:() => data}
  }} as unknown as BaseAudioContext
  function bank(rate: number) {
    let word = 0x48617262
    const draw = () => ((word = (Math.imul(word,1664525)+1013904223) >>> 0) / 4294967296)
    const dust = Float32Array.from({length:rate*3}, () => 2*draw()-1)
    return keeperSoles(clock, {getChannelData:()=>dust} as unknown as AudioBuffer, draw)
  }
  // Approximate the midrange left on a small speaker. The soft contact
  // between heel and toe should be audible, below the initial impact.
  function roll(pcm: Float32Array) {
    let edge=0, pad=0, strike=0, rub=0
    for (let i=0; i<1323; i++) {
      edge += .51*(pcm[i]-edge)
      pad += .12*(edge-pad)
      if (i<441) strike += (edge-pad)**2
      if (i>=661) rub += (edge-pad)**2
    }
    return Math.sqrt((rub/662)/(strike/441))
  }
  for (const soles of [bank(22050),bank(48000)]) for (const take of [soles.heel,soles.turnover]) {
    for (const left of [false,true]) {
      const dry = take(left).getChannelData(0)
      const damp = take(left,true).getChannelData(0)
      for (const pcm of [dry,damp]) {
        assert.equal(pcm.length,Math.ceil(.27*22050))
        assert.ok(pcm.every(x=>Math.abs(x)<.941))
        const level = roll(pcm)
        assert.ok(level>.08 && level<.9, 'Pressure transfer relative to heel was '+level)
      }
      assert.ok(dry.subarray(661,1323).some((v,i)=>Math.abs(v-damp[i+661])>.04),
        'Film should change the weight transfer')
    }
  }
})
