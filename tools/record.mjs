/**
 * 60 Hz Chrome capture. See tools/capture.md for the recording workflow.
 * node tools/record.mjs http://127.0.0.1:4180/ full captures [--draft]
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream,createWriteStream} from 'node:fs'
import {mkdir, open, stat, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {chromium} from 'playwright'
import {captureReady,installTakes} from './takes.mjs'

const [url='http://127.0.0.1:4180/',name='short',dir='captures',mode='']=process.argv.slice(2).filter(s=>s!=='--require-rooms')
assert.ok(['probe','short','portrait','full'].includes(name),'Use probe, short, portrait or full')
assert.ok(['','--draft','--supersample'].includes(mode),'Use --draft or --supersample')
const draft=mode==='--draft', portrait=name==='portrait'
const scale=mode==='--supersample'?2:1
const [width,height]=(portrait?[1080,1920]:[1920,1080]).map(d=>draft?d/2:d)
const bitrate=draft?9_000_000:name==='full'?24_000_000:33_000_000
const location=new URL(url)
for(const p of ['manual','hidden','mute'])location.searchParams.set(p,'')
location.searchParams.set('quality',draft?'high':'capture')
const path=(id,suffix='.h264')=>join(dir,id+suffix)
await mkdir(dir,{recursive:true})

const browser=await chromium.launch(windowsChromeQA({channel:'chrome',headless:true}))
const frames=[], errors=[]
const raw=createHash('sha256')
let report
try {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,reducedMotion:'no-preference'})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(!r.ok() && r.status()>=400) errors.push('HTTP '+r.status()+' '+r.url())})
  await page.exposeFunction('playInput',async (kind,p)=>{
    const {mouse,keyboard}=page
    if(kind==='grab'){await mouse.move(...p);await mouse.down()}
    else if(kind==='move')await mouse.move(...p)
    else if(kind==='release')await mouse.up()
    else if(kind==='call')await keyboard.press('p')
    else if(kind==='down')await keyboard.down('Space')
    else if(kind==='up')await keyboard.up('Space')
    else throw Error('Unknown input '+kind)
  })
  await page.goto(location.href)
  await page.waitForFunction(captureReady,process.argv.includes('--require-rooms'),{timeout:30000})
  await page.evaluate(installTakes)
  const track=await open(path(name),'w')
  try {
    await page.exposeFunction('storeTake',async (batch,data)=>{
      frames.push(...JSON.parse(batch))
      if(data){
        const bytes=Buffer.from(data,'base64')
        await track.writeFile(bytes)
        raw.update(bytes)
      }
      if(frames.length%600===0)console.log(name+' · '+frames.length/60+' s')
      if(errors.length)throw Error(errors.join('\n'))
    })
    report=await page.evaluate(async({name,width,height,bitrate,scale})=>{
      const g=window.__moon, player=window.makeTake(name), checkRooms=window.captureRooms
      if(g.sim.tick!==0 || g.canvas.width!==width*scale || g.canvas.height!==height*scale)throw Error('Invalid initial capture state')
      const down=scale>1?new OffscreenCanvas(width,height).getContext('2d',{alpha:false}):null
      if(scale>1 && !down)throw Error('Missing 2D downsample support')
      if(down)down.imageSmoothingQuality='high'
      const config={codec:'avc1.64002a',width,height,framerate:60,
        bitrate,avc:{format:'annexb'},latencyMode:'realtime'}
      if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('Requires an AVC High 4.2 encoder')
      const queued=[], trace=[], offsets=[0], keys=[]
      let failed, interrupt
      const fail=error=>{failed??=error;interrupt?.(failed)}
      const lost=()=>fail(Error('WebGL context lost at tick '+g.sim.tick))
      const gl=g.renderer.getContext()
      const stamp=tick=>Math.round(tick*1e6/60)
      const encoder=new VideoEncoder({output(chunk){
        const index=offsets.length-1
        if(chunk.timestamp!==stamp(index))fail(Error('Unexpected timestamp at '+index))
        if(chunk.type==='key')keys.push(index)
        const packet=new Uint8Array(chunk.byteLength)
        chunk.copyTo(packet)
        queued.push(packet)
        offsets.push(offsets[index]+packet.byteLength)
      },error:fail})
      encoder.configure(config)
      // A codec failure can close the queue without a final dequeue event.
      // Bound both waits, even if the graphics context is restored later.
      async function waitForEncoder(flush=false){
        if(failed)throw failed
        let timer, ready
        try {
          await new Promise((resolve,reject)=>{
            interrupt=reject
            timer=setTimeout(()=>reject(Error('Encoder '+(flush?'flush':'queue')+
              ' stalled at tick '+g.sim.tick)),30000)
            if(flush)encoder.flush().then(resolve,reject)
            else {
              ready=()=>{if(encoder.encodeQueueSize<=4)resolve()}
              encoder.addEventListener('dequeue',ready)
              ready()
            }
          })
        } finally {
          interrupt=undefined
          clearTimeout(timer)
          if(ready)encoder.removeEventListener('dequeue',ready)
        }
      }
      async function drain(){
        const data=queued.length?await new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onload=()=>resolve(reader.result.split(',')[1])
          reader.onerror=reject
          reader.readAsDataURL(new Blob(queued.splice(0)))
        }):''
        // Send all nested poses as one JSON value across the bridge.
        // The disk trace uses the same representation.
        await window.storeTake(JSON.stringify(trace.splice(0)),data)
      }
      g.canvas.addEventListener('webglcontextlost',lost)
      try {
        while(!player.done){
          if(failed)throw failed
          const i=g.sim.tick
          await player.before()
          const keyFrame=i%150===0 || player.cut
          g.step(1)
          checkRooms?.()
          if(g.sim.tick!==i+1)throw Error('Simulation advanced out of step')
          if(!g.controls.hidden || g.controls.inspect)throw Error('Unexpected overlay at tick '+g.sim.tick)
          if(gl.isContextLost())lost()
          if(failed)throw failed
          // Read the canvas before yielding to the compositor. The game
          // keeps preserveDrawingBuffer disabled throughout recording.
          if(down)down.drawImage(g.canvas,0,0,width,height)
          const frame=new VideoFrame(down?.canvas??g.canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i),alpha:'discard'})
          try {encoder.encode(frame,{keyFrame})} finally {frame.close()}
          trace.push(player.after())
          if(encoder.encodeQueueSize>4)await waitForEncoder()
          if(trace.length>=60)await drain()
        }
        await waitForEncoder(true)
        await drain()
        if(failed)throw failed
        const detail=player.finish()
        if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during recording')
        return {...detail,config,keys,offsets,encoded:offsets.length-1,roomAtlas:checkRooms?.(),
          source:[...document.querySelectorAll('script[type=module][src]')].at(-1)?.getAttribute('src')}
      } finally {
        g.canvas.removeEventListener('webglcontextlost',lost)
        if(encoder.state!=='closed')encoder.close()
      }
    },{name,width,height,bitrate,scale})
  } finally {await track.close()}
  if(errors.length)throw Error(errors.join('\n'))
} finally {await browser.close()}

const {offsets,keys,encoded,excerpt}=report
assert.equal(frames.length,encoded,'Dropped frames')
assert.ok(frames.every((f,i)=>f.tick===i+1),'Mismatched simulation clock')
assert.equal((await stat(path(name))).size,offsets.at(-1),'Partial frame packet')
async function logs(id,skip,end,rawSha256){
  const count=end-skip
  const result=frames.slice(skip,end).filter((_,i)=>i%60===59).map(f=>{
    const {tick,moon,sea,court,gate,gateTarget,gateVelocity,gateByHand,flow,keeper:{x,y,z,waiting,home,stroke},
      story:{stop,secured,rescued,pipLine,shutter,beacon,pull,bell,callAt,welcomeAt,finish}}=f
    return {tick,moon,sea,court,gate,gateTarget,gateVelocity,gateByHand,flow,x,y,z,waiting,home,stroke,
      stop,secured,rescued,pipLine,shutter,beacon,pull,bell,callAt,welcomeAt,finish}
  })
  const format={name:id,width,height,scale,fps:60,skip,seconds:count/60}
  const {actions,marks,source,config}=report
  const trace=JSON.stringify({...format,frames:frames.slice(0,end)})
  await writeFile(path(id,'-ticks.json'),trace)
  const traceSha256=createHash('sha256').update(trace).digest('hex')
  const summary={...format,encoded:count,source,config,actions,marks,excerpt,result,traceSha256,rawSha256}
  if(report.roomAtlas)summary.roomAtlas=report.roomAtlas
  await writeFile(path(id,'.json'),JSON.stringify(summary,null,2))
  console.log(id+' · '+count+' frames, '+count/60+' s')
}
await logs(name,0,encoded,raw.digest('hex'))
if(excerpt){
  // Copy an uninterrupted run of access units beginning with its own IDR.
  const {from,to}=excerpt
  assert.ok(keys.includes(from),'Excerpt lacks an independent first frame')
  const rescue=createHash('sha256')
  await pipeline(createReadStream(path(name),{start:offsets[from],end:offsets[to]-1}),
    async function* (packets){
      for await(const packet of packets){
        rescue.update(packet)
        yield packet
      }
    },
    createWriteStream(path('rescue')))
  assert.equal((await stat(path('rescue'))).size,offsets[to]-offsets[from],'Partial rescue excerpt')
  await logs('rescue',from,to,rescue.digest('hex'))
}
