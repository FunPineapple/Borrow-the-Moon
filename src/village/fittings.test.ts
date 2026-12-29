import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Vector3 } from 'three'
import { Batch } from './batch'
import { chimney, entrance, rainshed } from './domestic'
import { shopFront } from './stall'

test('Fixed doors, grates and flashing lose only faces enclosed by one solid',()=>{
  let folds=0,bars=0,backs=0
  for(const seed of [3,4,13,17]){
    const b=new Batch(), w=seed===13?2.72:4.53, d=3.12
    const solids:{inverse:Matrix4,size:number[]}[]=[]
    b.box=(x,y,z,w,h,d,_,rx,ry,rz,mat,caps,front,omit)=>{
      if(rx || ry || rz)return
      const frame=b.localFrame().multiply(new Matrix4().makeTranslation(x,y,z))
      const size=[w,h,d]
      let axis=-1, sign=-1
      if(w===.044 && h===.174 && omit){
        axis=0
        sign=omit===4?1:-1
        folds++
      }else if(w===.21 && h===.02 && caps===1){
        axis=1
        bars++
      }else if(omit===2){
        axis=2
        backs++
      }
      if(axis>=0){
        const corners:Vector3[]=[]
        for(const a of [-1,1])for(const c of [-1,1]){
          const p=new Vector3()
          p.setComponent(axis,sign*size[axis]/2)
          p.setComponent((axis+1)%3,a*size[(axis+1)%3]/2)
          p.setComponent((axis+2)%3,c*size[(axis+2)%3]/2)
          corners.push(p.applyMatrix4(frame))
        }
        assert.ok(solids.some(s=>corners.every(q=>{
          const v=q.clone().applyMatrix4(s.inverse)
          return s.size.every((length,i)=>Math.abs(v.getComponent(i))<length/2-.005)
        })),'uncovered face '+[seed,x,y,z])
      }
      solids.push({inverse:frame.invert(),size})
    }
    b.push(15,4.05,-80,.24)
    b.scale(.9,.86,.88)
    shopFront(b,seed,w,d,3.58,0x998877,'stone')
    chimney(b,w/2-.36,5,.71,seed,0x998877)
    rainshed(b,w,d,3.58,1.42,seed)
    entrance(b,d,seed,0x776655,0x888888,false,seed!==17)
    b.pop()
  }
  assert.equal(folds,12)
  assert.equal(bars,10)
  assert.ok(backs>=20)
})
