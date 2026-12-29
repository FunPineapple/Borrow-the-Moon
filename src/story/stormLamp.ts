import { BufferGeometry, Float32BufferAttribute } from 'three'
import { type Casting, bronze, gold, paint, pitch } from './workshop'

const tau=2*Math.PI
const rust=0x795032, verdigris=0x52706a, trim=0xd39c56, iron=0x3a4143, brass=0xb27e49
// Axial profiles in mm. The colour and alloy apply to the face ending at
// each point. The final flag marks fillets that merge in the smaller mesh.
type Ring=[height:number,radius:number,color:number,alloy?:number,fine?:boolean]

/** Roll the lip, crease the shade and tuck its edge under the eave.
 * Keep the turned normals smooth around the circumference and break
 * them across the profile so the gold rims light up separately. */
function turn(cast:Casting,x:number,y:number,z:number,n:number,low:boolean,profile:Ring[],out?:number) {
  let [a,r]=profile[0]
  for(let k=1;k<profile.length;k++){
    const [b,s,tint,alloy=.6,fine]=profile[k]
    if(low&&fine)continue
    const coords:number[]=[],normal:number[]=[],indices:number[]=[]
    const h=b-a, len=Math.hypot(h,s-r)
    // Only a flat face can share one normal at the axis.
    const disk=!h&&(!r||!s)
    if(disk){
      coords.push(0,a*.001,0)
      normal.push(0,(r-s)/len,0)
    }
    for(let j=0;j<n;j++){
      const dx=Math.sin(tau*j/n), dz=Math.cos(tau*j/n)
      if(disk){
        const radius=(r||s)*.001, p=j+1, q=(j+1)%n+1
        coords.push(dx*radius,a*.001,dz*radius)
        normal.push(0,(r-s)/len,0)
        if(r)indices.push(p,q,0)
        else indices.push(q,p,0)
        continue
      }
      coords.push(dx*r*.001,a*.001,dz*r*.001,dx*s*.001,b*.001,dz*s*.001)
      const nx=dx*h/len, ny=(r-s)/len, nz=dz*h/len
      normal.push(nx,ny,nz,nx,ny,nz)
      const p=j*2, q=(p+2)%(n*2)
      if(r)indices.push(p,q,p+1)
      if(s)indices.push(q,q+1,p+1)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(coords,3))
    g.setAttribute('normal',new Float32BufferAttribute(normal,3))
    g.setIndex(indices)
    if(out!==undefined)g.rotateX(tau/4).rotateY(out)
    cast.part(g,tint,x,y,z,alloy)
    a=b; r=s
  }
}

// Hand-planed oak sits inside two cast sockets. Pale fibres remain on
// the arris. A few long, shallow checks end below the messenger ferrule.
function timber(cast:Casting,x:number,y:number,z:number,index:number,low:boolean) {
  const angle=index*.08-.16
  const [wood,edgeWood]=[[0x896954,0x9d8063],[0x795f4d,0x977961],[0x85634c,0x9d795e]][index]
  // A torn fibre catches light beside a split. Each strip narrows back
  // to a hairline where the stock is still held tight by its sockets.
  const lanes=low?[0,1,6,8]:[0,1,2,3,4,5,6,7,8]
  const height=low?[128,210,510,666]:[128,185,269,350,472,602,666]
  const tip=(j:number,k:number)=>{
    const side=Math.floor(j/lanes.length)%4, p=lanes[j%lanes.length]
    const d=angle+tau*side/4
    const phase=side*3.78+index*1.6
    const notch=Math.max(.055,1-Math.abs(height[k]-372-99*Math.sin(phase+1))*.005)
    const check=-6+14*Math.sin(phase)+3.9*Math.cos(k*.84+phase)+1.3*Math.sin(k*2.1+phase)
    const wear=Math.sin(k*1.36+phase)
    const t=[-55+wear,-50+4*wear,-34+3*Math.cos(k+phase),check-4*notch,check,
      check+3*notch,check+6*notch+1.4,33+5*wear,55+2*Math.cos(k+phase)][p]
    const u=70+.83*Math.sin((p>=3&&p<=6?side:side+p)*1.71+k*.85+index)
      + (p===4 ? -3.5*notch : p===5 ? .75*notch : 0)
    return [t*Math.cos(d)+u*Math.sin(d),height[k],-t*Math.sin(d)+u*Math.cos(d)]
  }
  for(let j=0;j<4*lanes.length;j++){
    const face=lanes[j%lanes.length]
    const coords:number[]=[],tri:number[]=[]
    for(let k=0;k<height.length;k++){
      coords.push(...tip(j,k),...tip(j+1,k))
      const p=k*2
      if(k)tri.push(p-2,p-1,p,p-1,p+1,p)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(coords,3))
    g.scale(.001,.001,.001)
    g.setIndex(tri)
    g.computeVertexNormals()
    const shade=.93+.09*Math.sin(5.62*j+index)
    const grain=[.83,.75,1,.44,.58,.9,.94,.78,.86][face]
    const broad=face===1||face===2||face===6||face===7
    cast.part(g,face===0||face===5||face===8 ? edgeWood : wood,x,y,z,broad?-1.1:-.81,shade*grain)
  }
}

