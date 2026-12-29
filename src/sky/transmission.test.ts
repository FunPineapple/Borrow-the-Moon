import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Texture, Vector3 } from 'three'
import { makeTransmission, skyNoiseBytes } from './transmission'

const ice = skyNoiseBytes()

test('the sky texture retains the aperture meter’s red samples', () => {
  assert.equal(ice.length,256*256*4)
  let seed = 491
  for (let i=0; i<256*256; ++i) {
    seed = Math.imul(1664525,seed)+1013904223 | 0
    if (ice[4*i] !== seed >>> 24) assert.fail('ice sample ' + i)
    for (let j=0; j<3; ++j) seed = Math.imul(1664525,seed)+1013904223 | 0
  }
})

test('the opening cloud bank attenuates the moon and shifts the bright centre upward', () => {
  const meter = makeTransmission(new Texture(), ice)
  const direction = new Vector3(-.3197443,.0774223,-.9443354).normalize()
  const value = meter.sample(direction,.074619,0,0)
  // Compare the area average and first moment with the full cloud shader.
  assert.ok(Math.abs(value-.792)<.025)
  assert.ok(Math.abs(meter.centroid.y-.00278)<.001)
  assert.ok(Math.abs(meter.centroid.x)<.001)
  meter.sample(direction,.074619,180,.5)
  assert.equal(meter.sample(direction,.074619,0,0),value)
})

test('the moving aperture remains bounded across the weather seam and on setting', () => {
  const meter = makeTransmission(new Texture(), ice)
  const direction = new Vector3()
  const radius=.112
  for(let k=0;k<300;k++) {
    const azimuth=k*.04, altitude=.14+.42*Math.cos(k*.08)
    direction.set(Math.sin(azimuth),altitude,-Math.cos(azimuth)).normalize()
    const value=meter.sample(direction,radius,42.1457*k,k/300)
    assert.ok(value>=0 && value<=1)
    assert.ok(Math.hypot(meter.centroid.x,meter.centroid.y)<=radius)
  }
  direction.set(.1,.25,-.9).normalize()
  const seam=1/.000085
  const before=meter.sample(direction,radius,seam-.0001,.9)
  const after=meter.sample(direction,radius,seam+.0001,.9)
  assert.ok(Math.abs(before-after)<1e-5)
  assert.equal(meter.sample(direction.set(0,-1,0),radius,0,1),0)
  assert.deepEqual(meter.centroid,{x:0,y:0})
})
