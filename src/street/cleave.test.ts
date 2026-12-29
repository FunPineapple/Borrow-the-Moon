import assert from 'node:assert/strict'
import test from 'node:test'
import { roadX } from '../layout'
import { ashlar } from './ashlar'

for(const low of [false,true]){
  test('Directional cleaves taper across the front below the original chips on '+(low?'low':'high'),()=>{
    for(const z of [-7,-13]){
      const axis=roadX(z),out=z===-7?1:-1
      const make=(centre:number)=>{
        const work={positions:[] as number[],indices:[] as number[],colors:[] as number[],wear:[] as number[]}
        ashlar(work,low,axis+centre,1.4,z,.437,.296,.944,0x817972,1734590231,true,t=>roadX(t)-axis)
        return work
      }
      // Identical stock on two different courses. A different cut into
      // its vertical face must leave the bed and walking surface alone.
      const a=make(.325),b=make(1.225)
      const spacing=low?.10:.049
      const stations=2*(Math.round(.437/spacing)+Math.round(.944/spacing))+(low?5:8)
      const first=2+8*stations
      for(let i=0;i<stations;i++)for(const row of [0,4,5,6,7]){
        const v=3*(2+8*i+row)
        assert(Math.abs(b.positions[v]-a.positions[v]-.90)<1e-12)
        assert.equal(a.positions[v+1],b.positions[v+1])
        assert.equal(a.positions[v+2],b.positions[v+2])
        for(let j=v;j<v+3;j++)assert.equal(a.colors[j],b.colors[j])
      }
      // On the penultimate stone the cleavage reaches the upper lip.
      // Its bed, inner bearing and opposite cheek remain undisturbed.
      const blue=make(1.675)
      let broken=0
      for(let i=0;i<stations;i++)for(const row of [0,4,5,6,7]){
        const v=3*(2+8*i+row)
        if(row>0&&row<7&&z===-7&&a.positions[v+2]>z+.27){
          if(a.positions[v+1]-blue.positions[v+1]>.025)broken++
        }else{
          assert(Math.abs(blue.positions[v]-a.positions[v]-1.35)<1e-12)
          assert.equal(blue.positions[v+1],a.positions[v+1])
          assert.equal(blue.positions[v+2],a.positions[v+2])
        }
      }
      if(z===-7)assert(broken>0,'missing inclined corner')
      for(const work of [a,b]){
        const {positions:p,indices}=work
        const added=p.length/3-first
        assert(added>0&&added<=Math.round(.437/spacing)+1)
        assert.equal(indices.length/3,2*(first+added)-4)
        for(let i=first;i<p.length/3;i++){
          assert(out*(p[i*3+2]-z)>.42,'split reached the return or the back')
          assert(Math.abs(p[i*3+1]-1.4)<.137,'split reached the bed or the crown')
        }
      }
    }
  })
}
