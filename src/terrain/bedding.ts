type SetStone=(x:number,z:number,r:number,h:number,depth:number,yaw:number,kind:number,colour:number)=>boolean

// The strike of the bedding emerges in the edges of the runnels. Branches
// across the strike are short, steep-sided steps where a seam broke across
// its grain. Leave open pans of reflecting sand between the outcrops.
// World x,z, half-run in metres, height, strike in radians, aspect ratio
const beds=[
  [-8.87, -5.42,.5,.226,1.19,.38],[-7.06, -6.07,.33,.119,-.37,.65],
  [-2.83, -3.52,.24,.114,-.37,.68],[-3.51, -1.13,.31,.128,.43,.42],
  [-1.47, -6.57,.19,.111,-.75,.62],[-8.93, -9.81,.66,.31,.89,.42],
  [-8.29,-10.37,.46,.115,-.87,.64],[-5.46,-11.09,.46,.163,.81,.27],
  [-4.16,-12.15,.23,.104,.12,.56],[-1.25,-10.46,.33,.092,1.64,.65],
  [-5.23,-13.75,.33,.141,-.97,.61],[-7.41,-16.66,.51,.184,.44,.37],
  [-2.47,-13.68,.5,.093,1.12,.39],[ 1.35,-17.86,.43,.29,-.32,.64],
  [ 2.29,-17.37,.29,.091,.59,.43],[ 3.83,-20.89,.87,.34,1.04,.47],
  [ 2.08,-20.39,.55,.181,.36,.54],[-6.97,-23.76,.71,.48,1.14,.61],
  [-2.03,-21.40,.31,.109,-.17,.64],[ 2.35,-24.71,.32,.11,-.58,.75],
  [ 4.03,-24.25,.74,.211,.52,.53],[ 5.01,-24.69,.36,.139,1.31,.68],
  [-2.52,-24.65,.35,.142,1.45,.52],[-4.93,-28.38,.54,.092,-.49,.47],
  [-6.28,-29.35,.73,.357,1.09,.55],[-3.9,-29.94,.27,.092,.38,.37],
  [-1.72,-31.29,.28,.108,1.51,.51],[-8.04,-32.52,.74,.181,.67,.52],
  [-4.82,-33.22,.96,.47,.49,.44],[-3.82,-33.72,.62,.209,1.01,.35],
  [-.76,-33.62,.19,.087,-.96,.65],[-5.85,-36.84,.48,.188,.56,.27],
  [-3.17,-37.13,.45,.182,-.51,.68],[-1.08,-36.45,.36,.188,1.46,.52],
  [ 1.61,-39.41,.79,.289,.39,.39],[ .79,-41.98,.59,.27,.95,.36],
  [ 8.32,-12.12,.48,.22,.37,.33],[ 7.32,-14.39,.34,.22,-.16,.57],
  [-5.71,-26.21,.54,.263,.65,.37],[-5.28,-25.39,.34,.153,-.26,.57],
  [ .91,-34.74,.40,.176,.89,.59],[ 1.19,-34.16,.21,.119,-.28,.48],
  [ 2.12,-35.72,.25,.128,.31,.58],[-2.44,-32.26,.28,.135,-.91,.47],
]
const slate=[0x625d58,0x636262,0x4a4951,0x545457,0x4b4d59,0x4e4d54]
const ash=[0x554a46,0x6d6860,0x726870,0x7a6358,0x443934,0x5e5e60]
const shell=[0xc1b8a5,0xbab4a9,0x979399,0x8e8a87,0x827c72]

// Keep the buried toes clear of the ring and the sag in each mooring.
// The caller also reserves the full sweep of the boats, the gate and lane.
function cable(x:number,z:number,r:number){
  if(z> -5) return x> -5.96-r && x< -4.43+r && z< -2.19+r
  if(z> -19) return x> -5.99-r && x< -3.51+r && Math.abs(z+15.97)<.81+r
  return x> -4.23-r && x< 7.6+r && Math.abs(z+26.51)<1.45+r
}

