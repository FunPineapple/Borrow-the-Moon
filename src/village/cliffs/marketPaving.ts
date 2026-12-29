import type { Color } from 'three'
import type { Batch, Point } from '../batch'

/** Slate at the head of the steps. Faces break towards dark mortar with
 * different amounts of wear on each corner, never through the coping. */
export function marketFlag(b:Batch,l:number,r:number,z:number,d:number,y:number,
    color:Color,tint:number[],key:number) {
  const low=b.low
  const round=(i:number)=>.5+.5*Math.sin(key*8.242+i*73.22)
  const bottom:Point[]=[], top:Point[]=[], shade:number[]=[]
  for(let i=0;i<4;i++) {
    const sx=i===0||i===3?1:-1, sz=i<2?-1:1
    const x=(sx>0?l:r)+sx*(.002+.004*round(i))
    const w=(sz<0?z:z-d)+sz*(.002+.003*round(i+7))
    const bevel=.009+.018*round(i+10)
    const breakage=(along:number,inward:number)=>{
      bottom.push([x+along*sx,4.039,w+inward*sz])
      top.push([x+sx*(along+bevel),y+(round(i+5)-.5)*.006,w+sz*(inward+bevel*.7)])
      shade.push(tint[i])
    }
    if(!low && round(i+1)>.61) {
      const cut=.009+.027*round(i+3)
      if(i%2===0){breakage(0,cut);breakage(cut*1.3,0)}
      else {breakage(cut,0);breakage(0,cut*1.3)}
    } else breakage(0,0)
  }
  for(let i=0;i<top.length;i++){
    const k=(i+1)%top.length, a=shade[i], c=shade[k]
    b.panel(bottom[i],bottom[k],top[k],top[i],color,[a*.48,c*.42,c*1.08,a*1.03],'lime')
  }
  if(low || top.length===4)b.panel(top[0],top[1],top[2],top[3],color,shade,'lime')
  else {
    const mid:Point=[(l+r)*.5,y+.001,z-.5*d]
    const light=tint.reduce((x,y)=>x+y)*.25
    for(let i=0;i<top.length;i++){
      const k=(i+1)%top.length
      b.tri(mid,top[i],top[k],color.clone().multiplyScalar((shade[i]+light+shade[k])/3),'lime')
    }
  }
}
