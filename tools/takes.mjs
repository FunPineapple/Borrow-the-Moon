/** Wait on the game's existing startup clock. A mapped village must use
 * its decoded room texture even if the playable build accepted a fallback. */
export function captureReady(requireRooms=false) {
  const g=window.__moon
  if(!g?.ready)return false
  const mesh=g.scene.getObjectByName('Headland · lit')
  const tagged=mesh?.geometry.attributes.roomIndex
  const uniforms=mesh&&g.renderer.properties.get(mesh.material).uniforms
  const path='village/rooms/'+(g.quality==='low'?'low':'high')+'.webp'
  const url=new URL(path,document.baseURI).href
  if(!requireRooms&&!tagged&&!uniforms?.roomReady&&!performance.getEntriesByName(url).length)return true
  if(!tagged||!uniforms?.roomReady||!uniforms.roomMap)throw Error('Room shader unavailable')
  if(uniforms.roomReady.value!==1)return false
  const texture=uniforms.roomMap.value,image=texture?.image
  const width=image?.naturalWidth,height=image?.naturalHeight
  if(!image?.complete||!height||width!==height*2||width>2048||(image.currentSrc||image.src)!==url)
    throw Error('Invalid room atlas for '+g.quality)
  const proof={path,width,height}
  window.captureRooms=()=>{
    const u=g.renderer.properties.get(mesh.material).uniforms
    if(!mesh.parent||u?.roomReady?.value!==1||u.roomMap?.value!==texture||texture.image!==image)
      throw Error('Room atlas lost at tick '+g.sim.tick)
    return proof
  }
  return true
}

/**
 * Installs a player on the private capture page. The only write operations
 * on the game are the input events delivered by Playwright and step(1).
 * Physical consequences set the rhythm, including the boat, dog and bell.
 */
