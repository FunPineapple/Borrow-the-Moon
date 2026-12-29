import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { Batch, type Point } from './batch'
import { roof } from './domestic'
import { headland } from './headland'

// Exercise a pair, a single pitch, a gable towards the water, two
// chimneys, and the steeper and shallower exposed slate beds.
const plots=[
  [.23,5.16,3.71,7], [1.39,4.14,3.13,18], [-.64,4.53,3.12,3],
  [1.42,4.44,3.38,9], [-.04,4.58,3.73,4], [-.13,4.09,3.83,17],
  [.30,4.96,3.76,21], [1.27,4.27,4.21,12], [-.39,3.91,3.25,10],
]

for(const low of [false,true])test('Roof cuts preserve every exposed face and random draw / '+(low?'low':'high'),t=>{
  let hidden=0
  for(const [yaw,w,d,seed] of plots) {
    const stack=seed%2===0?-1:1
    const pair=(w>4.65 || seed===3) && yaw<1
    const a=pair?w*(seed===7?.194:.206):-stack*w*(.067+.024*(seed%4))
    const bays=seed===10?[]:pair?[a,-a+.043]:[a]
    const build=(trim:boolean)=>{
      const b=new Batch(low), faces:Point[][]=[]
      let state=Math.imul(seed+93,7919), draws=0
      const rand=()=>{
        draws++
        return ((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
      }
      const slope=Math.tan(.645+.059*(seed%4)+.03*(rand()-.5))
      b.course=(a,c,d,e)=>{faces.push([a,c,d,e])}
      b.quad=(a,c,d,e,_,mat)=>{if(mat==='roof')faces.push([a,c,d,e])}
      b.box=(...args)=>{assert.ok(!args[13],'keep the distant verge at grazing angles')}
      roof(b,w,d,4,slope*d/2,0x435367,yaw,rand,seed,undefined,trim?bays:undefined)
      return {faces,draws,slope}
    }
    const {faces,draws,slope}=build(false), after=build(true)
    assert.equal(after.draws,draws)
    const ridge=4+slope*d/2, edge=.81*d/2, sill=ridge-edge*slope+.145
    let j=0
    for(const face of faces){
      if(isDeepStrictEqual(face,after.faces[j])){j++;continue}
      // Every vertex must fit in the SAME convex volume. Use the actual
      // outer surfaces here, independent of the faster inset tests.
      const chimney=(centre:number,id:number)=>face.every(([x,y,z])=>
        Math.abs(x-centre)<.245 && y>ridge-.5 && y<ridge+.54 && Math.abs(z)<(id%3===1?.235:.34))
      const sealed=seed%3!==2 && bays.some(u=>face.every(([x,y,z])=>{
        const dx=Math.abs(x-u)
        const cap=sill+.902+(.266-dx)*Math.tan(.67)-.047/Math.cos(.67)
        return dx<.425 && z<edge && z>edge-1.04 && y<cap &&
          y>ridge-z*slope+.071*Math.hypot(1,slope)
      }))
      assert.ok(sealed || chimney(stack*(w/2-.36),seed) ||
        seed%3===0 && chimney(-stack*(w/2-.43),seed+1),'exposed slate on '+seed)
      hidden++
    }
    assert.equal(j,after.faces.length)
  }
  if(!low)assert.ok(hidden>80)
  t.diagnostic(hidden+' enclosed slate quads')
})

test('Every omitted stair and terrace top fits the actual turned cap',()=>{
  const b=new Batch(true)
  let core:Parameters<Batch['box']>|undefined, count=0
  b.box=(...args)=>{
    if(core){
      const [x,y,z,w,h,d]=core
      const angle=args[8]??0,c=Math.cos(angle),s=Math.sin(angle)
      assert.ok(y+h/2>2.2 && Math.abs(y+h/2-args[1])<args[4]/2)
      for(const side of [-1,1])for(const end of [-1,1]){
        const dx=x+side*w/2-args[0],dz=z+end*d/2-args[2]
        assert.ok(Math.abs(c*dx-s*dz)<args[3]/2 && Math.abs(c*dz+s*dx)<args[5]/2)
      }
      core=undefined
      count++
    }
    if(args[6]===0x686171 || args[6]===0x484048){
      assert.equal(args[13],1<<4)
      core=args
    }
  }
  headland(b)
  assert.equal(count,6+16+11)
})
