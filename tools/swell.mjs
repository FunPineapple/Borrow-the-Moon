/**
 * Read back the displaced water on a real build with WebGL 2 transform feedback.
 * Run with node tools/swell.mjs --dist=dist. No clock or frame-rate claims.
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { preview } from 'vite'

const { values } = parseArgs({options:{dist:{type:'string',default:'dist'}}})

// The shipping water program already exports height and the mean hydraulic
// stage. Ask for those outputs at link time. Replay the same VAO as points
// with rasterization disabled, once per sample, so each vertex occurs once.
function instrument() {
  const api = WebGL2RenderingContext.prototype, water = new WeakSet()
  const link = api.linkProgram, draw = api.drawElements
  api.linkProgram = function(program) {
    const found = this.getAttachedShaders(program).some(shader => {
      if (this.getShaderParameter(shader,this.SHADER_TYPE) !== this.VERTEX_SHADER) return false
      const s = this.getShaderSource(shader)
      return ['vPoint','vPool','vStage','vCrest'].every(id => s.includes(id))
    })
    if (found) {
      this.transformFeedbackVaryings(program,['vPoint','vStage'],this.INTERLEAVED_ATTRIBS)
      water.add(program)
    }
    return link.call(this,program)
  }
  let data, n, count, buffer, feedback, armed = false
  const sea = [], court = []
  window.beginSurvey = () => {
    const game = window.__moon
    const mesh = game.scene.getObjectByName('Tide and perched water').geometry
    const {position:p,pool} = mesh.attributes
    n = p.count
    count = mesh.index.count
    data = new Float32Array(n * 4)
    for (let i=0; i<n; i++) {
      const x=p.getX(i), z=p.getZ(i)
      if (pool.getX(i)) {
        if (x>1 && x<5 && z> -12 && z< -8) court.push(4*i)
      } else if (x> -22 && x< -10 && z> -32 && z< -4 && game.sim.sample(x,z).bed< -1.75) {
        sea.push(4*i)
      }
    }
    if (sea.length<10 || court.length<10) throw Error('Expected both water grids')
    return {sea:sea.length,court:court.length}
  }
  api.drawElements = function(mode,length,type,offset) {
    draw.call(this,mode,length,type,offset)
    if (!armed || length!==count || !water.has(this.getParameter(this.CURRENT_PROGRAM))) return
    const gl=this, target=gl.TRANSFORM_FEEDBACK_BUFFER
    const original=gl.getParameter(gl.TRANSFORM_FEEDBACK_BINDING)
    const prior=gl.getParameter(gl.TRANSFORM_FEEDBACK_BUFFER_BINDING)
    if (!buffer) {
      feedback=gl.createTransformFeedback()
      buffer=gl.createBuffer()
      gl.bindBuffer(target,buffer)
      gl.bufferData(target,data.byteLength,gl.STREAM_READ)
    }
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,feedback)
    gl.bindBufferBase(target,0,buffer)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS,0,n)
    gl.endTransformFeedback()
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.getBufferSubData(target,0,data)
    gl.bindBufferBase(target,0,null)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,original)
    gl.bindBuffer(target,prior)
    if (gl.getError()!==gl.NO_ERROR) throw Error('Failed to read the water program')
    armed=false
  }
  function peak(ids) {
    let value=0
    for (const i of ids) value=Math.max(value,Math.abs(data[i+1]-data[i+3]))
    if (!Number.isFinite(value)) throw Error('Non-finite height')
    return value
  }
  window.sampleSea = samples => {
    const game=window.__moon, {sim}=game
    let open=0, pond=0, separated=0, heave=0
    const hulls=[1,2,3].map(k=>game.scene.getObjectByName('Ferry '+k))
    for (let j=0; j<samples; j++) {
      armed=true
      game.step(4)
      if (armed) throw Error('Missing indexed water draw')
      open=Math.max(open,peak(sea))
      if (sim.court>sim.sea+.2) {
        separated++
        pond=Math.max(pond,peak(court))
      }
      hulls.forEach((h,i)=>{
        const b=game.scene.userData.boats[i]
        const shift=Math.abs(h.position.y-b.position.y)
        if (b.grounded && shift>1e-6) throw Error('Swell lifted a grounded keel')
        heave=Math.max(heave,shift)
      })
    }
    return {open,pond,separated,heave}
  }
}

async function check(browser,base,phone) {
  const view=phone?{viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}:
    {viewport:{width:1280,height:720}}
  const page=await browser.newPage(view)
  const errors=[]
  try {
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(instrument)
    await page.goto(base+'?manual&mute')
    await page.waitForFunction(()=>window.__moon?.ready)
    const vertices=await page.evaluate(()=>window.beginSurvey())
    const sample=n=>page.evaluate(k=>window.sampleSea(k),n)
    const first=await sample(16)
    await page.keyboard.press('End')
    const ebb=await sample(110)
    await page.keyboard.press('Home')
    const flood=await sample(110)
    await page.evaluate(()=>window.__moon.step(600))
    const settled=await sample(20)
    await page.keyboard.press('End')
    await sample(22)
    await page.keyboard.press('r')
    const restart=await sample(16)
    console.log(JSON.stringify({phone,vertices,first,ebb,flood,settled,restart}))
    assert.ok(ebb.open>.12 && flood.open>.12,'Missing surge during travel')
    assert.ok(ebb.separated>45 && flood.separated>25,'Missed the isolated court')
    assert.ok(Math.max(ebb.pond,flood.pond)<.009,'Ocean swell entered the isolated court')
    assert.ok(Math.max(first.open,settled.open,restart.open)<.065,'A tide train persisted at rest')
    assert.ok(ebb.heave>.03 && flood.heave>.03 && Math.max(ebb.heave,flood.heave)<.121,'Unexpected hull response')
    assert.ok(first.heave<1e-6 && restart.heave<1e-6 && settled.heave<.002,'Unexpected residual heave')
    assert.deepEqual(errors,[])
  } finally { await page.close() }
}

const server=await preview({configFile:false,logLevel:'error',build:{outDir:resolve(values.dist)},
  preview:{host:'127.0.0.1',port:0,open:false,strictPort:true}})
try {
  const browser=await chromium.launch(windowsChromeQA({channel:'chrome',headless:true}))
  try {
    const base='http://127.0.0.1:'+server.httpServer.address().port+'/'
    for (const phone of [false,true]) await check(browser,base,phone)
  } finally { await browser.close() }
} finally { await server.close() }