export function installTakes() {
  window.makeTake = name => {
    const g = window.__moon
    const {story:s, keeper:k, sim, camera, scene, canvas} = g
    const {clientWidth:width, clientHeight:height} = canvas
    const full = name === 'full'
    const probe = name === 'probe'
    const reunionHold = 11
    const marks = {}
    const actions = []
    let cursor, approach, grip, held, excerpt, done = false
    let lastLift = sim.gate, lastSpeed = sim.gateVelocity, rim
    const once = id => marks[id] === undefined
    const since = id => sim.tick - marks[id]
    const mark = id => { if (once(id)) marks[id] = sim.tick }
    function assert(ok, note) {
      if (!ok) throw Error('At tick ' + sim.tick + ' — ' + note)
    }
    function xy(v) {
      const p = v.clone().project(camera)
      return [(1+p.x)*width/2, (1-p.y)*height/2]
    }
    const v = g.moonPosition.clone()
    const project = (x,y,z) => xy(v.set(x,y,z))
    const ease = t => t*t*(3-2*t)
    const line = (p,q) => f => p.map((a,i) => a + f*(q[i]-a))
    const diagonal = Math.hypot(width,height)
    function input(kind, p) {
      if (p) {
        assert(p[0]>0 && p[1]>0 && p[0]<width && p[1]<height,
          kind+' outside canvas at '+p)
        // The opening frame starts with a hand already on the moon.
        if (cursor) {
          const distance = Math.hypot(p[0]-cursor[0],p[1]-cursor[1])
          assert(distance < diagonal*(kind==='grab' ? .004 : .035),
            'Pointer jumped '+distance+' pixels on '+kind)
        }
        cursor = p
      }
      return window.playInput(kind, p)
    }

    // Cross the canvas with the button up. Track the moving subject
    // each tick, especially while the camera is rounding the skiff.
    const reach = 36
    function arriving(remaining, target) {
      if (remaining === reach) {
        assert(cursor && !approach && !grip && !held, 'Overlapping reaches')
        approach = {from:cursor,target,start:sim.tick}
      }
      return remaining === 0
    }
    const disc = () => xy(g.moonPosition)
    const hull = () => xy(s.skiff)
    const rope = () => project(17.697,2.75,-60.55)
    function crank(f = 0) {
      // The handle stands 22.2 cm in front of the wheel's face.
      const a = Math.PI*2/3+.38 - Math.PI*.5*f
      return project(5.45+.499*Math.cos(a),1.92+.499*Math.sin(a),-6.54+.222)
    }

    async function drag(id, kind, duration, path) {
      assert(!approach && !grip && !held, 'Two inputs attempted at once')
      mark(id)
      const p = path(0)
      await input('grab', p)
      assert(canvas.dataset.dragging === kind, 'Cannot pick ' + id +
        ' at ' + p + ', got ' + canvas.dataset.dragging)
      grip = {id, kind, duration, path}
    }
    function moon(id, up, duration, amount = up ? 1-sim.moon : sim.moon) {
      const p = disc()
      const start = sim.moon
      const endStop = up ? start+amount>=1 : start-amount<=0
      let point = p
      return drag(id, 'moon', duration, f => {
        // Begin with a fraction of a pixel. Each subsequent step uses the
        // observed motion of the disc to follow its own projected bearing.
        // A tiny end-stop allowance absorbs browser subpixel rounding.
        const moved = Math.abs(sim.moon-start)
        const next = f*amount*(endStop ? 1.0001 : 1)
        if (moved === 0) {
          const d = next*(up ? 1 : -1)
          point = [p[0]+width*.1*d,p[1]-height*.06*d]
        } else {
          const factor = (next-moved)/moved
          const q = disc()
          point = [point[0]+(q[0]-p[0])*factor,point[1]+(q[1]-p[1])*factor]
        }
        return point
      })
    }
    function haul() {
      const p = hull(), q = project(7.445,.775,-27.1)
      const span = Math.hypot(q[0]-p[0],q[1]-p[1])
      // Match the reach of the capstan in CSS pixels. Keep tension on
      // the line as the hull gathers speed and brakes at the cleat.
      const travel = Math.max(57,Math.min(347,span*.72))
      const path = line(p,q)
      return drag('haul','story',138,f=>path(f*travel/span))
    }
    async function whistle(id) {
      mark(id)
      await input('call')
      assert(Math.abs(s.callAt-sim.time) < 1e-5, 'Whistle did not register')
      actions.push({action:id, start:sim.tick, end:sim.tick})
    }
    async function drive(id) {
      mark(id)
      held = id
      await input('down')
    }
    async function before() {
      const tick = sim.tick
      if (tick === 0) await moon('ebb', true, 80)
      if (!probe && arriving(9*60+24-tick,crank)) {
        assert(k.waiting && sim.sea < -.75 && sim.court > 1 &&
          sim.gate === 0 && sim.gateTarget === 0, 'Missed the perched court')
        await drag('sluice','gate',61,crank)
      }
      if (!full && !probe && arriving(16*60+45-tick,disc)) {
        await moon('flood',false,86)
      }
      if (full) {
        if (!excerpt && k.z < -19.5) excerpt = {from:tick}
        if (excerpt && tick === excerpt.from+21) await whistle('call')
        if (s.stop === 'skiff') {
          mark('skiff')
          // A half tide frees the keel but leaves the painter in view.
          if (arriving(100-since('skiff'),disc)) await moon('refloat',false,65,.57)
          if (arriving(207-since('afloat'),hull)) {
            assert(s.afloat && !s.secured && s.hauled===0, 'Skiff not ready for the line')
            await haul()
          }
          if (s.secured) {
            mark('tied')
            if (arriving(84-since('tied'),disc)) await moon('land',true,65)
          }
        }
        if (s.rescued) {
          mark('landed')
          if (!excerpt.to && since('landed') >= 184 &&
              (tick-excerpt.from)%60 === 0) excerpt.to = tick
        }
        if (s.lit[0] && !s.lit[1] && s.pipLine < 0 && k.z < -38.5 && once('send-pip')) {
          await whistle('send-pip')
          assert(s.pipLine === 0, 'Pip missed the call at the bend')
        }
        for (const stop of ['signal','beacon']) {
          if (s.stop !== stop) continue
          mark(stop)
          // The outer lens is fixed. Its cam sends two short flashes and a long one.
          if (since(stop) === 76) await drive(stop === 'signal' ? 'aim-signal' : 'flash-beacon')
        }
        if (held === 'aim-signal' && s.lit[0] || held === 'flash-beacon' && s.lit[1]) {
          await input('up')
          actions.push({action:held,start:marks[held],end:tick})
          held = undefined
        }
        if (s.stop === 'bell') {
          mark('bell')
          if (arriving(83-since('bell'),rope)) {
            const p = rope()
            const depth = -v.set(17.097,3.51,-61).applyMatrix4(camera.matrixWorldInverse).z
            const stroke = 1.16*height*.5*camera.projectionMatrix.elements[5]/depth
            const pull = Math.max(44, Math.min(119,stroke))
            await drag('ring','story',34,line(p,[p[0],Math.min(height-1,p[1]+pull)]))
          }
        }
        if (k.home) {
          mark('home')
          // Let the watcher raise the lamp before the keeper answers.
          if (since('home') === 239) {
            assert(s.welcomeAt < 0, 'Early home whistle')
            await whistle('welcome')
            assert(s.welcomeAt === s.callAt, 'The house missed the whistle')
          }
          // Entry into the kitchen ends at 4.25 + .82 seconds. Let the
          // wave read for another beat before starting the return.
          if (arriving(398-since('welcome'),disc)) {
            assert(sim.time-s.welcomeAt>5.07 && sim.moon===1, 'Cut off the kitchen entrance')
            await moon('flood',false,94)
          }
        }
      }
      if (approach) {
        assert(!canvas.dataset.dragging, 'Button still down between grabs')
        const age = tick-approach.start+1
        await input('move',line(approach.from,approach.target())(ease(age/reach)))
        if (age===reach) approach = undefined
      }
      if (grip) {
        // The bell can commit and retire its grab before the hand finishes
        // the pull. Still send every move and the real pointer release.
        const retired = grip.id === 'ring' && !once('bell-commit') &&
          s.bell > 0 && !s.stop && !canvas.dataset.dragging
        assert(canvas.dataset.dragging === grip.kind || retired, 'Lost capture during ' + grip.id)
        const age = since(grip.id)
        await input('move',grip.path(ease((age+1)/grip.duration)))
        if (age+1 === grip.duration) {
          await input('release')
          assert(!canvas.dataset.dragging, 'Missed release on '+grip.id)
          if (grip.kind === 'gate') assert(sim.gateTarget===1, 'Missed the crank stop')
          if (grip.id === 'haul') assert(s.haul===1, 'Line still slack')
          if (grip.kind === 'moon') {
            const goal = grip.id === 'flood' ? 0 : grip.id === 'refloat' ? .43 : 1
            assert(Math.abs(sim.moon-goal)<.001, 'Incomplete '+grip.id+' drag at '+sim.moon)
          }
          actions.push({action:grip.id,start:marks[grip.id],end:tick+1})
          grip = undefined
        }
      }
      // A grab arrests the rack at its displayed pose, even between
      // ticks. Replay the clutch, then let the same solver carry the load.
      rim = sim.gate === lastLift && sim.gateVelocity === lastSpeed ? undefined : sim.gate
    }
    function after() {
      const {tick,moon,gateTarget,gate,gateVelocity,gateByHand,sea,court,flow} = sim
      const {x,y,z,w} = camera.quaternion
      const {keeperStroke:stroke,terrier:{b:dog}} = scene.userData
      const boats = scene.userData.boats.map(({position,tension,grounded,flotation}) =>
        ({position:{...position},tension,grounded,flotation}))
      if (boats.every(b=>b.grounded)) mark('aground')
      if (k.waiting) mark('waiting')
      if (gateByHand && gateVelocity > 0 && gate < gateTarget) mark('rack')
      if (gate === 1 && gateVelocity === 0) mark('opened')
      if (flow > .01) mark('jet')
      if (court < .28) mark('drained')
      if (s.afloat && since('refloat')>0) mark('afloat')
      if (s.afloat && s.hauled>0 && !s.secured) mark('hauling')
      if (dog.jump > 0 && !s.rescued) mark('leap')
      if (s.rescued && stroke > .9 && k.speed < .02) {
        if (!s.lit[0]) mark('hello')
        if (k.home && s.welcomeAt >= 0) mark('home-greeting')
      }
      if (s.lit[0]) mark('first-light')
      if (s.pipLine > 0 && s.pipLine < 1 && dog.pull > 0 && k.z <= -45.965) mark('tug')
      if (s.pipLine === 1) mark('unlatched')
      const {sent,ordered,age} = s.shutter
      if (age > 0) {
        const pulse = 'pulse-'+(sent+1)
        mark(pulse)
        assert(s.pipLine === 1 && ordered === sent+1 && s.beacon === 0 &&
          Math.abs(age*60-since(pulse)-1) < 1e-6, 'Interrupted '+pulse)
      }
      if (sent) mark('flash-'+sent)
      if (s.lit[1]) mark('second-light')
      if (s.bell && once('bell-commit')) {
        assert(s.pull >= .78, 'Bell rang without a committed pull')
        mark('bell-commit')
      }
      if (s.bellStruck ?? (s.bell >= 1)) mark('answered')
      if (s.bell && s.pull === 0) mark('bell-release')
      if (s.finish > .88) mark('return')
      if (full) {
        const lamp = k.lantern
        // The crossing stops on the quay. The actor carrying the light
        // can then walk up the steps. Keep the same two-metre guard.
        const body = k.home ? scene.userData.keeperHome ?? k : k
        assert(lamp.y > body.y && Math.hypot(lamp.x-body.x,lamp.y-body.y,lamp.z-body.z) < 2,
          'Lantern separated from keeper')
        // Follow Pip across the market. The camera stays at the door
        // for the greeting, then draws back and settles over the water.
        const dash = scene.userData.entrance?.dash
        if (dash?.active && dash.stride > 0) mark('sprint')
        if (dash?.active && dash.touch > 0 && dash.pat > 0) mark('reunion')
        const settled = dash ? dash.active && dash.touch >= reunionHold && dash.pat > .9 : once('sprint')
        done = settled && s.finish >= 4 && since('flood')>=660 && tick%60===0
        assert(tick <= 60*130, 'The crossing stalled at ' + JSON.stringify(marks))
      } else done = tick === (probe ? 120 : 1440)
      // Freeze the same post-step poses seen by the renderer. Piggyback
      // on the encoder's batch drain to keep the browser heap bounded.
      lastLift = gate
      lastSpeed = sim.gateVelocity
      return {tick,moon,gateTarget,rim,gateByHand,gate,gateVelocity,sea,court,flow,
        keeper:{...k,stroke,lantern:{...k.lantern}},
        // The cam mutates between frames in the same encoder batch.
        story:{...s,shutter:{...s.shutter},skiff:{...s.skiff},pet:{...s.pet},
          aim:[...s.aim],tilt:[...s.tilt],lit:[...s.lit]},
        boats, terrier:structuredClone(dog),
        camera:{position:{...camera.position},quaternion:{x,y,z,w}}}
    }
    function finish() {
      assert(done && !approach && !grip && !held, 'Incomplete take')
      if (!probe) {
        for (const id of ['aground','waiting','rack','opened','jet','drained','flood']) assert(!once(id), 'Missed '+id)
        assert(marks.waiting < marks.sluice && marks.aground < marks.sluice, 'No still court')
        assert(marks.sluice < marks.rack && marks.rack < marks.opened &&
          marks.sluice < marks.jet && marks.jet < marks.drained &&
          marks.opened < marks.drained && marks.drained < marks.flood, 'Lost the hand-driven release')
        assert(sim.sea>1.32 && sim.moon===0, 'The water did not return')
      }
      if (full) {
        if (scene.userData.entrance?.dash)
          assert(marks.return < marks.sprint && marks.sprint < marks.reunion && since('reunion')+1 >= reunionHold*60,
            'Lost the run to the door or the final wide shot')
        for (const id of ['call','afloat','tied','leap','landed','hello','first-light','send-pip','tug',
              'unlatched','flash-beacon','flash-1','flash-2','flash-3','second-light',
              'bell-commit','answered','bell-release','home','welcome','home-greeting','return']) assert(!once(id), 'Missed '+id)
        assert(marks['first-light'] < marks['send-pip'] && marks['send-pip'] < marks.tug &&
          marks.tug < marks.unlatched && marks.unlatched < marks.beacon, 'Lost the line release')
        // A held drive gives 15, 15 and 45 ticks of light, each followed
        // by the same 39-tick answering interval on the headland.
        let start = marks['flash-beacon']
        for (const [i, ticks] of [15,15,45].entries()) {
          const reply = marks['flash-'+(i+1)]
          assert(marks['pulse-'+(i+1)] === start+1 && reply === start+ticks+39,
            'Shutter timing drift on flash '+(i+1))
          start = reply
        }
        assert(marks['flash-3'] === marks['second-light'], 'The tower answered out of time')
        assert(marks.ring < marks['bell-commit'] && marks['bell-commit'] <= marks.answered &&
          marks.answered < marks['bell-release'] &&
          marks['bell-release'] < marks.home && marks.home < marks.welcome &&
          marks.welcome < marks['home-greeting'] && marks['home-greeting'] < marks.flood,
          'Lost the bell release or home greeting')
        assert(excerpt && excerpt.from < marks.call && marks.call < marks.afloat &&
          marks.afloat < marks.haul && marks.haul < marks.hauling && marks.hauling < marks.tied &&
          marks.tied < marks.land && marks.land < marks.leap &&
          marks.leap < marks.landed && marks.landed < marks.hello &&
          marks.hello < excerpt.to && excerpt.to < marks.signal,
          'Lost the rescue excerpt')
      }
      return {marks,actions,excerpt}
    }
    return {before,after,finish,marks,actions,
      get active(){return held || grip?.id || null},
      get done(){return done},get cut(){return sim.tick===excerpt?.from}}
  }
}
