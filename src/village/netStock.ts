import type { Batch, Point } from './batch'

/** The two lights of the net store share a splayed return. Keep the
 * stock near the front edge, where the oblique view clears the jamb. */
export function netStock(b:Batch,x:number,light:number) {
  const panel=(a:Point,c:Point,d:Point,e:Point,tint:number,gain:number[])=>{
    b.panel(a,c,d,e,tint,gain.map(n=>light*n))
  }
  const strip=(l:number,r:number,bottom:number,top:number,z:number,tint:number,gain:number[])=>{
    panel([l,bottom,z],[r,bottom,z],[r,top,z],[l,top,z],tint,gain)
  }
  const west=x<0, y=west?-.098:-.319, front=west?-.052:-.058
  const cheek=(z:number)=>.258-.127*(z+.026)/.339
  const l=-cheek(front),r=west?-.122:-l,end=west?r:.385
  const oak=0x82462d
  panel([l,y,front],[r,y,front],[end,y,-.365],[-.385,y,-.365],
    0xc78550,[.24,.61,.28,.074])
  strip(l,r,y-.032,y,front,oak,[.079,.19,.54,.28])
  if(!b.low)strip(l,r,y-.009,y,front+.002,0xbd7a49,[.18,.45,.72,.27])
  // The underside casts a tapering shadow on the left return.
  const shadow=(z:number,v:number):Point=>[-cheek(z)+.002,v,z]
  panel(shadow(front,y-.039),shadow(-.36,y-.156),shadow(-.36,y),shadow(front,y),
    0x9b482a,[.085,.21,.034,.046])

  if(west){
    panel([r,y-.032,front],[r,y-.032,-.365],[r,y,-.365],[r,y,front],
      oak,[.28,.04,.14,.65])
    // A piece of faded sailcloth is pressed flat under two ledgers.
    // Its free end turns over the board, then spreads at the woven hem.
    const rose=0xad5d5a,deck=y+.006,selvedge=-.249,width=.11
    panel([selvedge,deck,front],[selvedge+width,deck,front],
      [selvedge+width,deck,-.273],[selvedge,deck,-.273],
      rose,[.16,.37,.17,.065])
    const folds=b.low?[0,2,4]:[0,1,2,3,4]
    const rows=b.low?[0,1,2,3,5]:[0,1,2,3,4,5]
    // The crease pulls the free corner up. Carry the border around the
    // raised fold, then turn the doubled edge back into the shade.
    const cloth=(i:number,j:number):Point=>{
      const t=[0,.088,.47,.813,.913,1][j],u=i*.25
      const turn=[-.003,.006,-.008,.008,-.002][i]
      const lift=[.009,.002,.004,.013,.033][i]*Math.max(0,(t-.47)/.53)
      const z=front+.013+t*(.009+turn)+lift*.46
      return [selvedge+width*u+(.012*u-.006)*t,deck-t*(.155-.012*u+turn)+lift,
        j===0?front:j===5?z-.009:z]
    }
    const wear=(i:number,j:number)=>[.102,.273,.106,.514,.207][i]*[.67,.91,1,.73,.54,.19][j]
    for(let k=1;k<folds.length;k++)for(let n=1;n<rows.length;n++){
      const a=folds[k-1],c=folds[k],u=rows[n-1],v=rows[n]
      panel(cloth(a,u),cloth(c,u),cloth(c,v),cloth(a,v),v===4?0xc39271:rose,
        [wear(a,u),wear(c,u),wear(c,v),wear(a,v)])
    }
    for(const i of [0,1]){
      const a=i?-.198:-.242,c=a+(i?.035:.04)
      const z=front-(i?.018:.009),back=z-.126,top=deck+(i?.125:.151)
      const hide=i?0x854232:0x40504b
      strip(a,c,deck,top,z,hide,[.09,.27,.64,.21])
      panel([c,deck,z],[c,deck,back],[c,top,back],[c,top,z],hide,[.22,.059,.14,.55])
      panel([a,top,z],[c,top,z],[c,top,back],[a,top,back],0xc39159,[.27,.41,.13,.09])
      strip(a,c,top-.039,top-.025,z+.002,0xc29350,[.19,.47,.68,.26])
      if(!b.low)strip(a,c,deck+.017,deck+.024,z+.002,0xbb8144,[.11,.32,.46,.16])
    }
    return
  }

  // Keep this counter low so the two bottle necks pass beneath the
  // hanging floats as the player turns toward the shop.
  strip(l,r,y-.086,y-.032,front-.031,0x532f26,[.37,.47,.11,.07])
  const floor=(z:number)=>-.466+.071*(z+.026)/.339
  strip(-.193,-.148,floor(front-.009),y-.032,front-.009,oak,[.084,.21,.43,.13])
  panel([-.148,floor(front-.009),front-.009],[-.148,floor(-.117),-.117],[-.148,y-.032,-.117],
    [-.148,y-.032,front-.009],oak,[.22,.11,.15,.59])

  // The shoulder, lip and thick heel catch separate strips of light.
  // Carry the glass around to the far side of the visible silhouette.
  const arc=[[-.97,.24,.37],[-.53,.85,.13],[.36,.93,.97],[.99,.14,.29],[.72,-.694,.65]]
  const cols=b.low?[0,2,3,4]:[0,1,2,3,4]
  for(const i of [0,1]){
    const u=i?-.047:-.172,z=i?-.144:-.127,radius=i?.041:.036
    const tint=i?0x9a5422:0x486047,height=i?.172:.214
    const profile=[[0,.94,.17],[.61,1,.54],[.76,.39,1.07],[.933,.37,.42],[1,.49,1.36]]
    const rows=b.low?[0,1,2,4]:[0,1,2,3,4]
    const turn=(j:number,k:number):Point=>{
      const r=radius*profile[j][1]
      return [u+r*arc[k][0],y+height*profile[j][0],z+r*arc[k][1]]
    }
    const glow=(j:number,k:number)=>profile[j][2]*arc[k][2]
    panel([u-radius,y+.002,z+.019],[u+radius,y+.002,z+.019],
      [u+.018,y+.002,z-.066],[u-.078,y+.002,z-.066],0x733825,[.065,.11,.36,.28])
    // Preserve the original order around each ring. Split the lip from
    // the shoulder so its brighter glaze does not bleed down the neck.
    for(let n=1;n<rows.length;n++){
      b.roomPanels(cols.length-1,1,rows[n-1]===3?0xbb9458:tint,'lit',(i,j,p)=>{
        const a=rows[n-1+j],k=cols[i]
        p.fromArray(turn(a,k))
        return light*glow(a,k)
      })
    }
    panel(turn(4,0),turn(4,2),turn(4,3),turn(4,4),0x583818,[.28,.31,.72,.46])
  }
}
