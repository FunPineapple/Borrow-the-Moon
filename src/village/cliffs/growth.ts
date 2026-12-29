import { Color } from 'three'
import { copingJoints } from './flank'
import type { Batch, Point } from '../batch'

// A few tussocks in the broken joints of the coping. The mat of old
// leaves builds against the windward side. Green blades then arch clear
// of the edge, with longer dead stems trailing down the return.
export function wallflower(b:Batch,left:boolean) {
  const {cos,sin}=Math, low=b.low
  const sign=left?1:-1, x=left?11:19.9
  const cuts=copingJoints(left)
  const seams=(left?[1,2,3,5,7]:[1,2,4,5,7]).map(i=>-64-cuts[i])
  const colors=[0x778446,0x909245,0x7c9654,0x9a9853,0x927139,0xb99552,0x9e863c]
  for(let i=0;i<seams.length;i++){
    const z=seams[i]
    let seed=371+i*991+(left?0:433)
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
    const sway=(v:number)=>v*(rnd()*2-1)
    const scale=(left?[.87,.47,.71,1.07,.52]:[1.07,.56,.68,.92,.54])[i]
    const crown=.127+sway(.018)
    const stems=Math.round((low?12:20)*(.47+scale*.66))
    for(let j=0;j<stems;j++){
      const fall=scale>.63&&j%4===0
      const height=scale*(.068+.107*rnd())
      const angle=2.4*j+sway(.39)
      const size=(.0027+.0029*rnd())*Math.sqrt(scale)
      const f=crown+sway(.022)
      const reach=fall?.31+sway(.054)-f:.036+height*.87*cos(angle)
      const bend=(fall?.13:height)*sin(angle)
      const lean=sway(.017)
      const pigment=colors[Math.floor(rnd()*(fall?3:5))+(fall?4:0)]
      const color=new Color(pigment).multiplyScalar(.84+rnd()*.30)
      const width=.68*sway(1), length=.08+.14*rnd()
      const base=z+sway(.0052)
      const blade=(s:number,side:number):Point=>{
        const arc=s*(2-s),curl=s*(1-s)
        const w=size*(.87+.39*s-1.214*s*s)
        const y=fall?.44*curl-length*s**2.65:height*((2.61+width*.52)*s-1.88*s*s)
        const twist=width+1.07*s
        const leanOut=fall?reach*arc:reach*(.55*s+.45*s*s)
        // The hanging blades roll over a central rib. Keep a sliver of
        // the leaf visible when its edge points straight at the observer.
        const fold=side===0?.81:0
        const along=(sin(twist)*side+cos(twist)*fold)*w
        const cross=(cos(twist)*side-sin(twist)*fold)*w
        const turn=fall?1.74*s:.36*s
        return [x+sign*(f+leanOut+cross*sin(angle)+along*sin(turn)),
          4.031+y+along*cos(turn),base+bend*(.3*s+.7*arc)+lean*curl+cross*cos(angle)]
      }
      const strips=fall?(low?7:11):(low?4:7)
      for(let k=0;k<strips;k++) {
        const a=k/strips,c=(k+1)/strips
        const l=.48+1.29*Math.sqrt(a),r=.48+1.29*Math.sqrt(c)
        if(fall) {
          const p=blade(a,0),q=blade(c,0)
          b.panel(blade(a,-1),p,q,blade(c,-1),color,[l*.71,l,r,r*.65],'joinery')
          b.panel(p,blade(a,1),blade(c,1),q,color,[l*1.17,l*.92,r*.94,r*1.11],'joinery')
        } else {
          b.panel(blade(a,-1),blade(a,1),blade(c,1),blade(c,-1),color,[l*.77,l,r,r*.8],'joinery')
        }
      }
    }
  }
}
