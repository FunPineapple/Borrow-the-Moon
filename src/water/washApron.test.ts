import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DataTexture, DataUtils, HalfFloatType, Mesh, RGBAFormat, Scene } from 'three'
import type { Context } from '../api'
import { roadWidth, roadX } from '../layout'
import { createSim } from '../sim'
import { apron } from './apron'
import { coastHeight, coastWidth } from './fields'
import { NX, NZ } from './runlet'
import { makeSurf } from './surf'

test('a dry centre receives no loose spray before the current runs in',()=>{
  const scene=new Scene(), sim=createSim()
  const ctx={scene,sim,quality:'high',canvas:{height:720},keeper:{stride:0,speed:0}} as unknown as Context
  const sheet=apron(scene), data=new Uint16Array(NX*NZ*4)
  const texture=new DataTexture(data,NX,NZ,RGBAFormat,HalfFloatType)
  sheet.uApron.value=texture
  const surf=makeSurf(ctx,new Uint8Array(2*coastWidth*coastHeight))
  try{
    const wash=surf.group.getObjectByName('Wash')
    assert.ok(wash instanceof Mesh)
    const {geometry}=wash
    const {origin,form}=geometry.attributes
    // Replay the same scatter for each height. Only the local front changes.
    function count(stage:number,weight:number){
      for(let i=0;i<data.length;i+=4)data[i]=DataUtils.toHalfFloat(stage-1)
      sheet.uApronWeight.value=weight
      surf.reset!()
      surf.render!(0,1)
      let interior=0, offshore=0
      for(let i=0;i<geometry.instanceCount;i++){
        if(form.getX(i)>1)continue
        const x=origin.getX(i), z=origin.getZ(i)
        if(z> -3.125 || z< -6.375)continue
        const inset=roadWidth(z)/2-Math.abs(x-roadX(z))
        if(inset<0)offshore++
        if(inset<.37)continue
        interior++
        if(weight)assert.ok(Math.abs(origin.getY(i)-stage)<1e-5,'match the local head')
      }
      return {interior,offshore}
    }
    const sea=count(.875,0), dry=count(.875,1), wet=count(1.125,1)
    assert.ok(sea.interior>0 && sea.offshore>0)
    assert.equal(dry.interior,0)
    assert.ok(wet.interior>0)
    assert.equal(dry.offshore,sea.offshore)
    assert.equal(wet.offshore,sea.offshore)
  }finally{
    texture.dispose()
    surf.dispose!()
  }
})