export function bedding(low:boolean,set:SetStone) {
  for(let id=0;id<beds.length;id++){
    const [x,z,r,h,yaw,aspect]=beds[id]
    let seed=Math.imul(id+47,0x8ac94753)
    const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    const pick=(hues:number[])=>hues[Math.floor(rand()*hues.length)]
    const c=Math.cos(yaw), s=Math.sin(yaw)
    function stone(u:number,v:number,w:number,rise:number,depth:number,turn:number,kind:number,hue:number){
      const px=x+r*(u*c+v*s), pz=z+r*(v*c-u*s), width=w*r
      return !cable(px,pz,width) && set(px,pz,width,rise*h,depth,turn+yaw,kind,hue)
    }
    // Some seams shear flat across the face, others break at right angles
    // or leave just the buttress of the original ledge. Avoid repeating
    // paired crescents among the pools as the camera follows the road.
    const variant=Math.floor(rand()*6)
    const type=variant>=4?2:variant===3?1:0
    if(!stone(0,0,1,1,aspect,0,type,pick(id%5?slate:ash))) continue
    const lee=rand()>.5?1:-1
    const broken=variant%2===1
    const apron=aspect*(.78+rand()*.48)
    if(variant===0 || variant===4){
      stone(.16*lee,apron,.80,.62,.24,.08*lee,1,pick(slate))
    }else if(variant!==2){
      stone(.83*lee,.04+.26*rand(),.38+.36*rand(),.44+.31*rand(),.48+.23*rand(),.67*lee,2,pick(slate))
    }
    if(variant!==4) {
      const bearing=variant===1?.38*lee:(rand()-.5)*3
      stone(-(1.1+rand()*.38)*lee,.13,.26+rand()*.31,.23+rand()*.39,.32+.43*rand(),bearing,0,pick(ash))
    }
    const n=low?(r>.69?1:0):(r>.58?4:2)
    const deposit=seed
    for(let j=0;j<n;j++){
      const size=.22+rand()*.43
      const u=lee*(j>1?1.02+rand()*.67:.35+rand()*.48-j*1.21)
      const v=-aspect*(.23+rand()*1.53)
      const depth=broken?.41+rand()*.39:.21+.18*rand()
      stone(u,v,size,size*(.42+rand()*.93),depth,(rand()-.5)*(broken?2.45:.67),j%3,pick(slate))
    }
    // Thinner material breaks along the strike, exposing a pale fresh
    // face over an iron-black slot in the lee of a taller lip.
    seed=deposit^0x30e119
    if(r>.64){
      const edge=lee*(.23+rand()*.47)
      if(!low)stone(edge,aspect*.84,.71,.34,.31,-.12*lee,0,0x29282c)
      stone(edge+.17*lee,aspect+.17,.56,.48+rand()*.24,.32,.07*lee,2,0x736c65)
    }
    seed=deposit
    // A trail of angular fragments runs along the toe. The wave combs
    // the lighter pieces over a wider strip, leaving some clear sand.
    const bend=(rand()-.5)*.29
    const count=low?6:20
    for(let j=0;j<count;j++){
      const u=lee*(rand()*3.84-1.64)
      const onEdge=rand()>.22
      const v=(onEdge?aspect+.27:-aspect-.29)+u*bend+(rand()-.4)*(.26+.24*u*u)
      const size=Math.min(.155/r,.047+.32*rand()**2.2)
      const turn=(rand()-.5)*(size>.16?.85:3.22)
      const shade=pick(size<.116 && rand()<.36?shell:rand()<.63?slate:ash)
      stone(u,v,size,size*(.85+rand()*.93),.38+.53*rand(),turn,3,shade)
    }

    // Broken mussels and beach grit bank in one small pocket where the
    // eddy turns back against the stone. Their longest axis varies with
    // distance from the lip. A few pale valves have rolled free.
    seed=deposit^0x530d61
    const tail=(rand()-.65)*1.76
    const bar=low?(r>.52?5:2):(r>.52?15:8)
    for(let j=0;j<bar;j++){
      const d=.28*(rand()-.5)+.18*rand()**3
      const size=.023+.052*rand()**2
      const u=tail+(rand()-.5)*(1.+1.5*d)
      const v=aspect+.39+d+.22*u
      const turn=.11+(rand()-.5)*(1.2+6.1*Math.abs(d))
      const shade=pick(rand()<.61?shell:ash)
      stone(u,v,size/r,size*(.57+.30*rand())/h,.41+.52*rand(),turn,3,shade)
    }
  }
}
