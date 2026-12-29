import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshLambertMaterial } from 'three'
import { seabed } from '../layout'
import { lattice } from '../village/cliffs/formation'

const { abs, cos, max, min, sin } = Math
const sat=(x:number)=>max(0,min(1,x))
const ease=(x:number)=>sat(x)**2*(3-2*sat(x))
const mix=(x:number,y:number,t:number)=>x+(y-x)*t

// Shoreline chainage, depth of the wave-cut platform and height at its lip.
// Leave a low pocket around the net loft and two separate tongues at the east.
const sections=[
  [-50,9,-2],[-44,5,1.8],[-39,1,1.4],[-35,1.6,2.4],[-32,3,1.1],
  [-27,.8,1.8],[-24,-.4,2.1],[-21,.2,2.35],[-18,2.2,1.15],[-16,1.7,.83],
  [-14,3,1.5],[-12,1.5,1.8],[-10,.2,1.27],[-9,.6,.85],[-8,1,.32],
  [-6,1.4,.12],[-4.6,.9,.58],[-3,.87,.76],[-2.52,1.3,.41],
  [-1.6,4,.4],[.8,5.9,.7],[1.9,5.25,1.18],[3.2,5.81,1.35],
  [4.6,7.27,.65],[6.4,6.41,1.64],[7.9,7.3,1.1],[10,11,.52],[12,15,-2],
]

function route(z:number) {
  const t=max(0,z-9.8)
  return -.87-.14*t-9.5*ease((t-.63)*.109)
}

/** One inclined bed continues under the landing. Rip it along joints
 * running obliquely out to sea, and let the two arms sink below the tide. */
