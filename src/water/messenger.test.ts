import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MeshStandardMaterial } from 'three'
import { messenger } from '../story/conduit'
import { pilotSites } from '../story/pilots'
import { fragment } from './glsl'

test('the transmitted colour filter follows both hanging spans on each tier', () => {
  const shader=fragment.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\s+/g,'')
  function read(pattern:RegExp){
    const match=pattern.exec(shader)
    assert.ok(match,'missing messenger parameter '+pattern)
    return match.slice(1).map(Number)
  }
  const [origin]=read(/along=cameraPosition\.z\+([\d.]+)\+/)
  const [slope,level,scale]=read(/gap=max\(abs\(h\+([\d.]+)\*along-([\d.]+)\),([\d.]+)\*abs\(along\)/)
  const [width]=read(/turn=step\(min\(gap\.xy,gap\.zz\),vec2\(([\d.]+)\)/)
  const [a,b,c]=pilotSites, run=a.z-c.z
  // The glands sit 270 mm below the bulbs. The middle of the filter
  // is halfway down the 72 mm sag, with room for the 9 mm cable radius.
  assert.ok(Math.abs(origin+(a.z+c.z)/2)<.001)
  assert.ok(Math.abs(slope-(c.y-a.y)/run)<.0005)
  assert.ok(Math.abs(level-((a.y+c.y)/2-.270-.036))<.001)
  assert.ok(Math.abs(width/scale-run/2)<.015 && width<=.055)
  for(const low of [false,true]){
    const metal=new MeshStandardMaterial()
    const {fixtures}=messenger(low,metal)
    try{
      const vertices=fixtures.geometry.getAttribute('position'), bowed=[false,false]
      for(let i=0;i<vertices.count;i++){
        const z=vertices.getZ(i)
        // Between the glands only the actual tube crosses these sections.
        if(z>a.z || z<c.z || pilotSites.some(p=>Math.abs(p.z-z)<.18))continue
        const dz=z+origin, residual=vertices.getY(i)+slope*dz-level
        assert.ok(Math.max(Math.abs(residual),scale*Math.abs(dz))<=width,'missed wire at '+z)
        if(residual<-.03)bowed[z>b.z?0:1]=true
      }
      assert.ok(bowed.every(Boolean),'both cable spans must enter the lower half of the filter')
    }finally{
      fixtures.geometry.dispose()
      metal.dispose()
    }
  }
})
