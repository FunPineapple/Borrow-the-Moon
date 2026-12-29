import { publicPump } from './pump'
import { marketLanes } from './marketLanes'
import { washing } from './laundry'
import { tableLight } from './lamps'
import { oakSettle } from './marketSettle'
import { marketPlanter, type Site } from './marketPlanting'
import { sailmakersCart } from './marketCart'
import { arrivalFlag, marketMortar } from './arrivalFlags'
import { marketDrains, paving } from './drains'
import type { Batch, Point } from '../batch'

// Two tarred cork floats, stood against the return after hauling out.
// A short black iron stem passes through the wrapped shoulder. Lean the
// whole float on its broad foot instead of tipping just the planking.
function cork(b:Batch,x:number,red:boolean,heel:number) {
  const stain=red?0x985735:0x3f605d, n=b.low?7:11
  const stations=b.low?
    [[0,.169,0x584639],[.11,.202,stain],[.594,.294,stain],[.654,.289,0x9d794f],
      [.778,.092,0xb29770],[.801,.051,0x694636],[.862,.048,0x4a4140]]:
    [[0,.17,0x423832],[.052,.186,0x684f3c],[.073,.187,stain],[.545,.29,stain],
      [.574,.302,0x795541],[.608,.305,0xb5915e],[.621,.299,0x785638],
      [.641,.3,0xcbab77],[.756,.142,0xaa8259],[.774,.083,0xccaa72],
      [.785,.055,0x6b4f3b],[.865,.052,0x453c39]]
  let previous=-1
  for(const [h,r,c] of stations){
    const gain:number[]=[]
    const ring:Point[]=Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n+x, v=r*(1+.018*Math.sin(3*a))
      gain.push((h<.07?.51:1)*(.88+.15*Math.cos(a*4-h)+.097*Math.sin(5*a)))
      return [x+v*Math.sin(a)+heel*h,4.051+h,-72.775+v*Math.cos(a)]
    })
    previous=b.ring(ring,previous,c,gain)
    if(h>.86)for(let i=2;i<n;i++)b.tri(ring[0],ring[i-1],ring[i],0x60534b,'joinery')
  }
}

/** The market has shut for the night. A sailmaker's handcart and an oil
 * lamp have been left by the drying line, just clear of the home steps. */
