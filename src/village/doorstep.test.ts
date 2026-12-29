import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, InstancedMesh, MathUtils, Matrix3, Matrix4, Mesh, MeshBasicMaterial, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { atDoor, homecoming } from './homecoming'
import { answer } from './answer'
import { crown, emptyDash, readDash } from './reunion'

test('the watcher braces at the sill, strokes Pip and lifts the lamp with the free hand',()=>{
  const ctx={keeper:{home:true},story:opening(),controls:{reduced:false},sim:{time:8,moon:0}} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
  const world=new Matrix3().setFromMatrix4(room)
  const rig=new InstancedMesh(new BufferGeometry(),new MeshBasicMaterial(),24)
  const pose=atDoor(rig,room),walk=homecoming(ctx),frame=emptyDash()
  const part=new Matrix4(),p=new Vector3(),brow=new Vector3(),origin=new Vector3(.088,1.30,.316)
  function point(i:number,x=0,y=0,z=0){
    rig.getMatrixAt(i,part)
    return p.set(x,y,z).applyMatrix4(part).add(origin)
  }
  function length(i:number,w:number){
    rig.getMatrixAt(i,part)
    p.setFromMatrixColumn(part,1)
    return p.setLength(2*(p.length()-.58*w)).applyMatrix3(world).length()
  }
  let called=false,lamp=false,returned=false,seen=false
  let front=Infinity,back=-Infinity
  try{
    for(let tick=0;tick<1500;tick++){
      ctx.sim.time+=STEP
      if(!called&&walk.dash.touch>2.6){
        called=true
        ctx.story!.callAt=ctx.sim.time
      }
      const call=ctx.sim.time-ctx.story!.callAt
      if(called&&call>1.6)ctx.sim.moon=1
      walk.update(STEP)
      if(walk.entry<=1.30){
        if(seen)break
        continue
      }
      const carry=MathUtils.smoothstep(call,.16,.98)*(1-MathUtils.smoothstep(call,3.09,3.59))
      pose(walk,ctx.sim.time,call,carry,carry,0,!seen,.5)
      seen=true
      readDash(walk,frame,.5)
      if(!frame.active||walk.entry<2.19)continue
      assert.ok(Math.abs(length(13,.062)-length(16,.059))<1e-6,'upper arms')
      assert.ok(Math.abs(length(14,.045)-length(17,.043))<1e-6,'forearms')
      if(walk.entry>=2.50){
        assert.ok(Math.abs(point(0,0,-1).y-.244)<1e-6 && Math.abs(point(2,0,-1).y-.244)<1e-6)
      }
      if(frame.pat===1){
        crown(frame,brow)
        // The pad is on the positive z face of the left palm.
        point(15,0,0,.76).sub(brow)
        assert.ok(Math.abs(p.y)<.006&&Math.abs(p.x)<.012&&Math.abs(p.z)<.024)
        front=Math.min(front,p.z)
        back=Math.max(back,p.z)
        assert.ok(point(9).y<1.1 && p.z>.80,'head inclines toward Pip')
        if(carry===1){
          lamp=true
          assert.ok(rig.count===24&&point(21).x>.4&&p.y>.52&&p.y<.73&&p.z>.62)
        }
      }
      if(called&&!frame.meet&&walk.open===1){
        returned=true
        assert.ok(point(9).y>1.57 && point(15).y>.96)
      }
    }
    assert.ok(back-front>.028 && lamp && returned)
  }finally{
    rig.geometry.dispose()
    rig.material.dispose()
    rig.dispose()
  }
})

