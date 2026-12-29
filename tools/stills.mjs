/**
 * node tools/stills.mjs http://127.0.0.1:4180/ captures [1920] [--draft]
 *
 * Default output is 1920×1080 and 1080×1920 from double-resolution
 * drawing buffers. --draft uses 960×540 and 540×960 with no supersampling.
 * --native skips supersampling at the requested width. --pass=proof,
 * --pass=story, --pass=cover or --pass=portrait runs just that sequence.
 * --pass=reunion plays the crossing once and saves only the native reunion.
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {captureReady,installTakes} from './takes.mjs'

const [url='http://127.0.0.1:4180/',dir='captures',...args]=process.argv.slice(2)
const base=new URL(url)
for(const key of ['manual','mute','hidden'])base.searchParams.set(key,'')
const draft=args.includes('--draft')
base.searchParams.set('quality',draft?'high':'capture')
const width=Number(args.find(arg=>!arg.startsWith('--')) ?? (draft?960:1920))
const height=width*9/16
const sections=['cover','proof','story','portrait']
const only=args.find(arg=>arg.startsWith('--pass='))?.slice(7)
const scale=draft || args.includes('--native') || only==='reunion' || width>1920 ? 1 : 2
assert.ok(!only || sections.includes(only) || only==='reunion','Unknown pass')
assert.ok(width>=640 && width<=3840 && Number.isInteger(height),'Expected a 16:9 width from 640 to 3840')
assert.ok(args.every(arg=>/^\d+$/.test(arg) || ['--draft','--native','--supersample','--require-rooms','--pass='+only].includes(arg)), 'Unknown argument')
assert.ok(!args.includes('--supersample') || scale===2,'Cannot supersample this size or mode')
const evidence=[],errors=[]
await mkdir(dir,{recursive:true})

/** No scene, camera or simulation setters. Even the matched orbit is
 * reached through controls available to a player on a keyboard. */
