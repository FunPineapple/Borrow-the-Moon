import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, FrontSide, Group, Mesh, PlaneGeometry, Points, Scene, Vector4 } from 'three'
import { STEP, type Context } from '../../api'
import { hullFrames } from '../../boats/footprint'
import { COURT } from '../../layout'
import { createSim } from '../../sim'
import { makeJet } from '../jet'
import { makeGravity } from '../gravity'

test('the outfall shares sea motion without moving a parcel or advancing the splash clock',()=>{
  const scene=new Scene(), sim=createSim(), frames=hullFrames(scene), tide=makeGravity(sim,frames)
  const ctx:Partial<Context>={scene,sim,quality:'high',canvas:{height:720} as HTMLCanvasElement}
  const cells=new DataTexture(), chart=new DataTexture(), group=new Group()
  const coupling={
    surgeUp:{value:tide.rise}, surgeDown:{value:tide.fall},
    surgeLead:{value:tide.lead}, surgeTail:{value:tide.tail}, surgeCross:{value:tide.cross},
    uRide:{value:tide.rides},uHullFrame:{value:frames},floorMap:{value:chart},
    bounds:{value:new Vector4(COURT.left,COURT.right,COURT.far,COURT.near)},
  }
  const jet=makeJet(ctx as Context,group,cells,coupling)
  const control=makeJet(ctx as Context,new Group(),cells)
  try{
    for(const name of ['Outfall','Free jet','Sluice spray']){
      const part=group.getObjectByName(name)
      assert.ok(part instanceof Mesh || part instanceof Points)
      for(const [key,uniform] of Object.entries(coupling)){
        assert.ok(part.material.uniforms[key]===uniform,name+' shares '+key)
      }
    }
    sim.moon=1
    let swell=0,reverse=false
    for(let t=0;t<880;t++){
      if(t===478)sim.moon=0
      if(t===533)sim.gateTarget=1
      sim.step(STEP)
      tide.update(STEP)
      jet.update!(STEP)
      control.update!(STEP)
      for(const alpha of [.5,1]){
        tide.render(alpha)
        jet.render!(0,alpha)
        control.render!(0,alpha)
        assert.ok(jet.plunge.equals(control.plunge),'landing changed at tick '+t)
        const {x,y,z}=jet.plunge
        if(y>.2&&z>0)swell=Math.max(swell,Math.abs(tide.wave(5.45,COURT.near+x+.64)))
        if(y>.1&&z<0)reverse=true
      }
    }
    assert.ok(swell>.08 && reverse,'exercise both a passing crest and the return to the court')
  }finally{
    jet.dispose!();control.dispose!();cells.dispose();chart.dispose()
  }
})

test('the jet closes under the sill, keeps outward winding and uses one packed grid per surface',()=>{
  for(const quality of ['low','high'] as const) {
    const group=new Group(), cells=new DataTexture()
    const ctx:Partial<Context>={quality,scene:new Scene(),sim:createSim()}
    const jet=makeJet(ctx as Context,group,cells)
    try{
      for(const name of ['Free jet','Outfall']){
        const mesh=group.getObjectByName(name)
        assert.ok(mesh instanceof Mesh && mesh.geometry instanceof PlaneGeometry)
        const geo=mesh.geometry, p=geo.attributes.position
        const {widthSegments:w,heightSegments:h}=geo.parameters
        assert.deepEqual(Object.keys(geo.attributes),['position'])
        assert.ok(mesh.material.forceSinglePass)
        assert.equal(mesh.material.depthWrite,name==='Free jet')
        for(let row=0;row<=h;row++){
          const start=row*(w+1)
          for(let i=start;i<=start+w;i++){
            assert.equal(p.getY(i),Math.fround(1-row/h))
          }
        }
        if(name==='Outfall')continue
        assert.equal(mesh.material.side,FrontSide)
        assert.equal(p.getZ(w/2),0)
        assert.ok(p.getX(0)===0 && p.getX(w)===0 && p.getZ(0)===1 && p.getZ(w)===1)
        // Signed area in the width/depth plane. A flat sheet or a
        // reversed profile would vanish at a grazing angle.
        let area=0
        for(let i=1;i<=w;i++){
          area+=.5*(p.getX(i-1)*p.getZ(i)-p.getX(i)*p.getZ(i-1))
        }
        assert.ok(area>1.8 && area<=2)
      }
    }finally{
      jet.dispose!()
      cells.dispose()
    }
  }
})
