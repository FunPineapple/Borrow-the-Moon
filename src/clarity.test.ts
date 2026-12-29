import { strict as assert } from 'node:assert'
import test from 'node:test'
import { budget, useDetail, type Display, type Sampling } from './clarity'

// A strict timer mock rejects nested queries, waiting for results and
// touching a timer after its context is lost or the handle is deleted.
function timers(ms = 3, display?: Display, enabled = true) {
  const live = new Set<object>()
  const sizes: (Sampling | null)[] = []
  let active: object | null = null, measured = 0, previous = 0
  const state = {
    ms, disjoint: false, lost: false, busy: false, enabled, timeout: false,
    caller: false, failCreate: false, width: 1920,
  }
  const gl = {
    get drawingBufferWidth() { return state.width },
    drawingBufferHeight: 1080, QUERY_RESULT_AVAILABLE: 4, QUERY_RESULT: 5, CURRENT_QUERY: 6,
    getExtension: () => state.enabled ? { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 } : null,
    getParameter: () => state.disjoint,
    isContextLost: () => state.lost,
    getQuery: () => state.caller ? {} : active,
    createQuery() {
      if (state.failCreate) return null
      const q = {}
      live.add(q)
      return q
    },
    beginQuery(target: number, q: object) {
      assert.ok(live.has(q) && !active && !state.lost && !state.caller)
      assert.equal(target,1)
      active = q
    },
    endQuery() {
      assert.ok(active && !state.lost)
      active = null
      measured++
    },
    deleteQuery(q: object) {
      assert.ok(q !== active && !state.lost && live.delete(q))
    },
    getQueryParameter(q: object, k: number) {
      assert.ok(live.has(q) && q !== active && !state.lost)
      if (k === 4) return !state.timeout
      assert.ok(k === 5 && !state.timeout)
      return state.ms * 1e6
    },
  } as unknown as WebGL2RenderingContext
  const detail = useDetail(gl, value => sizes.push(value), display)
  function run(frames: number, gap = 10) {
    for (let i=0; i<frames; i++) {
      previous += gap
      detail.before(previous, state.busy)
      detail.after()
    }
  }
  return { state, sizes, live, detail, run, count: () => measured }
}

test('Desktop sampling has a bounded footprint and a native fallback', () => {
  assert.deepEqual(budget(1920*1080,4), {factor:2,maxPixels:3840*2160})
  assert.deepEqual(budget(1920*1080,6), {factor:1.5,maxPixels:2880*1620})
  for (const ms of [0,.1,6.7,Infinity,NaN]) assert.equal(budget(1024*768,ms),null)
  for (const pixels of [NaN,0,3840*2160]) assert.equal(budget(pixels,3),null)
  const t = timers(3, undefined, false)
  t.run(550,1000/60)
  assert.deepEqual(t.sizes,[])
  assert.equal(t.count(),0)
})

test('A loss before first paint retires the old timer even when the next frame has a live context', () => {
  const t = timers()
  t.detail.lost()
  t.run(250)
  assert.equal(t.count(),0)
  assert.equal(t.live.size,0)
  assert.equal(t.sizes.length,0)
})

test('A GPU upgrade waits for release and short stalls do not forfeit it', () => {
  const t = timers()
  t.state.busy = true
  t.run(50)
  assert.equal(t.sizes.length,0)
  assert.equal(t.count(),14)
  assert.equal(t.live.size,0)
  t.state.busy = false
  t.run(1)
  assert.equal(t.sizes[0]?.factor,2)
  for(let i=0;i<10;i++) {
    t.detail.pause()
    t.run(1,1000)
  }
  assert.equal(t.sizes.length,1)
  t.run(7,24)
  assert.equal(t.sizes.length,1)
  t.run(50,24)
  assert.equal(t.sizes[1]?.factor,1.5)
  t.run(16,160)
  assert.equal(t.sizes[2],null)
  t.run(500)
  assert.equal(t.sizes.length,3)
  assert.equal(t.count(),14)
})

