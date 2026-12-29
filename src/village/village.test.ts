import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, MeshLambertMaterial, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { Batch } from './batch'
import { LEFT_SASH_DELAY } from './kitchen'
import { answer, answeringWindow } from './answer'
import { opening } from '../story/state'
import { callPip, friendAt } from '../interaction/whistle'
import village from './index'

test('Both landings share their mineral tile until the last batch is disposed', () => {
  const landing = () => {
    const b = new Batch()
    b.box(0,0,0,1,1,1,0x888888)
    const model = b.finish()
    const wall = model.group.getObjectByName('Headland · stone') as Mesh
    assert.ok(wall.material instanceof MeshLambertMaterial && wall.material.map)
    return {tile:wall.material.map,dispose:model.dispose}
  }
  const near = landing(), far = landing()
  assert.equal(near.tile,far.tile)
  let disposals = 0
  near.tile.addEventListener('dispose',()=>disposals++)
  near.dispose()
  assert.equal(disposals,0)
  far.dispose()
  assert.equal(disposals,1)
})

for (const quality of ['low', 'high'] as const) {
  test('Tern Head / ' + quality + ' / geometry budget, sweep and answering window', () => {
    const scene = new Scene()
    const ctx = { scene, controls:{reduced:false}, sim:{time:0,sea:1.46}, keeper:{home:false}, quality } as Context
    const system = village(ctx)
    const glass = scene.getObjectByName('Headland · home') as Mesh
    const optic = scene.getObjectByName('Headland • revolving optic') as Mesh
    const granite = scene.getObjectByName('Tern Head · granite and gorse') as Mesh
    assert.ok(granite?.geometry.getAttribute('weather'))
    // The rock shelf must physically meet the circular lighthouse plinth,
    // including on the coarser grid. A missing island used to pass unnoticed.
    scene.updateMatrixWorld(true)
    const down = new Raycaster(optic.position, new Vector3(0,-1,0))
    const ground = down.intersectObject(granite,false)[0]
    assert.ok(ground && ground.point.y>13.1 && ground.point.y<14.3)
    for (const surface of ['stone','lime','joinery','roof','schist']) {
      const layer = scene.getObjectByName('Headland · '+surface) as Mesh
      const lamps = layer?.geometry.getAttribute('harborLamps')
      assert.ok(lamps && lamps.itemSize===3 && lamps.normalized)
      if (surface==='stone') {
        // A lit window can look correct while its light on the wall has
        // disappeared. Require both lamp groups and the runoff channel.
        const peak = [0,0,0]
        for(let i=0;i<lamps.count;i++){
          peak[0]=Math.max(peak[0],lamps.getX(i))
          peak[1]=Math.max(peak[1],lamps.getY(i))
          peak[2]=Math.max(peak[2],lamps.getZ(i))
        }
        assert.ok(peak.every(p=>p>.1 && p<=1), 'Missing headland lamp or runoff data')
      }
      assert.ok(!Array.isArray(layer.material) && layer.material.vertexColors)
    }
    assert.ok(glass.material instanceof MeshBasicMaterial)
    // Behind the pane and outside are mutually exclusive draws. Include
    // both sets of vertices and bytes in the resident geometry budget.
    const clothing=scene.getObjectByName('At the kitchen door')
    assert.ok(clothing instanceof Mesh && clothing.parent?.name==='Someone at the window')
    assert.ok(!clothing.visible)
    const halo=scene.getObjectByName('Headland · halo') as Mesh
    const sweep=halo.geometry.boundingSphere?.clone()
    assert.ok(halo.frustumCulled && sweep)
    let calls = 0, triangles = 0, bufferBytes = 0
    scene.traverse(o=>{
      if(!(o instanceof Mesh)) return
      if(o!==clothing)calls++
      const g = o.geometry
      g.computeBoundingSphere()
      assert.ok(g.boundingSphere.radius>0 && Number.isFinite(g.boundingSphere.radius))
      triangles+=g.index.count/3
      bufferBytes+=g.index.array.byteLength
      for(const key of Object.keys(g.attributes)) bufferBytes+=g.attributes[key].array.byteLength
    })
    assert.ok(calls<=15, `${calls} mesh draws`)
    // The viewing rail passes within metres of the tackle, stonework, stalls,
    // lamps and domestic fronts. Both tiers retain silhouettes in 15 batches.
    assert.ok(triangles<=(quality==='low'?200000:490000), `${triangles} triangles`)
    assert.ok(bufferBytes<=(quality==='low'?9_800_000:24_500_000), `${bufferBytes} bytes`)
    const haze=halo.geometry.getAttribute('burner')
    const rest=halo.geometry.boundingSphere!
    assert.ok(sweep.center.equals(rest.center),'keep the transparent sort centre')
    const {position,uv}=halo.geometry.attributes
    const bulb=new Vector3(),corner=new Vector3()
    let radius=rest.radius
    for(let i=0;i<haze.count;i++){
      const lens=haze.getW(i)
      if(lens<=0)continue
      bulb.fromBufferAttribute(haze,i)
      corner.fromBufferAttribute(position,i).sub(bulb)
      const size=Math.sqrt(Math.max(.001,2*(corner.lengthSq()-lens*lens)))
      const offset=size*Math.hypot(uv.getX(i)-.5,uv.getY(i)-.5)
      radius=Math.max(radius,bulb.distanceTo(rest.center)+offset+lens+.062)
    }
    assert.ok(sweep.radius>=radius && sweep.radius<=radius+.002,'bound every rotated glow')
    halo.geometry.boundingSphere=sweep
    const needed=[[11.63,4.303,-68.426],[19.27,4.303,-68.426],[11.715,3.238,-66.98]]
    for(const [x,y,z] of needed) {
      let matches=0
      for(let i=0;i<haze.count;i+=4) {
        if(Math.hypot(haze.getX(i)-x,haze.getY(i)-y,haze.getZ(i)-z)>.009)continue
        assert(haze.getW(i)>.1&&haze.getW(i)<.23)
        matches++
      }
      assert.equal(matches,x===11.715?1:2, 'missing lamp haze at '+x)
    }
    const timber=scene.getObjectByName('Headland · joinery') as Mesh
    const mask=timber.geometry.getAttribute('harborLamps')
    let iron=0
    for(let i=0;i<mask.count;i++) if(mask.getZ(i)>.5)iron++
    assert(iron>1500&&iron<mask.count,'ironwork must be separated from turned wood')
    system.render?.(0,0)
    const dark = glass.material.color.r
    const bearing = optic.rotation.y
    assert.ok(dark<.01)
    ctx.sim.time=2
    system.render?.(0,0)
    assert.notEqual(bearing,optic.rotation.y)
    ctx.controls.reduced=true
    ctx.keeper.home=true
    for(let i=0;i<44;i++) system.update?.(1/60)
    system.render?.(0,0)
    assert.equal(bearing,optic.rotation.y)
    assert.ok(glass.material.color.r>2)
    const silhouette=scene.getObjectByName('Someone at the window')
    assert.ok(silhouette?.visible)
    const halos=(scene.getObjectByName('Headland · reply') as Mesh).geometry
    const original=halos.drawRange.count
    assert.ok(original>0 && original<halos.index!.count)
    ctx.story=opening()
    assert.ok(callPip(ctx))
    system.render?.(0,0)
    assert.ok(halos.drawRange.count>=halos.index!.count)
    system.reset?.()
    assert.equal(halos.drawRange.count,original)
    assert.equal(silhouette.visible,false)
    assert.equal(glass.material.color.r,dark)
    system.dispose?.()
    assert.equal(scene.children.length,0)
  })
}

