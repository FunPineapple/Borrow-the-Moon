import assert from 'node:assert/strict'
import test from 'node:test'
import { roadX, roadY } from '../layout'
import { ashlar } from './ashlar'
import { dressTread } from './treadBed'

for(const low of [false,true]){
  test('Dressing leaves the ashlar outline intact and each tread closed on '+(low?'low':'high'),()=>{
    for(const z of [-7,-13])for(let step=0;step<5;step++){
      const a=.1+.45*step,b=step===4?2.65:a+.45,centre=(a+b)*.5
      const y=roadY(z),top=step===4?1.69:y+(1.69-y)*(step+.5)/4
      const bottom=step<2?top-.296:1.307
      const positions:number[]=[],colors:number[]=[],indices:number[]=[],wear:number[]=[]
      const work={positions,colors,indices,wear}
      const axis=roadX(z)
      const seeds=[1625670357,852265668,1734590231,869650926,3209385417]
      ashlar(work,low,axis+centre,(top+bottom)*.5,z,b-a-.013,top-bottom,.944,
        0x817972,seeds[step],true,at=>roadX(at)-axis)
      const survey=positions.slice()
      dressTread(work,0,0,step,centre,z)
      const count=positions.length/3,original=survey.length/3
      const clean=z===-7?step===0||step===3:step===1
      if(clean)assert.equal(count,original)
      else assert(count>original+3&&count<original+44)
      assert.equal(colors.length,positions.length)
      assert.equal(wear.length,positions.length)
      for(let i=0;i<survey.length;i++)assert.equal(positions[i],survey[i])
      for(let i=original;i<count;i++){
        assert(Math.abs(positions[3*i+1]-top)<.014,'cut exceeds walking profile')
        assert.equal(wear[3*i],wear[0])
      }
      const edges=new Set<number>()
      for(let i=0;i<indices.length;i+=3){
        const u=indices[i],v=indices[i+1],w=indices[i+2]
        if(Math.max(u,v,w)>=original){
          const dx=(j:number)=>positions[3*j]-positions[3*u]
          const dz=(j:number)=>positions[3*j+2]-positions[3*u+2]
          assert(dz(v)*dx(w)-dx(v)*dz(w)>1e-8,'folded dressing')
        }
        for(let k=0;k<3;k++){
          const j=indices[i+k],m=indices[i+(k+1)%3],key=j*count+m
          assert(!edges.has(key),'repeated edge in dressed ashlar')
          if(!edges.delete(m*count+j))edges.add(key)
        }
      }
      assert.equal(edges.size,0,'crack through tread shell')
      assert.equal(indices.length/3,2*count-4)
    }
  })
}
