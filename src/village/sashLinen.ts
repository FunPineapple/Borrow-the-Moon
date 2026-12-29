import type { Batch, Point } from './batch'

// Single lengths drawn to the jamb beside the bed, table and attic lights.
type Cut = [side:number, cloth:number, head:number, waist:number, neck:number, hem:number, skirt:number]
const linen:Record<number,Cut> = {
  5: [ 1,0xd7c8ad,.209,-.117,.078,-.410,.115],
  7: [-1,0xdacdb6,.196,-.166,.086,-.423,.144],
  8: [-1,0xbba98c,.070, .035,.049,-.237,.060],
  9: [ 1,0xcdbda7,.059,-.049,.053,-.192,.070],
}

// Original west linen. Two uneven flutes and the narrow turned edge.
// Low keeps the main hollow, the near ridge and the same free silhouette.
type Pleat = [across:number, relief:number, densityGain:number]
const fine:Pleat[]=[
  [0,.33,.58],[.205,.91,.96],[.352,.37,.62],[.435,.11,.46],
  [.676,.84,1.04],[.917,.39,.71],[1,.70,.96],
]
const plain:Pleat[]=[fine[0],fine[3],fine[4],fine[6]]

function westLinen(b:Batch,upper:boolean) {
  const folds=b.low?plain:fine, cloth=upper?0xdacdb6:0xc7b9a6
  const waist=upper?.062:-.072, neck=upper?.083:.086
  const hem=upper?-.436:-.421, skirt=upper?.172:.187
  const head=upper?.491:.488, spread=upper?.244:.231
  const bend=upper?2.21:3.85
  const tape=(x:number)=>.94-1.52*Math.abs(x+.354-neck*.5)
  let last:{p:Point,gain:number}[]|undefined

  // A catenary above the tape keeps the fabric swept off the face. Below
  // it the pleats relax into a shorter bell. The inner hem rides higher.
  function row(y:number,drift:number,join:'cloth'|'hem'|'under'|'tie'='cloth'){
    const bound=join==='tie'||join==='under', edge=y<=hem+.015
    const top=y>waist, base=waist+(top?-.001:-.023)
    const t=(y-base)/((top?head:hem)-base)
    const open=top?(Math.cosh(bend*t)-1)/(Math.cosh(bend)-1):t*t
    const width=bound?neck:neck+open*((top?spread:skirt)-neck)+.006*Math.sin(5*t)*(1-t)
    const strip=folds.map(([u,ridge,gain])=>{
      const belly=4*u*(1-u), x=-.354+width*u+drift*belly
      const rise=edge?u*(upper?.021:.027)+.018*(.6-ridge):0
      const h=bound?y-.012*u-.003*belly:y+rise
      // The woven tape replaces the covered waist. Turn its ends into the
      // gathers. The long folds deepen away from it, never touching glass.
      const z=bound?-.232+.014*belly:-.242+(.015+.046*width)*ridge
      const p:Point=[x,h,z]
      const light=bound?.65+.10*belly:y===head?.83:.94+.06*open
      return {p,gain:gain*light}
    })
    if(last)for(let i=1;i<strip.length;i++){
      const a=last[i-1],c=last[i],d=strip[i],e=strip[i-1]
      if(join==='tie'){
        const l=tape(a.p[0]), r=tape(c.p[0])
        b.panel(a.p,c.p,d.p,e.p,0xb1885c,[l*.73,r*.73,r,l],'home')
      }else{
        const dim=join==='hem'?.69:1
        b.panel(a.p,c.p,d.p,e.p,cloth,[a.gain*dim,c.gain*dim,d.gain*dim,e.gain*dim],'home')
      }
    }
    last=strip
  }
  const swing=upper?.014:-.011
  row(hem,swing)
  row(hem+.014,swing,'hem')
  row(-.275,swing*.72)
  row(upper?-.113:-.175,swing*.38)
  row(waist-.011,0,'under')
  row(waist+.011,0,'tie')
  row(upper?.175:.097,-swing*.43)
  row(.294,-swing*.62)
  row(.402,-swing*.31)
  row(head,swing*.30)
}

/** Local metres inside the sash. The caller supplies the room light. */
export function sashLinen(b:Batch,id:number) {
  if(id===4||id===6)return westLinen(b,id===6)
  const cut=linen[id]
  if(!cut)return
  const [side,cloth,head,waist,neck,hem,skirt]=cut
  const dormer=id>=8, tied=id===5||id===7
  const jamb=dormer?.228:.369, top=dormer?.307:.515
  const back=dormer?-.171:tied?-.263:-.245
  const depth=dormer?.032:tied?.038:.023
  const spans=(tied?5:4)-(b.low?1:0)
  // Seat the linen against the same three faces as the cotton tape.
  // The centre is flat and each end turns back around the bundle.
  const wrap=neck+.005
  const tapeZ=(u:number)=>b.low?-.228:-.226-.008*Math.max(0,Math.abs(3*u-1.5)-.5)
  type Edge={p:Point,gain:number}
  let previous:Edge[]|undefined

  // Give adjacent panels identical corners and light at each crease.
  // The waist squeezes the ridges together. Below it the loose inner
  // selvage hangs higher than the heavier doubled edge at the jamb.
  function row(y:number,width:number) {
    const fold:Edge[]=[]
    const pinch=y===waist && tied
    for(let j=0;j<=spans;j++) {
      const k=side<0?j:spans-j, u=k/spans
      const wear=Math.sin(3.1*id+4.2*k+3*y)
      const run=u+.14*u*(1-u)*wear
      const ridge=k===spans?.66:k%2
      const z=pinch && ridge===1 ? tapeZ(width*run/wrap)-.0015
        : back+depth*(.09+.05*wear+ridge*(pinch?.46:.85))
      const lift=y===hem?.014*u+.006*wear:pinch?-.017*u:0
      const value=k===spans?1.025:k%2?.95:.51
      const shadow=pinch?.15:y===top?.11:y===hem?.077:0
      fold.push({p:[side*(jamb-width*run),y+lift,z],gain:Math.max(.46,value+.044*wear-shadow)})
    }
    if(previous)for(let j=0;j<spans;j++) {
      const a=previous[j], c=previous[j+1], d=fold[j+1], e=fold[j]
      b.panel(a.p,c.p,d.p,e.p,cloth,[a.gain,c.gain,d.gain,e.gain],'home')
    }
    previous=fold
  }

  row(hem,skirt)
  row(waist,neck)
  if(tied&&!b.low)row(waist+.21,neck+.18*(head-neck))
  if(tied||(!dormer&&!b.low))row(.279,neck+.61*(head-neck))
  row(top,head)
  if(!tied)return

  // The cotton tape dips from the fastening and curls around the
  // gathered inner edge. The crossing stays in front of every pleat.
  const n=b.low?1:3
  const tape=(j:number,edge:number):Point=>{
    const u=side<0?j/n:1-j/n
    return [side*(jamb-u*wrap),waist-.017*u+.013*edge,tapeZ(u)]
  }
  for(let j=0;j<n;j++)b.panel(tape(j,-1),tape(j+1,-1),tape(j+1,1),tape(j,1),
    id===5?0x96704b:0x98785b,[.73,.75,.96,.91],'home')
}