test('No timer still supports sustained relief, bounded recovery and a backoff after a failed recovery', () => {
  const t = timers(3, undefined, false)
  t.run(80,16)
  t.run(160,50)
  assert.deepEqual(t.sizes,[{factor:.84},{factor:.7}])
  t.run(330,16)
  assert.equal(t.sizes.length,2)
  t.run(100,16)
  assert.equal(t.sizes.at(-1)?.factor,.84)
  t.run(45,50)
  assert.equal(t.sizes.at(-1)?.factor,.7)
  t.run(1300,16)
  assert.equal(t.sizes.length,4)
  t.run(2600,16)
  assert.deepEqual(t.sizes.slice(4),[{factor:.84},null])
  assert.equal(t.count(),0)
})

test('A stable 30 Hz cap holds base resolution. High refresh needs several real seconds before an increase', () => {
  const t = timers(3, undefined, false)
  t.run(360,1000/30)
  t.run(950,1000/240)
  assert.equal(t.sizes.length,0)
  t.run(800,1000/240)
  assert.equal(t.sizes[0]?.factor,1.2)
  t.run(160,1000/30)
  assert.deepEqual(t.sizes.slice(1),[null])
})

test('Touch monitors real timing without GPU queries and a constrained scene never asks for extra pixels', () => {
  for (const limited of [false,true]) {
    const t = timers(3, { quality: 'low', touch: true, limited })
    t.run(480,1000/60)
    assert.deepEqual(t.sizes,limited ? [] : [{factor:1.2,maxPixels:1_500_000}])
    t.run(300,1000/30)
    assert.deepEqual(t.sizes.slice(1),limited ? [] : [null])
    t.run(130,48)
    assert.deepEqual(t.sizes.slice(-2),[{factor:.84},{factor:.7}])
    t.run(950,1000/60)
    assert.deepEqual(t.sizes.slice(-2),[{factor:.84},null])
    assert.equal(t.count(),0)
  }
})

test('Holds, hidden gaps, chapter resets and context loss do not leak a query or resize mid-gesture', () => {
  const t = timers()
  t.run(20)
  assert.equal(t.live.size,1)
  t.detail.pause()
  assert.equal(t.live.size,0)
  t.state.busy = true
  t.run(110,50)
  t.state.busy = false
  for (let i=0;i<10;i++) {
    t.detail.pause()
    t.run(1,30_000)
    t.run(21,50)
  }
  assert.deepEqual(t.sizes,[])
  t.detail.lost()
  t.run(180,50)
  assert.deepEqual(t.sizes,[{factor:.84},{factor:.7}])
  t.detail.dispose()
  t.run(1300,16)
  assert.equal(t.sizes.length,2)
})

test('An already small buffer and isolated long frames do not invite needless reallocations', () => {
  const t = timers(3, undefined, false)
  for (let i=0;i<9;i++) { t.run(1,450); t.run(70,16) }
  t.state.width = 380
  t.run(180,50)
  assert.deepEqual(t.sizes,[])
})

test('Invalid, contested, interrupted and slow probes leave the original buffer intact', () => {
  for(const fault of ['disjoint','resize','timeout','loss','caller','failCreate','late','invalid','dispose','slow','held']) {
    const t = timers(5)
    t.run(20)
    switch(fault) {
      case 'disjoint': t.state.disjoint = true; break
      case 'resize': t.state.width = 960; break
      case 'timeout': t.state.timeout = true; break
      case 'loss': t.state.lost = true; t.live.clear(); break
      case 'caller': t.state.caller = true; break
      case 'failCreate': t.state.failCreate = true; break
      case 'late': t.run(4,32); break
      case 'invalid': t.state.ms = NaN; break
      case 'dispose': t.detail.dispose(); break
      case 'slow': t.state.ms = 9; break
      case 'held': t.state.busy = true; break
    }
    t.run(230)
    t.state.busy = false
    t.run(50)
    assert.equal(t.live.size,0,fault)
    assert.deepEqual(t.sizes,[],fault)
  }
})