function windowFixture() {
  const camera=new PerspectiveCamera(48,1,.05,300)
  camera.updateMatrixWorld()
  const ctx={
    camera, scene:new Scene(), controls:{reduced:false}, keeper:{home:false},
    canvas:{getBoundingClientRect:()=>({top:0,left:0,width:500,height:500})},
    sim:{time:0}, quality:'high',
  } as unknown as Context
  const window=answer(ctx,new Matrix4().makeTranslation(0,0,-10))
  const figure=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  const show=(time:number)=>{
    ctx.sim.time=time
    return window.render(ctx.keeper.home ? Math.max(0,time-10) : 0)
  }
  return {ctx,figure,show,window}
}

test('dark halos wait for a real index upload and warm again after GPU disposal',()=>{
  const b=new Batch()
  b.glow(0,1,0,1,0xffb663,true)
  b.markSash()
  const model=b.finish()
  try{
    const reply=model.group.getObjectByName('Headland · reply') as Mesh
    const {geometry,material}=reply
    assert.ok(material instanceof MeshBasicMaterial)
    const index=geometry.index!
    const frame=(visible:boolean,amount=0,arrival=-1)=>{
      model.setReply(amount,0,0,arrival)
      assert.equal(material.visible,visible)
      assert.equal(material.opacity,amount*.91)
    }
    frame(true)
    frame(true) // A culled view cannot consume the warm-up.
    index.onUploadCallback()
    frame(false)
    frame(true,.04)
    frame(true,0,4)
    assert.ok(geometry.drawRange.count>=index.count)
    frame(false)
    geometry.dispose()
    frame(true)
    index.onUploadCallback()
    frame(false)
  }finally{model.dispose()}
})