function installStills(){
  window.stills=async pass=>{
    const g=window.__moon
    const {camera,canvas,sim,controls,keeper,story,scene}=g
    const width=canvas.clientWidth, height=canvas.clientHeight
    const scale=window.devicePixelRatio
    function check(ok,message){
      if(!ok)throw Error(pass+' at '+sim.tick+' — '+message)
    }
    check(canvas.width===width*scale && canvas.height===height*scale,'drawing buffer was clamped')
    const source=[...document.querySelectorAll('script[type=module][src]')].at(-1)?.getAttribute('src')
    const gl=g.renderer.getContext()
    const output=scale===1?canvas:document.createElement('canvas')
    let down
    if(scale!==1){
      output.width=width
      output.height=height
      down=output.getContext('2d',{alpha:false})
      check(down,'unable to create downsample canvas')
      down.imageSmoothingQuality='high'
    }
    const inputs=[]
    let player
    async function keys(...names){
      for(const key of names){
        await window.playInput('press',key)
        inputs.push({tick:sim.tick,key})
      }
    }
    // Read pixels in the same task as draw. The live game does not
    // preserve the previous drawing buffer across compositor frames.
    async function photo(name){
      const overlay=name==='inspection'
      check(controls.inspect===overlay && controls.hidden!==overlay,'unexpected overlay on '+name)
      if(overlay)check(document.querySelector('.guide-display')?.getClientRects().length,'gauge is missing')
      const {tick,time,moon,gateTarget,gate,gateByHand,gateVelocity,sea,court,flow}=sim
      const world=camera.matrixWorld.toArray(),projection=camera.projectionMatrix.toArray()
      const matrices={world,projection,view:camera.matrixWorldInverse.toArray(),inverseProjection:camera.projectionMatrixInverse.toArray()}
      check(Object.values(matrices).flat().every(Number.isFinite),'invalid camera matrix')
      const boats=scene.userData.boats.map(({position,rotation,tension,grounded,flotation})=>
        ({position:{...position},rotation:rotation.toArray(),tension,grounded,flotation}))
      const survey=[[5.35,-9.6],[5.45,-6],[8.85,-10.8],[2.55,-6.55],[-2.3,-2.7]]
        .map(([x,z])=>({x,z,...sim.sample(x,z)}))
      const entry={name,pass,source,width,height,renderWidth:canvas.width,renderHeight:canvas.height,
        quality:g.quality,overlay,tick,time,moon,sea,court,gate,gateTarget,gateByHand,gateVelocity,flow,
        keeper:{...keeper,lantern:{...keeper.lantern},stroke:scene.userData.keeperStroke},
        story:structuredClone(story),terrier:structuredClone(scene.userData.terrier.b),
        boats,survey,controls:{...controls,follow:canvas.dataset.follow},
        camera:[...world,...projection],matrices,moonPosition:g.moonPosition.toArray(),
        input:{keys:inputs,active:player?.active??null,actions:player?.actions??[],marks:player?.marks??{}}}
      if(window.captureRooms)entry.roomAtlas=window.captureRooms()
      if(name==='reunion'){
        const {entrance,houseClimb,pipHome,watcherHome,keeperHome}=scene.userData
        const {active,retreat,stride,sit,meet,touch,pat}=entrance.dash
        check(active && !retreat && houseClimb===4 && stride===16 && entrance.open>.95,
          'incomplete climb or run to the door')
        check(sit===1 && meet===1 && pat>.9 && touch>0,'missed the seated greeting')
        // The story pet stays on the quay. Project the rendered actor at the door.
        const feet=pipHome.clone().project(camera), head=pipHome.clone()
        head.y+=.55
        head.project(camera)
        const watcher=watcherHome.clone().project(camera)
        const inside=p=>Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<1
        const heightFraction=(head.y-feet.y)/2
        check(canvas.dataset.follow==='on' && !canvas.dataset.dragging && !controls.reduced &&
          inside(feet) && inside(head) && inside(watcher) && heightFraction>.05,
          'reunion outside the following camera')
        entry.reunion={steps:houseClimb,stride,active,retreat,sit,meet,touch,pat,open:entrance.open,
          heightFraction,pip:pipHome.toArray(),watcher:watcherHome.toArray()}
        if(entrance.follow){
          const {active,moving,pivot,stride}=entrance.follow
          check(active && !moving && !pivot && stride===16,'keeper still on the steps')
          // answer.ts draws the watcher's burner as instance 22. Use that
          // transformed centre and the carried lamp, not logical floor marks.
          const figure=scene.getObjectByName('Someone at the window')
          check(figure?.visible && figure.count>22 && keeperHome,'missing lantern bearer')
          const burner=watcherHome.clone().fromArray(figure.instanceMatrix.array,22*16+12)
            .applyMatrix4(figure.matrixWorld)
          const carried=keeperHome.clone().copy(keeper.lantern)
          const point=v=>{
            const view=v.clone().project(camera)
            check(inside(view),'keeper or lantern outside the frame')
            return {world:v.toArray(),ndc:view.toArray()}
          }
          entry.reunion.arrival={active,moving,pivot,stride,feet:point(keeperHome),
            carried:point(carried),burner:point(burner)}
        }
      }
      if(down&&!overlay)down.drawImage(canvas,0,0,width,height)
      const png=overlay?null:output.toDataURL('image/png').split(',')[1]
      check(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'WebGL failure')
      await window.saveStill(entry,png)
    }
    async function reset(){
      await keys('r')
      g.render()
      check(sim.tick===0 && sim.moon===0 && !keeper.home && !story.rescued,'incomplete restart')
      inputs.length=0
    }
    // Cover and survey views use a locked camera and no moving inputs.
    // Run every physical update and only draw selected instants.
    async function at(tick,name){
      check(tick>sim.tick,'attempt to rewind')
      g.step(tick-sim.tick)
      await photo(name)
    }
    await reset()
    if(pass==='cover'){
      await at(54,'harbor')
      await reset()
      await keys('c','End')
      await at(213,'first-steps')
      await at(341,'reveal')
      await reset()
      await keys('c','End',...Array(9).fill('a'))
      await at(440,'keel')
      return
    }
    if(pass==='proof'){
      await keys('c','End',...Array(9).fill('d'),'s','=','=')
      // Let the keeper reach the skiff before starting the comparison.
      // The extra tide holds both location and hour of dusk constant.
      await at(1100,'at-gate')
      await keys('g')
      g.step(1131)
      await keys('g')
      g.step(890)
      await keys('Home')
      g.step(1080)
      await keys('End')
      await at(5301,'retained')
      await keys('g')
      await at(5372,'current')
      g.step(1060)
      await keys('g')
      await at(7322,'drained')
      await keys('Home')
      await at(8402,'overtopping')
      await keys('End')
      await at(9502,'refilled')
      return
    }

    // The crossing and tall take match the video player one for one.
    // Every frame is drawn, including the leap, two greetings and retreat.
    const portrait=pass==='portrait'
    if(pass==='reunion')check(scene.userData.entrance?.dash,'this build has no reunion')
    player=window.makeTake(portrait?'portrait':'full')
    const marks=player.marks
    const age=key=>sim.tick-marks[key]
    let airborne=false
    while(!player.done){
      const previous=sim.tick
      await player.before()
      g.step(1)
      check(sim.tick===previous+1,'clock jumped')
      const frame=player.after()
      if(portrait){
        if(sim.tick===400)await photo('portrait')
        if(age('sluice')===81){
          check(sim.flow>.01 && sim.gate>.5,'portrait gate still closed')
          await photo('portrait-gate')
          break
        }
        continue
      }
      if(age('reunion')===(scene.userData.entrance?.follow?156:48))await photo('reunion')
      if(pass==='reunion')continue
      if(sim.tick===103)await photo('ebb')
      if(sim.tick===286)await photo('causeway')
      if(sim.tick===536)await photo('waiting')
      if(age('sluice')===81)await photo('sluice')
      if(age('sluice')===96){
        await keys('i')
        g.render()
        await photo('inspection')
        await keys('i','h')
      }
      if(age('skiff')===80)await photo('skiff')
      if(age('haul')===82)await photo('haul')
      if(age('tied')===75)await photo('tied')
      // Just past the apex Pip clears the red float on the quay.
      if(!airborne && frame.terrier.jump>=.62 && frame.terrier.jump<.75){
        airborne=true
        await photo('leap')
      }
      if(age('landed')===77)await photo('hello')
      if(age('first-light')===34)await photo('signal')
      if(age('tug')===61)await photo('tug')
      if(age('flash-2')===24)await photo('flash')
      if(age('second-light')===72)await photo('beacon')
      if(age('answered')===12)await photo('bell')
      if(age('home')===236)await photo('watcher')
      if(age('welcome')===115)await photo('welcome')
      if(age('welcome')===336)await photo('home')
      if(age('welcome')===360)await photo('kitchen')
      if(age('flood')===442)await photo('return')
      if(age('flood')===650)await photo('flood')
    }
    if(!portrait)player.finish()
    return !!scene.userData.entrance?.dash
  }
}