export function market(b:Batch) {
  let seed = 12082
  const rnd = ()=> ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const jitter = (span:number) => span*(rnd()-.5)
  const stone = [0x82766f,0x686674,0x796f78,0x777078,0x8b8384,0x807b77]
  const oak=0x7e5941
  const timber=(x:number,y:number,z:number,w:number,h:number,d:number,c:number,rx=0,ry=0,rz=0) =>
    b.box(x,y,z,w,h,d,c,rx,ry,rz,'joinery')
  // Staggered slabs with a gutter along the houses. Local light and the
  // contact shadows under the cart, bench and tubs are baked into each flag.
  const shade=(x:number,z:number) => {
    const house=Math.max(0,Math.min(1,(z+78)*.53))
    const occlusion=(a:number,c:number,w:number,d:number)=>
      Math.max(0,1-((x-a)/w)**2-((z-c)/d)**2)
    return (.48+.52*house)*(1-.76*occlusion(9.3,-74.65,2.2,1.1)-
      .78*occlusion(23.5,-74.4,1.6,.87)-.65*occlusion(17.65,-76.5,.8,.8)-
      .61*occlusion(11.46,-75.62,.76,.81)-.63*occlusion(21.77,-74.4,.8,.77)-
      .62*occlusion(6.09,-74.55,.68,.55)-.59*occlusion(27.14,-76.01,.64,.71))
  }
  marketMortar(b,shade)
  const rows=b.low?9:15
  for(let row=0;row<rows;row++){
    const front=-73.05-row*(5.6/rows), back=front-5.6/rows
    let x=-6
    while(x<32.30) {
      const a=x+.01,r=Math.min(32.30,x+(b.low?1.14:.67)+jitter(.36)),c=r-.008
      const t=4.062+jitter(.009)
      const col=stone[Math.floor(rnd()*stone.length)]
      if(r>10.78&&x<18.28){
        arrivalFlag(b,x,r,front,back,row,t,col,shade)
        x=r
        continue
      }
      paving(b,[[a,t,front-.01],[c,t,front-.01],[c,t,back+.009],[a,t,back+.009]],col,
        [shade(a,front),shade(c,front),shade(c,back),shade(a,back)])
      if(!b.low&&row<8) {
        paving(b,[[a,4.05,front],[c,4.05,front],[c,t,front-.01],[a,t,front-.01]],0x5e534f,[1,1,1,1])
      }
      x=r
    }
  }
  marketDrains(b)

  // The west yard ends in a salt-encrusted windbreak. A spare sweep and
  // two old conical fenders rest against its short return.
  for(let j=0;j<10;j++) {
    const z=-73.58-j*.96
    b.box(-5.9,4.33,z,.43,.59,.985,0x605d65)
    b.box(-5.9,4.68+jitter(.021),z,.52,.156,.95,stone[j%6],0,0,jitter(.058))
  }
  for(let j=0;j<3;j++) {
    const x=-5.29+j*.85
    b.box(x,4.332,-73.34,.857,.596,.46,0x665f5a)
    b.box(x,4.684,-73.34,.842,.138,.51,stone[j],0,jitter(.031))
  }
  for(let j=0;j<2;j++)cork(b,-5.08+j*.91,j===1,jitter(.16))
  // The blade and loom bear on the flat coping. An oval section wears
  // thin along the painted blade, returning to ash at the hand grip.
  let shaft=-1
  for(const [x,r,d,c] of [[-5.61,.017,.084,0x795642],[-5.48,.018,.103,0x526f6c],
    [-5.07,.021,.081,0x45635d],[-4.89,.032,.033,oak],[-3.09,.031,.031,oak],
    [-3.04,.024,.024,0x8d643f],[-2.82,.022,.022,0xb88854]]){
    const n=b.low?4:6
    const section:Point[]=Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n
      return [x,4.751+r*(1+Math.cos(a)),-73.306+d*Math.sin(a)]
    })
    shaft=b.ring(section,shaft,c,section.map(p=>.69+7*(p[1]-4.75)))
    if(x===-5.61||x===-2.82){
      if(x===-5.61)section.reverse()
      for(let i=2;i<n;i++)b.tri(section[0],section[i-1],section[i],oak,'joinery')
    }
  }
  b.push(9.3,4.066,-74.65,-.32)
  sailmakersCart(b)
  // Preserve the seeded values used beyond the original folded flax sail.
  for(let i=0;i<(b.low?10:25)*8;i++)rnd()
  // The lantern sits on the padded end rail with a bell cap, fine guard
  // wires, and a short iron hook left upright for the returning skipper.
  timber(.733,1.065,.364,.305,.1,.341,oak)
  timber(.733,.863,.347,.097,.408,.081,0x513d2b)
  tableLight(b,.733,1.115,.365,-.35)
  b.pop()

  function tub(site:Site,x:number,z:number,size:number,y=4.062) {
    const yaw=rnd()
    marketPlanter(b,site,x,y,z,size,yaw)
    // Keep the old market stream in step for the rest of the yard.
    const draws=b.low?21*4+7*(2+9*2):61*4+18*(2+27*2)
    for(let j=0;j<draws;j++)rnd()
  }
  tub('cart',11.46,-75.62,1.05)
  tub('door',17.65,-76.5,.87)
  // Clear the end of the settle and bed the staves on the lower flag.
  tub('inn',21.77,-74.4,1.14,4.055)
  tub('yard',27.14,-76.01,.84)
  // The public pump beside a slatted oak settle outside the inn.
  oakSettle(b)
  publicPump(b)

  washing(b)
  marketLanes(b)
}