test('the later kitchen clock follows only the western lamp and excludes the latch and bottle shelf',()=>{
  const b=new Batch()
  b.markSash()
  const model=b.finish()
  try{
    const glass=(model.group.getObjectByName('Headland · reply') as Mesh).geometry
    const p=glass.getAttribute('position'),uv=glass.getAttribute('uv')
    let left=0
    for(let i=0;i<p.count;i++){
      const lit=uv.getX(i)<-LEFT_SASH_DELAY
      assert.equal(lit,Math.abs(p.getX(i)-.2892)<.286 && p.getZ(i)<-.174)
      if(lit)left++
    }
    assert.ok(left>0 && left<p.count)
  }finally{model.dispose()}
})

test('the downstairs watcher answers another whistle with two short turns and a long one',()=>{
  const {ctx,window,figure,show}=windowFixture()
  ctx.story=opening()
  ctx.keeper.home=true
  show(12)
  assert.ok(callPip(ctx))
  show(19)
  assert.equal(window.warmth,0)
  assert.ok(callPip(ctx))
  const pulse:number[]=[]
  const glass=new Matrix4(),fist=new Matrix4(),base=new Matrix4()
  let last=0
  for(let tick=0;tick<=216;tick++){
    show(19+tick/60)
    const light=window.warmth
    assert.ok(Math.abs(light-last)<.13,'abrupt change in kitchen light')
    if(light>.66){
      if(last<=.66)pulse.push(0)
      pulse[pulse.length-1]++
      assert.equal(figure.count,24)
      figure.getMatrixAt(19,fist)
      figure.getMatrixAt(22,glass)
      figure.getMatrixAt(23,base)
      const p=glass.elements
      assert.ok(p[12]>.07 && p[12]<.27 && p[13]-.107>-.46 && p[13]+.067<-.22)
      assert.ok(Math.abs(fist.elements[13]-p[13]-.203)<1e-5)
      assert.ok(Math.abs(p[13]-base.elements[13]-.092)<1e-5)
      assert.ok(p[0]>.029,'the hood should expose the flame')
    }
    last=light
  }
  assert.equal(pulse.length,3)
  assert.ok(Math.abs(pulse[0]-pulse[1])<=1 && pulse[0]>=14 && pulse[0]<=17)
  assert.ok(pulse[2]>=43 && pulse[2]<=48)
  assert.equal(figure.count,18)
  assert.ok(last>.15 && last<.3)
  // Another call at the first legal tick keeps the warmth of the sill.
  assert.ok(callPip(ctx))
  show(22.6)
  assert.equal(window.warmth,last)
  show(23.75)
  assert.ok(window.warmth>1)
  Object.assign(ctx.story,opening(ctx.story))
  show(0)
  assert.equal(window.warmth,0)
  assert.equal(answeringWindow(ctx),undefined)
  window.dispose()
})