/** A housed pilot with a weather cap above the fluted lens. The eye
 * is centred at 986 mm, with 8.5 mm captured inside each socket. */
export function stormLamp(cast:Casting,x:number,y:number,z:number,index:number,low:boolean){
  const n=low?10:18, crown=low?12:22
  const enamel=index===1?0x36525a:paint
  const oxidized=index===2?verdigris:rust
  timber(cast,x,y,z,index,low)
  // The iron shoe reaches through the curb into the stone below.
  turn(cast,x,y,z,n,low,[
    [-55,109,pitch],[68,109,pitch],[78,113,iron,.46,true],[90,113,iron],
    [98,109,rust],[102,103,bronze,.67,true],[135,103,iron],
    [144,97,oxidized],[150,94,bronze,.71,true],[150,0,iron,.17],
  ])
  // Brass fairlead on the upper clamp. The line leaves at 716 mm,
  // with the pull arm above it at 770 mm.
  turn(cast,x,y,z,n,low,[
    [655,0,pitch],[655,94,pitch],[659,99,bronze],[669,99,brass,.72,true],
    [677,92,oxidized],[684,92,rust,.54,true],[738,92,bronze,.45],
    [750,92,oxidized,.54,true],[783,92,bronze],[790,96,brass,.65,true],
    [797,96,gold],[804,90,bronze],[812,76,pitch,.4,true],[819,76,enamel,.31],
    [842,111,enamel,.32],[845,119,rust,.55,true],[853,119,trim],
    [859,117,brass,.58,true],[865,113,enamel,.34],[881,113,enamel,.31,true],
    [889,115,oxidized],[894,108,brass],[892,90,pitch,.14],
    [893,62,iron,.19,true],[894,0,rust,.04],
  ])
  // The rolled copper eave shields a blackened, recessed vent.
  turn(cast,x,y,z,crown,low,[
    [1078,0,pitch],[1078,107,bronze],[1086,121,pitch,.5,true],
    [1087,129,rust],[1092,132,trim,.7,true],[1099,132,brass],
    [1106,128,oxidized,.49,true],[1111,119,enamel,.31],
    [1133,81,enamel,.28],[1149,68,enamel,.31,true],
    [1154,62,bronze],[1156,49,brass,.66,true],[1160,45,pitch],
    [1181,44,pitch,.28],[1182,60,iron,.43,true],[1187,62,brass],
    [1195,57,bronze,.66,true],[1206,33,enamel,.34],
    [1208,18,oxidized,.41,true],[1219,16,trim],[1222,0,brass],
  ])
  // Six air slots under the turned cap. The supports are
  // sunk into the cap at both ends, leaving the black recess between.
  for(let j=0;j<6;j++){
    const a=j*tau/6+.3, u=x+.049*Math.sin(a), v=z+.049*Math.cos(a)
    // Even on the smaller mesh the roof and cap close over the full
    // 55.5 mm reach of the rods. Leave off the buried ends.
    turn(cast,u,y,v,low?4:6,low,[[1153,6.5,bronze],[1186,6.5,j%2?oxidized:bronze,.45]])
  }
  for(let j=0;j<4;j++){
    const a=.84+j*tau/4, dx=Math.sin(a),dz=Math.cos(a)
    // Tapered guard rods and their crimped feet.
    turn(cast,x+.101*dx,y,z+.101*dz,low?5:7,low,[
      [886,11,bronze],[908,11,bronze],[914,6.5,trim,.75,true],
      [1059,6.5,brass,.68],[1064,11,trim,.75,true],[1086,11,bronze],
    ])
    if(!low){
      // The rolled seam of the copper cover fits between the eave
      // and the chimney and picks up the same salt as the fairleads.
      cast.brace(x+dx*.124,y+1.108,z+dz*.124,x+dx*.08,y+1.133,z+dz*.08,.004,oxidized,.44,6)
      cast.brace(x+dx*.081,y+1.132,z+dz*.081,x+dx*.063,y+1.155,z+dz*.063,.004,brass,.55,6)
    }
    // Centre the through-bolts between the compression glands. The
    // last cable turns sharper as it enters the signal pedestal.
    const offset=[0,-.061,-.25][index]+j*tau/4
    const ux=Math.sin(offset),uz=Math.cos(offset)
    for(const [h,r] of [[.116,.103],[.71,.092]]){
      const u=x+ux*r,v=z+uz*r
      // Keep the washer face and hex head. The sockets enclose both backs.
      if(!low)turn(cast,u,y+h,v,8,low,[[-12,18,pitch],[2,18,pitch,.26],[2,0,pitch,.26]],offset)
      const c=j===2?oxidized:gold
      turn(cast,u,y+h,v,6,low,[[-8,12.5,c],[10,12.5,c,.64],[10,0,c,.72]],offset)
    }
  }
  turn(cast,x,y,z,low?12:24,low,[
    [936,103,iron],[939,108,bronze],[944,108,brass],[946,103,trim],[936,103,rust],
  ])
}