function verify(pass,hasReunion){
  const get=name=>{
    const entry=evidence.find(e=>e.name===name)
    assert.ok(entry,'Missing '+name)
    return entry
  }
  if(pass==='proof'){
    const a=get('retained'),jet=get('current'),b=get('drained'),high=get('overtopping'),c=get('refilled')
    const tolerances={cameraElement:1e-10,moonMeters:1e-9,keeperMeters:1e-6,
      seaMeters:1e-4,refillMeters:1e-3,minDrainMeters:1}
    const delta=(x,y)=>Math.max(...x.map((v,i)=>Math.abs(v-y[i])))
    assert.ok(get('at-gate').keeper.waiting && a.court>1 && a.sea<-.75)
    assert.equal(a.controls.follow,'off')
    assert.ok(jet.gate>.5 && jet.flow>.01 && jet.court<a.court)
    assert.ok(high.moon===0 && high.gate===0 && high.sea>1.32 && high.court>1)
    assert.ok(a.court-b.court>tolerances.minDrainMeters)
    assert.ok(Math.abs(c.court-a.court)<tolerances.refillMeters)
    for(const x of [a,jet,b,high,c]){
      const cameraError=Math.max(...Object.keys(a.matrices).map(k=>delta(a.matrices[k],x.matrices[k])))
      assert.ok(cameraError<=tolerances.cameraElement,'Camera drift in '+x.name)
      const matched=x===a || x===b || x===c
      const moonError=delta(a.moonPosition,x.moonPosition)
      const keeperError=Math.hypot(...['x','y','z'].map(k=>x.keeper[k]-a.keeper[k]))
      if(matched){
        assert.ok(x.moon===1 && x.gate===0 && x.gateTarget===0,'Controls do not match')
        assert.ok(Math.abs(x.sea-a.sea)<tolerances.seaMeters,'Sea drift')
        assert.ok(moonError<=tolerances.moonMeters,'Lunar position drift')
        assert.ok(keeperError<=tolerances.keeperMeters,'Keeper drift')
        assert.ok(x.story.dusk===a.story.dusk && x.story.stop==='skiff','Dusk drift')
      }
      x.proof={reference:'retained',matched,cameraError,moonError,keeperError,seaDifference:x.sea-a.sea,
        courtDifference:x.court-a.court,tolerances}
    }
  }
  if(pass==='reunion' || (pass==='story' && hasReunion)){
    const still=get('reunion'), {marks}=still.input
    const age=still.reunion.arrival?156:48
    assert.ok(marks.return<marks.sprint && marks.sprint<marks.reunion &&
      still.tick===marks.reunion+age && Math.abs(still.reunion.touch*60-age-1)<1e-6 &&
      still.story.rescued && still.keeper.home && still.moon===0 &&
      !still.overlay && still.controls.hidden && !still.input.active,'Wrong reunion beat')
    if(pass==='reunion')assert.ok(evidence.length===1 && still.width===still.renderWidth &&
      still.height===still.renderHeight,'Expected one native reunion')
  }
  if(pass==='story'){
    assert.ok(get('ebb').sea<get('ebb').court)
    assert.ok(get('causeway').boats.some(b=>b.grounded))
    assert.ok(get('waiting').keeper.waiting && get('waiting').gate===0)
    assert.ok(get('sluice').flow>.01 && get('sluice').gate===1 && get('inspection').overlay)
    assert.ok(get('skiff').story.stop==='skiff' && !get('skiff').story.afloat)
    const haul=get('haul')
    assert.ok(haul.input.active==='haul' && haul.story.afloat && !haul.story.secured &&
      haul.story.hauled>0 && haul.story.haul>haul.story.hauled && haul.boats[2].tension>.6,
      'Haul still lost its loaded line')
    assert.ok(get('tied').story.secured && !get('tied').story.rescued)
    assert.ok(!get('leap').story.rescued && get('leap').terrier.jump>.6)
    for(const id of ['hello','welcome']){
      const still=get(id)
      assert.ok(still.story.rescued && still.keeper.stroke>.9 && still.keeper.speed<.02,'Missed greeting '+id)
    }
    assert.deepEqual(get('signal').story.lit,[true,false])
    const tug=get('tug'), flash=get('flash')
    assert.ok(tug.story.pipLine>.52 && tug.story.pipLine<.72 && tug.keeper.z<=-45.965 &&
      tug.terrier.pull>0 && tug.story.shutter.ordered===0)
    assert.ok(flash.story.pipLine===1 && flash.story.shutter.sent===2 &&
      flash.story.shutter.age>.35 && flash.story.shutter.age<.75 && flash.story.beacon===0)
    assert.deepEqual(flash.story.lit,[true,false])
    assert.equal(get('beacon').story.shutter.sent,3)
    assert.deepEqual(get('beacon').story.lit,[true,true])
    assert.ok(get('watcher').keeper.home && get('watcher').story.welcomeAt<0)
    const {welcomeAt}=get('welcome').story
    assert.ok(welcomeAt>get('watcher').time && get('welcome').story.callAt===welcomeAt)
    for(const id of ['home','kitchen']){
      const still=get(id)
      assert.ok(still.keeper.home && still.moon===1 && still.story.welcomeAt===welcomeAt &&
        still.time-welcomeAt>5.07, 'Missed the kitchen entrance at '+id)
    }
    assert.ok(get('kitchen').time-welcomeAt>5.9)
    assert.ok(get('beacon').story.beacon>.8 && get('bell').story.bell===1)
    assert.ok(get('return').moon===0 && get('return').sea>get('home').sea)
    assert.ok(get('flood').story.finish>=4 && get('flood').sea>1.345)
  }
  if(pass==='portrait'){
    const gate=get('portrait-gate')
    assert.ok(get('portrait').height>get('portrait').width && gate.gate===1 &&
      gate.input.marks.rack<gate.input.marks.opened && gate.flow>.01)
  }
  if(pass==='cover')assert.ok(get('harbor').sea>1 && get('first-steps').moon===1 &&
    get('reveal').gate===0 && get('keel').boats.some(b=>b.grounded))
}