for(const toggle of [4,8])
test('a call on the stairs stays quiet when reduced motion takes over at '+toggle+' s',()=>{
  const {ctx,window,figure,show}=windowFixture()
  ctx.story=opening()
  ctx.keeper.home=true
  show(12)
  assert.ok(callPip(ctx))
  show(15.6)
  assert.ok(callPip(ctx))
  show(12+toggle)
  assert.equal(window.warmth,0)
  ctx.controls.reduced=true
  show(12+toggle)
  assert.equal(window.warmth,0)
  assert.equal(figure.count,18)
  show(20)
  assert.equal(window.warmth,0)
  assert.ok(callPip(ctx))
  show(21.15)
  const steady=window.warmth
  assert.ok(steady>.15 && steady<.3)
  assert.equal(figure.count,18)
  ctx.controls.reduced=false
  show(21.8)
  assert.equal(window.warmth,steady)
  assert.equal(figure.count,18)
  show(24)
  assert.ok(callPip(ctx))
  show(25.15)
  assert.ok(window.warmth>1)
  ctx.controls.reduced=true
  show(25.2)
  assert.equal(window.warmth,steady)
  assert.equal(figure.count,18)
  window.dispose()
})

test('the classic crossing keeps the upstairs wave without a whistle or new light',()=>{
  const {ctx,window,show}=windowFixture()
  ctx.keeper.home=true
  assert.equal(callPip(ctx),false)
  assert.equal(show(14),-1)
  assert.equal(show(35),-1)
  assert.equal(answeringWindow(ctx)?.elements[13],0)
  assert.equal(friendAt(ctx,250,250,true),null)
  window.dispose()
  assert.equal(answeringWindow(ctx),undefined)
  assert.equal(ctx.scene.children.length,0)
})

test('a home whistle brings the watcher down once, and later whistles get a fresh wave',()=>{
  const {ctx,figure,window,show}=windowFixture()
  ctx.story=opening()
  show(8)
  assert.ok(callPip(ctx))
  ctx.keeper.home=true
  assert.equal(show(12),-1)
  assert.equal(answeringWindow(ctx)?.elements[13],0)
  for(const touch of [true,false])assert.equal(friendAt(ctx,250,250,touch),'watcher')
  assert.ok(callPip(ctx))
  assert.equal(show(12),0)
  assert.equal(show(15),3)
  assert.equal(answeringWindow(ctx),undefined)
  assert.equal(show(22),10)
  const downstairs=answeringWindow(ctx)!.elements[13]
  assert.equal(downstairs,-1.99)
  const resting=new Matrix4(),raised=new Matrix4()
  figure.getMatrixAt(12,resting)
  assert.ok(callPip(ctx))
  assert.equal(show(23),11)
  figure.getMatrixAt(12,raised)
  assert.ok(raised.elements[13]>resting.elements[13]+.22)
  assert.equal(answeringWindow(ctx)?.elements[13],downstairs)
  assert.equal(friendAt(ctx,250,363,true),'watcher')
  // A fresh chapter gets its own response, including a direct arrival
  // under reduced motion. Restoring movement must keep the light on.
  ctx.story=opening(ctx.story)
  assert.equal(show(0),-1)
  assert.equal(answeringWindow(ctx),undefined)
  assert.equal(show(12),-1)
  assert.equal(answeringWindow(ctx)?.elements[13],0)
  ctx.controls.reduced=true
  assert.ok(callPip(ctx))
  assert.ok(show(12)>6)
  assert.equal(answeringWindow(ctx)?.elements[13],downstairs)
  ctx.controls.reduced=false
  assert.ok(show(12.2)>6)
  assert.equal(answeringWindow(ctx)?.elements[13],downstairs)
  window.dispose()
  assert.equal(answeringWindow(ctx),undefined)
})