test('the banked lantern stays in hand on entry, through three flashes and on return',t=>{
  const ctx={scene:new Scene(),quality:'high',keeper:{home:true},story:opening(),
    controls:{reduced:false},sim:{time:8,moon:0}} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
  const actor=answer(ctx,room),walk=homecoming(ctx)
  const rig=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  const mesh=ctx.scene.getObjectByName('At the kitchen door') as Mesh
  const p=mesh.geometry.getAttribute('position'),dye=mesh.geometry.getAttribute('dye')
  const hem:number[]=[]
  for(let i=0;i<p.count;i++)if(dye.getW(i)===4)hem.push(i)
  const base=new Vector3(.088,1.30,.316),part=new Matrix4(),pt=new Vector3()
  const lamp=new Vector3(),grip=new Vector3(),last=new Vector3()
  let called=false,seen=false,flashing=false,returned=false,samples=0
  let slip=0,travel=0,jamb=1,leaf=1,foot=1,cloth=1,dog=1,bank=1,hot=0,salute=0
  const flashes:number[]=[]
  try{
    for(let tick=0;tick<1500;tick++){
      ctx.sim.time+=STEP
      if(!called&&walk.dash.touch>1.6){
        called=true
        ctx.story!.callAt=ctx.sim.time
      }
      if(called&&ctx.sim.time-ctx.story!.callAt>3.9)ctx.sim.moon=1
      walk.update(STEP)
      actor.render(tick*STEP,walk,.5)
      if(walk.entry<=1.30){
        if(seen){returned=true;break}
        continue
      }
      assert.ok(mesh.visible && rig.count===24 && mesh.geometry.drawRange.count===mesh.geometry.index!.count)
      rig.getMatrixAt(18,part)
      grip.setFromMatrixPosition(part)
      assert.ok(Math.abs(pt.setFromMatrixColumn(part,1).length()-.053)<1e-6,'closed grip')
      rig.getMatrixAt(21,part)
      slip=Math.max(slip,pt.set(.115,1.91,0).applyMatrix4(part).distanceTo(grip))
      assert.ok(pt.setFromMatrixColumn(part,1).normalize().y>.97,'lamp hangs from wire')
      lamp.setFromMatrixPosition(part).add(base)
      if(seen)travel=Math.max(travel,last.distanceTo(lamp))
      last.copy(lamp)
      seen=true
      const angle=1.4*walk.open
      leaf=Math.min(leaf,(lamp.x+.387)*Math.sin(angle)-(lamp.z-.176)*Math.cos(angle))
      jamb=Math.min(jamb,Math.hypot(Math.max(0,.399-Math.abs(lamp.x)),Math.max(0,lamp.z-.21)))
      foot=Math.min(foot,lamp.y-.11-.241)
      if(walk.dash.meet>.7)dog=Math.min(dog,lamp.distanceTo(crown(walk.dash,pt)))
      if(walk.wave>.8)salute=Math.max(salute,lamp.y)
      // Include the knee loft in the skirt shader. Compare samples in
      // the height band occupied by the brass against the lantern axis.
      rig.getMatrixAt(4,part)
      const sit=1-MathUtils.smoothstep(part.elements[5],.27,.454)
      for(const i of hem){
        pt.fromBufferAttribute(p,i)
        const k=MathUtils.clamp((pt.y+.04)*1.78,-1,1)
        const h=MathUtils.clamp((pt.y-.4)*2.7,-1,1)
        pt.z+=sit*MathUtils.lerp(-.40*(1-h*h)**2,.45*(1-k*k)**2,MathUtils.smoothstep(pt.z,-.45,.55))
        pt.applyMatrix4(part).add(base)
        if(Math.abs(pt.y-lamp.y)<.105){
          cloth=Math.min(cloth,Math.hypot(pt.x-lamp.x,pt.z-lamp.z))
          samples++
        }
      }
      const light=rig.instanceColor!.getX(22)/6.1
      bank=Math.min(bank,light)
      hot=Math.max(hot,light)
      if(light>.97){
        if(!flashing)flashes.push(0)
        flashes[flashes.length-1]++
      }
      flashing=light>.97
    }
    t.diagnostic(JSON.stringify({slip,travel,jamb,leaf,foot,cloth,dog,bank,hot,salute,flashes}))
    assert.ok(returned&&slip<1e-6&&travel<.075)
    assert.ok(samples>0&&jamb>.08&&leaf>.12&&foot>.035&&cloth>.075&&dog>.25)
    assert.ok(bank/hot>.105&&bank/hot<.20&&salute>1.15)
    assert.ok(flashes.length===3&&Math.abs(flashes[0]-flashes[1])<=1&&flashes[2]>flashes[0]+20)
  }finally{actor.dispose()}
})
