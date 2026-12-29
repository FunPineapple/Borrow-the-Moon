import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { bed, REFUGES, roadX, roadY, seabed } from '../layout'
import { coastWidth, elevations } from './fields'

test('water passes below timber runs and meets the posts under each landing', () => {
  const data=elevations()
  const reading=(x:number,z:number)=>{
    const i=Math.floor((x+14)/.075), j=Math.floor((z+74)/.075)
    return {x:-14+(i+.5)*.075,z:-74+(j+.5)*.075,y:data[2*(i+coastWidth*j)]/51-2.8}
  }
  for(const z of REFUGES){
    const x=roadX(z)
    for(const off of [.7,1.75]){
      const p=reading(x+off,z)
      const ground=off<1 ? roadY(p.z) : seabed(p.x,p.z)
      const level=z>=-16 || z===-46 ? bed(p.x,p.z) : ground
      assert.ok(Math.abs(p.y-level)<=.01,'grade at '+z+' and offset '+off)
    }
    const pair=z===-21 || z===-26 || z===-41 || z===-56
    for(const side of pair ? [-.17,.17] : [0]){
      assert.ok(reading(x+2.23,z+side).y>1.46,'unsupported landing '+z)
    }
  }
})