export function backshore(low:boolean) {
  const grain=lattice(7194)
  const noise=(x:number,z:number)=>grain(x,z)-.5
  let seed=4807
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const p:number[]=[], ix:number[]=[], rgb:number[]=[], tags:number[]=[]
  const stone=new Color(0x71696a), soil=new Color(0x635935), track=new Color(0x78695d)
  const hue=new Color()
  function point(x:number,y:number,z:number,c:Color,shade:number,turf=0,blade=0,path=0) {
    p.push(x,y,z)
    rgb.push(c.r*shade,c.g*shade,c.b*shade)
    tags.push(Math.round(255*turf),Math.round(255*blade),Math.round(255*path))
    return p.length/3-1
  }

  // Fixed stations on the paving edges keep the ramp below the dressed
  // lip. Both quality tiers share the same topography and all major clefts.
  const rows=[-3.6,-1.85,-.83,.14,.75,1.4,2.2,2.98,3.92,4.82,5.49,6.22,
    6.92,7.58,8.48,9.28,9.8,10.69,11.8,12.68,14,15.7,17.8,20.5,24,28,35]
  const stride=rows.length
  const columns:number[]=[]
  for(let k=1;k<sections.length;k++){
    const [l]=sections[k-1], [r]=sections[k]
    const span=l< -31?1.32:l< -16?.81:l>8?.87:.43
    const steps=Math.ceil((r-l)/(span*(low?1.48:1)))
    for(let i=0;i<steps;i++)columns.push(mix(l,r,(i+(i?.38*rand()-.19:0))/steps))
  }
  columns.push(12)
  for(const x of columns) {
    const k=max(1,sections.findIndex(q=>q[0]>=x)), [a,za,ha]=sections[k-1], [b,zb,hb]=sections[k]
    const t=(x-a)/(b-a)
    const front=mix(za,zb,t), lip=mix(ha,hb,t)
    const rise=max(7.9-.41*abs(x+23),4.6-.43*abs(x+34),4.9-.28*abs(x+13),
      4.3-.32*abs(x-3),4.14-.24*abs(x+4))
    for(let j=0;j<stride;j++){
      const z0=rows[j]
      const z=z0===9.8?z0:z0+(rand()-.5)*.52*min(z0-(rows[j-1]??-6),(rows[j+1]??40)-z0)
      const arm=noise(.31*x,.24*z), hollow=noise(.122*x,.132*z)
      const joint=x-.38*z+.85*arm
      const split=.9*abs(sin(1.48*joint+.62*hollow))
      const scar=ease((.36-split)*3.5)*(.33+.26*cos(.47*z+.71*x))
      const d=z-front+1.18*arm+.64*hollow-.49*scar
      const height=lip+arm*.56+.24*noise(1.54*x,.95*z)-scar
      const back=ease((d-1.8)/10.4)
      const ridge=rise+1.37*hollow+.63*arm+.22*noise(x,.62*z)-scar*.71
      const apron=max(ease((-x-8)/3),ease((x-1)/2))
      let y=mix(-1.97,height,ease((d+1.92+apron*1.21)/(3.35+apron*1.4)))
      y=mix(y,ridge,back)
      // Two grassy saddles. The old cart track curves around the rock
      // buttress and climbs a shallow valley behind the loft.
      const distance=abs(x-route(z))
      const quay=ease((x+10.3)/1.33)*ease((2.31-x)/1.16)
      const terrace=quay*ease((z-5.6)/1.8)*(1-ease((z-10.2)/4.7))
      y=mix(y,1.707+.19*max(0,z-10)+.036*arm,terrace)
      const bend=ease((z-10)/5.1), lay=ease((z-9.38)*2.3)
      const path=ease((1.32+.4*bend-distance+.27*arm)/.77)*lay*(1-ease((z-15)/3.1))
      const grade=1.707+1.72*ease((z-9.7)/8.9)+.058*arm
      y=mix(y,grade,ease((3.57-distance)/2.64)*lay*(1-ease((z-14.1)*.26)))
      if(x>=-9 && x<=1.12 && z<9.8)y=min(y,z<7.45?1.63:1.667)
      if(x>=-2.52&&x<=.8&&z<7.42)y=min(y,1.28)
      if(x>=-8.9 && x<=-2.53 && z<2.98)y=min(y,.57+.3*z)
      if(x>1.12&&z<10.6)y=min(y,1.43+.21*(x-1.12)+.15*max(0,z-8.6))
      const flank=ease((12-x+1.57*hollow)*.17)
      y=mix(-2.2,y,ease((x+50)*.15)*flank*ease((34-z)*.11))
      const turf=ease((y-1.51)*2.26)*ease((d-1)*.52)*sat(.82+arm*1.27+scar)*(1-path)*ease((flank-.46)*2)
      hue.copy(stone).lerp(soil,turf).lerp(track,path)
      const tone=(.79+.5*arm+.32*hollow-.69*scar)*(.64+.36*ease((y+.36)*.48))
      point(x,y,z,hue,max(.14,tone),turf,0,path)
      const i=p.length/3-1
      if(!j || i<stride)continue
      const l=i-stride
      if(max(y,p[3*(l-1)+1],p[3*l+1],p[3*(i-1)+1])< -1.54)continue
      if(p[3*l]>=-8.94 && x< -2.53 && p[3*(l-1)+2]>2.9 && z<9.68)continue
      ix.push(l-1,l,i,l-1,i,i-1)
    }
  }
  const terrain=ix.length

  // Sample the exact triangle over the sloping bench. A stone on a ridge
  // needs a deeper skirt on its downhill edge. Turf blades use this surface too.
  function floor(x:number,z:number) {
    let i=1
    while(i<columns.length-1 && columns[i]<x)i++
    const u=sat((x-columns[i-1])/(columns[i]-columns[i-1]))
    let a=3*(i-1)*stride, b=a+3*stride
    while(z>mix(p[a+5],p[b+5],u)&&a<3*(i*stride-2)){a+=3;b+=3}
    const dz=z-mix(p[a+2],p[b+5],u)
    const above=dz>0, s=above?a:b
    return mix(p[a+1],p[b+4],u)+dz*(p[s+4]-p[s+1])/(p[s+5]-p[s+2])
  }

  // Roofs of in-situ blocks follow one dip. A sharp inward fold runs down
  // the seaward arris, through the bevel and out onto the crown. The smaller
  // loose pieces keep the bedding but slump and turn on the incline.
  const granite=[0x67626a,0x6e6868,0x5c5862,0x797478,0x696260,0x605d64].map(c=>new Color(c))
  const crowns:number[]=[]
  // A buried bed shades the short turf before the face emerges. Scale the
  // penumbra to the grid so a ledge between samples still darkens the soil.
  function contact(x:number,z:number,w:number,d:number,c:number,s:number){
    for(let i=0;i<columns.length;i++){
      const u=columns[i]-x
      if(abs(u)>w+d+1.8)continue
      for(let j=i*stride*3;j<(i+1)*stride*3;j+=3){
        const v=p[j+2]-z
        if(abs(v)>w+d+1.8)continue
        const a=(c*u+s*v)/(w+.38), b=(c*v-s*u)/(d+.57)
        const shade=1-.51*ease(1.27-.69*(a*a+b*b))
        rgb[j]*=shade;rgb[j+1]*=shade;rgb[j+2]*=shade
      }
    }
  }
  function plate(x:number,z:number,w:number,d:number,h:number,turn:number,y?:number,flake=false) {
    const size=max(w,d), large=!flake&&size>.86, chip=flake?size<.57:size<.32
    const c=cos(turn), s=sin(turn), color=granite[Math.floor(rand()*granite.length)]
    const buried=flake&&y===undefined&&z>7&&(x< -14||x>3)
    if(buried)contact(x,z,w,d,c,s)
    const foot=max(floor(x,z),seabed(x,z))
    const top=y??foot+h
    if(top< -1.24)return
    const pitch=flake?.16+.2*rand():large?.14+.34*rand():rand()*.76-.14
    const roll=flake?-.18+.14*rand():large?-.24+.19*rand():.84*rand()-.42
    const width=()=>.23+.64*rand()
    const rim=chip?[[-1,-.48],[-.6,.87],[.67,.68],[1,-.29],[.36,-1]]:
      [[-1,-width()],[-.92,width()],[-width(),1],[width(),.93],[.96,width()],[1,-width()],
        [width(),-.9],[-width(),-1]]
    if(large){
      const cut=rand()*.25-.16
      rim.splice(7,0,[cut+.136,-.96],[cut,-.34-.28*rand()],[cut-.098,-.93])
      if(!low)rim.splice(5,0,[.93,.14],[.44,-.03],[.95,-.175])
    }
    if(flake&&!chip&&!low)rim.splice(7,0,[.26,-.93],[.11,-.49],[0,-.99])
    const sides=rim.length, start=p.length/3
    const count=chip||low&&flake?2:large?4:3
    const lean=.17+.47*rand()
    for(const [u,v] of rim) {
      const line=w*u*(.86+.28*rand()), run=d*v*(.91+.18*rand())
      const tx=c*line-s*run, tz=c*run+s*line
      const split=(large||flake&&!chip)&&abs(u)<.72&&v>-.83&&v<0
      const shade=split?.19:.65+.31*rand()
      const cut=split?.18:.022+.053*rand()
      const cap=top+pitch*tz+roll*tx-size*cut*(flake?.74:1)
      for(let j=0;j<count;j++) {
        const crown=j===count-1, justBelow=j===count-2
        const r=!j?1.29+.32*rand():crown?.78+.14*rand():justBelow?.96+.06*rand():1.07+.19*rand()
        const slip=!j?lean:j===1&&!justBelow?lean*.47:0
        const px=x+r*tx-slip*w*.39, pz=z+r*tz-slip*d
        const bed=floor(px,pz)
        const base=min(cap-.67*h-.23*size,bed-.22*size-.14)
        let py=!j ? base : crown ? cap :
          justBelow ? cap-(.063+.092*rand())*(flake?min(w,d):size) : cap-(.22+rand()*.18)*size
        if(buried){
          // Follow the actual triangle under this corner instead of
          // cantilevering the entire cap over a steeply falling hillside.
          const lip=.55-.42*v+.25*u-.61*abs(u)
          py=bed+(!j?-.24-.23*size:lip*h-(crown?.013:.124)-.35*cut)
        }
        if(z<3&&x> -8.95&&x< -2.6)py=min(py,1.16+.12*pz)
        if(px> -2.72&&px<1.39&&pz<10.2)py=min(py,1.53)
        const light=(!j?.18:crown?1.11:justBelow?.84:.58)*shade
        point(px,py,pz,color,light*(.45+.55*ease((py-bed)*3)))
        if(crown && (large||flake)&&!buried)crowns.push(p.length-3,roll,pitch)
      }
    }
    const center=point(x,top,z,color,1)
    // Two ends of fallen beds between the track and the star ledge.
    // Dress just their exposed faces, after drawing the ordinary block
    // so the feet and every later stone retain their original placements.
    const near=y===undefined && !flake && count===3
    if(near && (x>1.9&&x<2&&z>6.4&&z<6.5 || x>3.4&&x<3.6&&z>6.75&&z<6.95)){
      brokenStone(start,center,x,z,w,color)
      return
    }
    for(let j=0;j<sides;j++) {
      const a=start+j*count,b=start+((j+1)%sides)*count
      for(let k=0;k<count-1;k++)ix.push(a+k,b+k,b+k+1,a+k,b+k+1,a+k+1)
      ix.push(a+count-1,b+count-1,center)
    }
  }

  function brokenStone(start:number,center:number,x:number,z:number,r:number,color:Color) {
    const small=x<2.5
    const raw=p.slice(start*3,center*3)
    const ring:number[][]=[]
    // Follow the primary breaks across both sides of each slab. Spend
    // most of the corners on the two broad faces above the tide line.
    const cuts=small ? [
      [0,.28,.55,.74],[0,.39,.72],[0,.24,.47,.69],[0,.56],[0],[0],[0],[0]
    ] : [
      [0,.47,.73],[0,.39],[0,.12,.245,.347,.44,.61,.72,.83],
      [0,.56],[0],[0],[0,.59],[0,.29,.53,.72]
    ]
    function corner(id:number,px:number,py:number,pz:number,gain:number) {
      const light=gain*(.45+.55*ease((py-floor(px,pz))*3))
      if(id<0)return point(px,py,pz,color,light)
      const q=id*3
      p[q]=px;p[q+1]=py;p[q+2]=pz
      rgb[q]=color.r*light;rgb[q+1]=color.g*light;rgb[q+2]=color.b*light
      return id
    }
    for(let j=0;j<8;j++){
      const a=9*j,b=(a+9)%raw.length
      for(const t of cuts[j]){
        const at=(i:number)=>mix(raw[a+i],raw[b+i],t)
        const u=at(3),h=at(4),v=at(5)
        // Follow the grain of the dipping bed. The fracture loses its
        // sharpness as it runs down the block, turning under the shoulder.
        const shoulder=(u-(small?1.78:3.27)-.38*(v-(small?6.70:7.2)))/r
        const seam=max(0,1-abs(shoulder)/(small?.2:.24))
        const side=max(0,1-abs(shoulder-.59)/.21)
        const tooth=sin(13.8*u+3.2*v)+.5*sin(8.7*v-7.1*u)
        // The seaward side retains a broader, wave-smoothed shoulder.
        // Keep the narrow joint under the tide on that side blind.
        const turn=small?ease((u-2.08)/.22):0
        const active=small?max(turn,ease((h-1.44)/.06)):.18+.82*ease((v-z+.34)/.51)
        const left=small?0:ease((2.97-u)/.31)
        const wear=active*(.107+.326*seam+.184*side-.039*tooth+.068*left+.22*turn)
        const notch=active*(.043+.214*seam+.079*side+.096*left+.024*tooth+.14*turn)
        // Join a worn nose to an older, upright breast. Near the haunch
        // the cut stops at 1.447 m, above the highest retaining stone.
        const relief=small ? min(max(0,h-1.447)+.21*turn,r*(.36+.19*side+.1*tooth)) :
          r*(.49+.067*tooth+.16*seam)
        const depth=min(.57,relief/max(.01,h-(small?raw[a+1]:at(1))))
        const foot=small?corner(t?-1:start+j*3+1,mix(u,raw[a],depth),h-relief,mix(v,raw[a+2],depth),.73-.17*seam+.076*tooth) :
          corner(-1,mix(mix(u,at(0),depth),x,.049*side+.13*seam),mix(h,at(1),depth),
            mix(mix(v,at(2),depth),z,.049*side+.13*seam),
            .83-.24*side-.26*seam+.081*tooth)
        const edge=small?h+.008-relief*(.23+.44*seam+.32*turn):h-r*(.16*wear+.63*notch)
        const shoulderId=small&&!active ? corner(-1,mix(u,at(6),.38),mix(h,at(7),.38),mix(v,at(8),.38),.79) :
          corner(small||t?-1:start+j*3+1,mix(u,x,notch),edge,mix(v,z,notch),
          .94-.32*seam-.16*side+.106*tooth)
        const crest=max(edge+.013,at(7)-r*(.52*wear+.17*notch))
        const crownId=corner(t?-1:start+j*3+2,mix(at(6),x,wear),crest,mix(at(8),z,wear),
          1.02-.19*side-.31*seam-.062*tooth)
        ring.push([start+j*3,foot,shoulderId,crownId])
      }
    }
    for(let j=0;j<ring.length;j++){
      const a=ring[j],b=ring[(j+1)%ring.length]
      if(a[0]!==b[0])ix.push(a[0],b[0],b[1])
      // Clip the old panel diagonal as well as its two sides. This
      // preserves the original two supporting planes right to the cut.
      const end=(b[0]-start+1)*3
      if(small&&a[0]!==b[0]&&p[b[1]*3+1]<raw[end+1]){
        const y=p[b[1]*3+1],origin=a[0]*3
        const t=(raw[end+1]-y)/(raw[end+1]-p[origin+1])
        const mid=corner(-1,mix(raw[end],p[origin],t),y,mix(raw[end+2],p[origin+2],t),.64)
        ix.push(a[0],b[1],mid,a[0],mid,a[1],mid,b[1],a[1])
      }else ix.push(a[0],b[1],a[1])
      for(let k=1;k<3;k++)ix.push(a[k],b[k],b[k+1],a[k],b[k+1],a[k+1])
      ix.push(a[3],b[3],center)
    }
  }

  seed=84107
  // Slabs positioned at the two corners of the terrace, and a partly
  // collapsed band below the oak deck. Keep the tenons and ledgers visible.
  for(const [x,z,w,d,top,turn] of [
    [1.98,7.82,.74,1.24,1.18,-.34],[2.67,6.95,.46,.71,.41,-.19],
    [3.73,9.52,1.61,1.22,2.21,-.21],[4.52,8.84,.73,.88,1.47,-.59],
    [5.73,8.67,1.53,1.14,1.83,-.28],[6.45,7.49,.89,.69,.91,-.39],
    [7.51,8.72,.94,1.21,1.29,-.63],[8.47,10.11,.84,1.53,.47,.67],
    [8.97,12.25,.59,2.5,1.47,-.33],[9.71,14.23,.71,1.83,1.13,-.15],
    [1.93,11.38,.74,.91,2.15,-.39],[3.75,12,1.77,.93,2.33,-.33],
    [-3.23,1.04,.63,.63,1.02,-.28],[-4.24,1.27,.7,.54,.72,-.36],
    [-5.04,1.32,.63,.73,.55,-.38],[-6.95,1.41,.77,.54,.45,-.29],
    [-8.26,.94,.73,.93,.7,-.41],[-9.41,1.17,.72,1.24,.95,-.6],
    [-10.21,2.49,1.09,1.7,2.06,-.14],[-11.71,1.76,1.04,1.08,1.58,-.28],
    [-12.55,3.91,1.68,1.42,2.58,-.41],[-13.98,4.03,1.16,1.19,1.94,-.67]
  ])plate(x,z,w,d,.62*max(w,d),turn,top)

  // The western scar reappears where the turf has slipped. The broad
  // inland shelves taper into a series of lower plates and broken skerries.
  for(let k=1;k<sections.length;k++){
    const [x,z]=sections[k]
    if(x> -14 || x< -42)continue
    seed=73821+k
    for(let i=0;i<4;i++){
      const w=.88+.23*i+rand()*.71, d=.62+rand()*.49+.24*i
      const h=.38+.13*i+rand()*.62, r=-.47+.49*rand()
      const px=x+(rand()-.53)*1.89,pz=z-1.51+i*1.97+.91*rand()
      if(i===3 && (low || k%2===0))continue
      plate(px,pz,w,d,h,r)
    }
  }

  // Remnants of the track edging where the bend turns behind the loft.
  seed=3827
  for(const [z,u,r] of [[10.76,1.38,.24],[11.28,1.57,.37],[12.85,1.47,.17],
    [13.94,1.28,.31],[14.21,1.51,.18],[15.48,1.64,.24],[12.48,-1.26,.21]]){
    const x=route(z)+u
    plate(x,z,r,.14+rand()*.15,.09+.14*rand(),-.17+.93*rand())
  }

  // Thin remnants of a seam breaking through the turf and again, a dozen
  // metres downslope, in the swash. Leave channels of open water between.
  seed=7003
  for(const [x,z,w,d,h] of [
    [-23.98,8.68,1.44,.71,.22],[-22.78,9.76,1.21,.48,.18],[-22.87,9.1,.76,.41,.14],
    [-21.1,7.8,.91,.45,.07],[-19.02,9.47,.67,.39,.12],[-18.4,9.89,1.37,.58,.19],
    [-17.75,9.45,.49,.36,.14],[-16.11,8.43,.36,.27,.07],
    [3.23,16.77,.71,.39,.08],[4.49,16.14,1.34,.59,.21],[4.11,15.71,.43,.32,.12],
    [6.99,14.16,1.08,.51,.16],[7.13,14.79,.64,.44,.17],[6.39,14.16,.37,.23,.09],
    [1.48,13.14,.38,.17,.17],[-4.18,11.97,.49,.23,.23],[-4.77,11.83,.32,.21,.25]
  ])plate(x,z,w,d,h,-.53+.68*rand(),undefined,true)
  for(const [x,z,w,d,y] of [
    [2.65,5.96,.91,.56,.32],[2.21,5.65,.48,.48,-.17],[3.59,5.69,.63,.43,-.09],
    [5.18,6.58,1.58,.77,.45],[5.71,6.11,.58,.58,.18],[6.57,5.93,.44,.38,-.23],
    [7.79,6.38,1.03,.63,.39],[7.72,5.96,.5,.39,-.38],[8.73,6.68,.71,.43,-.14],
    [9.48,9.32,.47,.85,.09],[10.18,11.3,.56,1.06,-.19],
    [-10.85,-.33,.97,.72,.36],[-11.78,-.58,.61,.31,.08],[-12.93,-.21,.48,.3,-.16],
    [-14.45,.58,.77,.52,.19],[-14.15,-.04,.58,.36,-.24],[-15.76,.05,1.03,.64,.31],
    [-17.42,-.23,.71,.49,.03],[-18.87,-.72,1.62,.68,.72],[-18.15,-.81,.87,.58,.32],
    [-17.69,-1.47,.48,.32,-.19],[-19.99,-1.82,1.65,.88,.57],[-20.25,-2.38,.89,.46,.08],
    [-21.63,-2.66,.95,.47,.39],[-22.47,-2.63,.51,.33,-.18],[-23.36,-1.91,1.31,.83,.3],
    [-26.11,-1.78,.83,.59,-.11],[-29.24,-.44,1.03,.82,-.08]
  ])plate(x,z,w,d,.37,-.58+.66*rand(),y,true)

  // Downslope fans, seeded per fall so reducing the pebble count preserves
  // the heavy blocks and the gaps of water between them.
  const falls=[[1.85,6.48],[2.72,5.45],[4.34,7.49],[6.28,6.55],[7.75,7.95],[8.73,9.3],[9.7,12.1],
    [-3.36,.64],[-4.34,.74],[-5.07,.74],[-7.17,1.13],[-8.14,.61],[-9.51,.4],[-10.44,.77],
    [-11.86,.93],[-13.47,2.13],[-15.18,1.4],[-17.95,.75],[-21,-.27],[-23.74,-.38],[-26.14,.22],
    [-29,-.1],[-34.8,1.24],[-39.71,.73]]
  for(const [x,z] of falls){
    seed=43577+Math.round(x*145)
    const quay=x> -9&&x< -2
    for(let i=0;i<(low?4:8);i++){
      const f=rand(), r=(i<3?.31+.49*rand():.053+.26*rand()**2)*(quay?.62:1)
      const a=x+.4*(rand()-.5)+(rand()-.5)*(f+1),b=z-f*(quay?.91:1.8)
      if(a<1.27+r && a> -2.47-r)continue
      plate(a,b,r,r*(.49+.44*rand()),r*(.47+.62*rand()),2.4*rand()-1.64)
    }
  }

  // Sea thrift and wind-pressed tussocks. The shadowed fan opens pale
  // at the tips. Only plant blades in the turf on the exposed shoulder.
  const straw=new Color(0x998457), heath=new Color(0x625732)
  function tuft(x:number,z:number,h:number){
    for(let j=0;j<(low?5:8);j++){
      const angle=rand()*6.28,r=h*rand()*.88
      const dx=cos(angle),dz=sin(angle)
      const px=x+dx*r,pz=z+dz*r,py=floor(px,pz)-.034
      const t=h*(1-.59*r/h)*(.69+.56*rand()), w=t*.126
      if(px> -9 && px<1.42 && pz<10.16)continue
      const l=point(px-w*dz,py,pz+w*dx,heath,.36,1,.5)
      point(px+w*dz,py,pz-w*dx,heath,.43,1,.5)
      point(px+t*(.48+.73*dx),py+t,pz+t*(.73*dz-.18),straw,.57+.51*rand(),1,1)
      ix.push(l,l+1,l+2)
    }
  }
  seed=71445
  for(let k=0;k<terrain;k+=3){
    const a=3*ix[k], b=3*ix[k+1], c=3*ix[k+2]
    if(tags[a]+tags[b]+tags[c]<391 || p[a+2]>18 || p[a]< -34)continue
    const u=rand(),v=(1-u)*rand()
    const x=p[a]*(1-u-v)+p[b]*u+p[c]*v
    const z=p[a+2]*(1-u-v)+p[b+2]*u+p[c+2]*v
    if(grain(.84*x,1.08*z)<.45||abs(x-route(z))<1.05||rand()>(low?.067:.095))continue
    tuft(x,z,.14+rand()*.19)
  }
  for(let j=0;j<(low?46:98);j++){
    const z=10.62+5.48*rand()
    const x=route(z)+(rand()>.5?1:-1)*(1.08+rand()**2*1.47)
    tuft(x,z,.16+.21*rand())
  }
  for(const [x,z] of [
    [4.3,18.66],[4.19,17.73],[5.46,16.32],[6.06,13.95],[5.1,13.7],[2.48,12.88],
    [.54,10.8],[-3.72,11.93],[-4.55,12.27],[-20.92,9.01],[-21.47,9.6],[-22.91,10.64],
    [-23.82,11.27],[-19.74,9.46],[-18.33,9.13],[-17.47,8.24],[-16.38,9.5]
  ])for(let i=0;i<(low?4:10);i++){
    const u=(rand()-.5)*.92
    tuft(x+u,z-.32*u+.6*(rand()-.5),.21+.16*rand()-.19*abs(u))
  }

  // Keep contiguous half-metre strips in the one opaque draw. Each camera,
  // including the mirror, can omit long runs wholly outside the frustum.
  const bins:number[][]=Array.from({length:144},()=>[])
  for(let i=0;i<ix.length;i+=3){
    const a=ix[i],b=ix[i+1],c=ix[i+2],x=(p[a*3]+p[b*3]+p[c*3])/3
    bins[max(0,min(143,Math.floor((x+50)*2)))].push(a,b,c)
  }
  const sorted=new Uint16Array(ix.length)
  let start=0
  for(const bin of bins){sorted.set(bin,start);start+=bin.length}
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  const color=new Uint8Array(rgb.length)
  for(let i=0;i<color.length;i++)color[i]=Math.round(255*Math.sqrt(sat(rgb[i])))
  geometry.setAttribute('color',new BufferAttribute(color,3,true))
  geometry.setAttribute('harborLamps',new BufferAttribute(new Uint8Array(tags),3,true))
  geometry.setIndex(new BufferAttribute(sorted,1))
  geometry.computeVertexNormals()
  // Keep the broad dipping plane legible against its narrow worn arris.
  const normals=geometry.getAttribute('normal').array
  for(let i=0;i<crowns.length;i+=3){
    const k=crowns[i],x=normals[k]-.85*crowns[i+1],y=normals[k+1]+.85,z=normals[k+2]-.85*crowns[i+2]
    const t=1/Math.sqrt(x*x+y*y+z*z)
    normals[k]=x*t;normals[k+1]=y*t;normals[k+2]=z*t
  }
  const normal=new Int8Array(normals.length)
  for(let i=0;i<normal.length;i++)normal[i]=Math.round(127*normals[i])
  geometry.setAttribute('normal',new BufferAttribute(normal,3,true))
  const mesh=new Mesh(geometry,new MeshLambertMaterial({vertexColors:true,side:DoubleSide}))
  mesh.name='Headland · schist'
  return mesh
}