const browser=await chromium.launch(windowsChromeQA({channel:'chrome',headless:true}))
try{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,reducedMotion:'no-preference'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url())})
  await page.exposeFunction('playInput',async (kind,p)=>{
    const {mouse,keyboard}=page
    if(kind==='grab'){await mouse.move(...p);await mouse.down()}
    else if(kind==='move')await mouse.move(...p)
    else if(kind==='release')await mouse.up()
    else if(kind==='call')await keyboard.press('p')
    else if(kind==='down')await keyboard.down('Space')
    else if(kind==='up')await keyboard.up('Space')
    else if(kind==='press')await keyboard.press(p)
    else throw Error('Unknown input '+kind)
  })
  await page.exposeFunction('saveStill',async (entry,png)=>{
    if(errors.length)throw Error(errors.join('\n'))
    assert.ok(!evidence.some(e=>e.name===entry.name),'Duplicate still')
    assert.equal(entry.overlay,entry.name==='inspection')
    const image=entry.overlay ? await page.screenshot({type:'png',scale:'css',animations:'disabled'}) : Buffer.from(png,'base64')
    assert.equal(image.readUInt32BE(16),entry.width)
    assert.equal(image.readUInt32BE(20),entry.height)
    assert.ok(image.length>entry.width*entry.height/8,'Suspiciously blank canvas')
    await writeFile(join(dir,entry.name+'.png'),image)
    evidence.push({...entry,sha256:createHash('sha256').update(image).digest('hex')})
    console.log(entry.name,entry.tick,entry.court.toFixed(4),entry.flow.toFixed(4))
  })
  await page.goto(base.href)
  await page.waitForFunction(captureReady,args.includes('--require-rooms'),{timeout:30000})
  await page.evaluate(installTakes)
  await page.evaluate(installStills)
  for(const pass of only?[only]:sections){
    if(pass==='portrait'){
      await page.setViewportSize({width:height,height:width})
      await page.waitForFunction(()=>window.__moon.camera.aspect<1)
    }
    const hasReunion=await page.evaluate(id=>window.stills(id),pass)
    verify(pass,hasReunion)
  }
  if(errors.length)throw Error(errors.join('\n'))
  const filename=only?'evidence-'+only+'.json':'evidence.json'
  await writeFile(join(dir,filename),JSON.stringify(evidence,null,2)+'\n')
  console.log(evidence.length+' stills verified, '+filename)
}finally{await browser.close()}
