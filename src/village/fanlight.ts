import { Color } from 'three'
import type { Batch, Point } from './batch'

/** Two small lights in the door. Their oil lamp sits off centre beyond
 * reeded privacy glass. A fine border of lead holds four clipped corners. */
export function fanlight(b:Batch, home:boolean, lit:boolean, lower:boolean, seed:number) {
  const x=.38,y=1.243
  const near=home||(!b.low&&lower)
  const n=near?8:2, m=near?3:2
  const glow=home||lit
  if(glow) {
    const w=.458, h=.391, lamp=home?.083:((seed%5)-2)*.062
    const material=home?'home':'lit'
    const colour=home?0xffad61:seed%3?0xe77c39:0xf69e4a
    const light=(a:number,v:number)=>{
      const falloff=1/(1+53*(a-lamp)**2+39*(v+.037)**2)
      const edge=1-.52*(Math.abs(a/.229)**3+Math.abs(v/.1955)**3)*.76
      // Spend the same twenty-four cells across the vertical ribs.
      const reed=near?.92+.181*Math.sin(a*47+seed)+.074*Math.sin(a*19-v*3):1
      return (home?.328:.68)*(.177+.913*falloff)*edge*reed
    }
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const l=(i/n-.5)*w,r=((i+1)/n-.5)*w
      const top=((j+1)/m-.5)*h,bot=(j/m-.5)*h
      const p=(u:number,v:number):Point=>[x+u,y+v,.039]
      b.panel(p(l,bot),p(r,bot),p(r,top),p(l,top),colour,
        [light(l,bot),light(r,bot),light(r,top),light(l,top)],material)
    }
  }else b.box(x,y,.031,.458,.391,.019,0x22283b,0,0,0,'joinery')
  b.quad([.151,y-.1955,.047],[.609,y-.1955,.047],[.609,y+.1955,.047],[.151,y+.1955,.047],
    glow?0x5a5158:0x748ca3,'pane')
  if(near) {
    const lead=0x645246
    b.markMetal(()=>{
      // The folded edge covers the bed, then turns back to the glass.
      // Its ends and the back of the lead disappear into the wood.
      const rim=(w:number,h:number,z:number):Point[]=>
        [[x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z]]
      let outside=rim(.239,.206,.027)
      const fold=(inside:Point[],a:number,c:number)=>{
        for(let i=0;i<4;i++){
          const j=(i+1)%4
          b.panel(outside[i],outside[j],inside[j],inside[i],lead,[a,a,c,c],'joinery')
        }
        outside=inside
      }
      fold(rim(.232,.199,.060),.33,.81)
      fold(rim(.225,.192,.060),.97,1.12)
      fold(rim(.218,.185,.046),1.16,.55)
      for(const s of [-1,1])for(const d of [-1,1])for(const k of [-1,1]){
        // Clip a honey-coloured corner under each raised lead strip.
        const side=s*(k===s?.226:.018)
        const p=(t:number,v:number,z:number):Point=>
          [x+side+k*(v-.069*t),y+d*(.123+.07*t+v),z]
        if(home){
          const tint=new Color(0xd7813b).multiplyScalar(d>0?.126:.092)
          b.tri(p(0,0,.042),p(1,0,.042),[x+side,y+d*.193,.042],tint,'home')
        }
        const v=.0034*k*d
        b.panel(p(0,v,.046),p(1,v,.046),p(1,0,.058),p(0,0,.058),lead,
          [.58,.67,.91,.86],'joinery')
        b.panel(p(0,0,.058),p(1,0,.058),p(1,-v,.046),p(0,-v,.046),lead,
          [1.09,1.22,.63,.52],'joinery')
      }
    })
  }
}
