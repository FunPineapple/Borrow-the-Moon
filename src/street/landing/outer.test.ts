import assert from 'node:assert/strict'
import test from 'node:test'
import type { Vector3 } from 'three'
import { roadX } from '../../layout'
import { tideStaff } from './gauge'
import { repairs } from './repairs'
import { salvage } from './salvage'

const close=(a:number,b:number)=>Math.abs(a-b)<1e-6
for(const low of [false,true]){
  const tier=low?'low':'high'
  test('staff repairs preserve the scale, depth order and pile contacts / '+tier,()=>{
    const finishes=new Set<number>()
    for(const z of [-26,-36,-51]){
      const x=roadX(z)+2.26,face=z+(z===-26?.454:.279)
      let bars=0,digits=0,panels=0,folds=0,seats=0,fasteners=0
      tideStaff(z,low,(a,b,w,h,paint,metal)=>{
        if(metal===.14){
          assert.ok(close(a.x,x)&&close(b.x,x)&&close(a.z+w/2,face)&&close(h,.232))
          if(a.y===.5)finishes.add(paint)
          panels++
        }else if(metal===.71){
          assert.ok(a.z+w/2>face&&a.z+w/2<face+.002,'fold clears paint')
          assert.ok(Math.abs(a.x-x)-h/2<.116&&Math.abs(a.x-x)+h/2<.132)
          folds++
        }else if(metal===.25&&a.y===b.y){
          const i=bars++-10
          assert.ok(close(a.y,i/10)&&close(a.z+w/2,face+.004),'tick '+i)
          if(i%5===0)assert.ok(close(a.x,x-.116)&&close(b.x,x+.116))
          else assert.ok((a.x+b.x-2*x)*(Math.floor(i/5)%2?1:-1)>0)
        }else if(metal===.19)digits++
        else if(metal===.36&&a.y>1&&a.x>x){
          assert.ok(Math.abs(a.y-1.25)>.03&&b.x>x+.1,'scar clear of the top washer')
        }else if(metal===.22&&a.y>1){
          assert.ok(h<.02&&b.y>1.2,'top stain stops above the one')
        }
        else if(metal===.68){
          assert.ok(close(a.z,face-.185)&&close(b.z,face-.059)&&close(a.x,x))
          seats++
        }else if(metal===.91){
          assert.ok(close(a.y,[-.95,-.05,.55,1.25][fasteners++])&&close(Math.abs(a.x-x),.069))
        }
      })
      assert.ok(bars===24&&digits===11&&panels===4&&folds===2&&seats===4&&fasteners===4)
    }
    assert.ok(finishes.size===3)
  })
  test('grips retain their mounting centres and the timber clasp straddles the turn / '+tier,()=>{
    let feet=0,wraps=0
    salvage(low,(a,b,w,h,_paint,metal,_sides,taper=1)=>{
      if(w===.112&&h===.112&&metal===.9){
        const z=Math.round(a.z)
        const dx=z===-16?[1.99,2.52]:[1.95,2.47]
        assert.ok(close(a.z,z-.282)&&dx.some(t=>close(a.x,roadX(a.z)+t)))
        assert.ok(a.y<1.69&&b.y>1.69)
        feet++
      }
      if(metal===.045){
        assert.ok(Math.min(w,h)*taper>.048&&close(a.y,b.y))
        wraps++
      }
    },{positions:[],indices:[],colors:[],uv:[],alloy:[]})
    assert.ok(feet===4&&wraps===2)
    let turn:Vector3|undefined,joined=false,pinned=false
    repairs(low,(a,b,w,h,_paint,metal)=>{
      if(w===.127&&a.y<b.y)turn=b
      if(!turn||Math.abs(a.x-turn.x)>.057)return
      if(metal===.81)joined=a.z<turn.z-.0635&&b.z>turn.z+.0635&&a.y+h/2>turn.y-.0595&&a.y<turn.y
      if(metal===.82)pinned=a.z<turn.z-.0675&&b.z>turn.z+.0675&&
        Math.abs(a.x-turn.x)+w/2<.057&&Math.abs(a.y-(turn.y-.058))+h/2<.0375
    })
    assert.ok(joined&&pinned)
  })
}
