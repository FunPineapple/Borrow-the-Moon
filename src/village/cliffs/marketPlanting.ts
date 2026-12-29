import { Color } from 'three'
import type { Batch, Point } from '../batch'
import { blade, blossom, growth, spiral, sprays, stalk } from './botanics'
import { crock } from './marketCeramics'

const {sin,cos,PI}=Math,tau=2*PI
const at=(a:number,r:number,y:number):Point=>[r*sin(a),y,r*cos(a)]

/** Start tight against the boards, then fold the rubbed edge back over
 * the iron. Set each rivet on the chord between the stave ends. */
function hoop(b:Batch,n:number,y:number,half:number,lower:number,upper:number,iron:number) {
  let last=-1
  const roll=(h:number,r:number,tint:number,gain:number)=>{
    const ring:Point[]=[], shades:number[]=[]
    for(let i=0;i<n;i++){
      const a=tau*i/n
      ring.push(at(a,r,h))
      shades.push(gain*(.98+.16*sin(5*a+y*27)+.09*cos(7*a-y*21)))
    }
    last=b.ring(ring,last,tint,shades)
  }
  const foot=lower+.0013, edge=upper+(b.low?.002:.006)
  roll(y-half,foot,iron,.55)
  roll(y+half,edge,iron,1.13)
  if(b.low)return
  roll(y+half+.003,upper,0x958376,1.06)
  for(let i=1;i<n;i+=4){
    const a=(i+.5)*tau/n,s=sin(a),c=cos(a)
    const point=(x:number,h:number,d=-.0005):Point=>{
      const r=(foot+(edge-foot)*(.5+h/(2*half)))*cos(PI/n)+d
      return [s*r+c*x,y+h,c*r-s*x]
    }
    const head=point(0,0,.004), lo=point(0,-.01), hi=point(0,.01)
    const left=point(-.01,0), right=point(.01,0)
    b.tri(left,lo,head,0x735d4d,'joinery')
    b.tri(lo,right,head,0x735d4d,'joinery')
    b.tri(right,hi,head,0xa38870,'joinery')
    b.tri(hi,left,head,0xa38870,'joinery')
  }
}

/** The inn and the sailmaker each have a sawn-off cask. One has lost
 * most of its old green paint, the other still has its broad iron bands. */
function cooperage(b:Batch,inn:boolean) {
  const rnd=growth(inn?72157:2025),n=b.low?11:inn?21:16
  const oak=inn?[0xa67c5d,0x926d54,0x9f7253,0x88674f,0xae805d]:
    [0x798976,0x67827d,0x93a18c,0x968a75,0x938366]
  const end=inn?.494:.442,level=end-.048,bottom=-.012,belly=b.low?bottom:.237
  // Both hoops follow the actual flat faces, including the straight
  // staves on low. The bottom radius is the original contact circle.
  const curve=(h:number)=>.309+h*(inn?.171:.136)+.016*sin(PI*h/.5)
  const foot=curve(bottom), middle=curve(belly), rim=curve(end)
  const radius=(h:number)=>h<belly?foot+(middle-foot)*(h-bottom)/(belly-bottom)
    :middle+(rim-middle)*(h-belly)/(end-belly)
  const stave=(a:number,h:number)=>at(a,radius(h),h)
  const soil=(a:number)=>at(a,radius(level)-.026,level+.005*sin(4*a)+.003*cos(7*a))
  const cuts=Array.from({length:n},()=>({
    h:end+.013*(rnd()-.5),
    wood:new Color(oak[Math.floor(rnd()*oak.length)]).multiplyScalar(.84+.29*rnd())
  }))
  for(let i=0;i<n;i++) {
    const a=i*tau/n,e=(i+1)*tau/n,g=.0055,t=belly
    const {h,wood}=cuts[i],k=cuts[(i+1)%n].h
    const gap=b.low?0:g, p=stave(a+gap,h),q=stave(e-gap,k)
    const u=at(a,radius(h)-.026,h+.002),v=at(e,radius(k)-.026,k+.002)
    const wash=.15*sin(i*1.97), dry=1.04+.13*cos(i*2.4)
    if(!b.low) {
      b.panel(stave(a+g,bottom),stave(e-g,bottom),stave(e-g,t),stave(a+g,t),wood,
        [.36,.43,dry-wash,dry+wash],'joinery')
      b.panel(stave(a-g,bottom),stave(a+g,bottom),stave(a+g,t),stave(a-g,t),0x412d22,[.42,.46,.56,.7],'joinery')
      b.panel(stave(a-g,t),stave(a+g,t),p,stave(a-g,h),0x412d22,[.52,.51,.56,.7],'joinery')
      b.tri(stave(a-g,h),p,u,0x755742,'joinery')
    } else {
      b.tri(stave(a-g,t),stave(a+g,t),p,0x392c22,'joinery')
    }
    b.panel(stave(a+g,t),stave(e-g,t),q,p,wood,
      [b.low?.45:dry+wash,b.low?.51:dry-wash,.98-wash,.84+wash],'joinery')
    b.panel(p,q,v,u,inn?0xb98e6c:0xad9070,[dry,dry-wash,.68,.71],'joinery')
    b.panel(u,v,soil(e),soil(a),wood,[.63,.57,.24,.26],'joinery')
    b.tri(soil(a),soil(e),[.025,level+.025,-.031],i%3===1?0x4a382b:0x403328,'joinery')
  }
  const half=inn?.021:.014
  b.markMetal(()=>{
    for(const y of inn?[.09,.367]:[.074,.324]){
      hoop(b,n,y,half,radius(y-half),radius(y+half),inn?0x64594f:0x714f40)
    }
  })
}

function hellebores(b:Batch) {
  const rnd=growth(5712)
  // Fans of leathery leaflets meet at the tip of a single petiole.
  // The low outer layer overlaps the rim. Young shoots turn upwards.
  for(let i=0;i<(b.low?11:17);i++) {
    const a=i*spiral+.3*rnd(),age=.5+.49*sin(i*1.62+1.05)
    const radius=.104+.145*age+.055*rnd()
    const hub=at(a,radius,.7-.125*age+.063*rnd())
    const leaf=age<.25?0x849858:age>.85?0x65744d:[0x628052,0x56794e,0x718955][i%3]
    const base=at(a,radius*.5,.448)
    b.panel([base[0]-.008,base[1],base[2]],[base[0]+.008,base[1],base[2]],
      [hub[0]+.005,hub[1],hub[2]],[hub[0]-.005,hub[1],hub[2]],leaf,[.19,.22,.72,.68],'joinery')
    const rise=.021-.102*age+.138*(rnd()-.5)
    const spread=.35+.19*rnd(),roll=1.12*(rnd()-.5)
    for(let j=-2;j<=2;j++){
      const size=1-.107*Math.abs(j), length=(.201+.095*rnd())*size
      const overhang=Math.max(0,radius+length*cos(j*spread)-.42)
      const height=Math.max(.533-hub[1]-.54*overhang,rise+.078*(rnd()-.5)-j*roll*.095)
      const width=(.034+.02*rnd())*size
      if(b.low&&j===2)continue
      blade(b,hub,a+j*spread,length,height,.047+.03*size+.026*sin(3*a+j),
        width*(b.low?1.25:1),roll-.17*j,leaf)
    }
  }
  // The nodding flowers have five persistent sepals. A few buds remain
  // half-closed and the oldest sepals have already begun to green.
  const stems=[
    // x, height, z, radius, azimuth, inclination, depth, colour
    [-.173,.936,.194,.075,-.24,1.68,.42,0xf0c0b3],
    [.128,.844,.286,.069,.62,1.43,.59,0xdf9393],
    [.254,.999,.036,.068,.33,1.74,.48,0xe3b7a0],
    [-.303,.789,-.025,.06,-1.4,1.88,.63,0xc5b18d],
    [.018,.884,-.113,.068,-.65,1.06,.41,0xe59e9a],
    [-.011,.793,.318,.055,-.97,1.89,.71,0xe6b8ac],
    [-.145,.989,-.063,.039,-1.12,1.93,1.36,0xc78489],
    [.309,.807,.133,.062,1.39,1.59,.48,0xd8a08d],
    [.086,.968,-.223,.054,2.82,1.21,.82,0xdd958b],
    [-.259,.853,.189,.036,-1.78,1.91,1.35,0xcca283]
  ]
  for(const [i,[x,y,z,r,yaw,pitch,cup,hue]] of stems.entries()) {
    if(b.low&&i>=6)break
    const p:Point=[x,y,z]
    stalk(b,[x*.41,.449,z*.43],p,.007,y-.357,i%3?0x879559:0x906e51)
    blossom(b,'hellebore',p,r,yaw,pitch,i*1.83,cup,hue)
  }
}

function marram(b:Batch) {
  const rnd=growth(8504)
  for(let i=0;i<(b.low?27:97);i++){
    const a=spiral*i+.19*rnd(),t=Math.sqrt(rnd()),base=at(a,.23*t,.387)
    const length=.064+.207*t+.096*rnd(),rise=.631-.66*t+.211*rnd()
    const leaf=t>.81&&i%3?0xb9a471:[0x9fae85,0x8a9b68,0xa5a46d,0x91a78c][i%4]
    blade(b,base,a+.21*cos(a),length,rise,.104+.083*t,(.009+.011*rnd())*(b.low?1.48:1),rnd()-.5,leaf,'marram')
  }
  // Last year's straw is on the outside. The heads lean together but
  // turn on their stems, tapering to a few grains above the shoulders.
  const seed=growth(1179)
  for(let j=0;j<(b.low?5:11);j++){
    const a=spiral*j,x=.287*sin(a),z=.271*cos(a),h=1.08-.268*seed()
    const p:Point=[x+.042,h,z]
    stalk(b,[x*.5,.391,z*.3],p,.004,.113,0xb6a06b)
    const parts=b.low?3:7, lean=.039+.051*sin(1.23*j), length=.116+.041*cos(2.42*j)
    const edge=(k:number,side:number):Point=>{
      const t=k/parts,twist=.83*sin(a)+.33*t
      const w=(.005-.004*t+.009*sin(PI*t))*(side+.14*sin(4*k+j))
      return [p[0]+lean*t+.019*t*t+w*cos(twist),h+length*t,z+.049*cos(a)*t+w*sin(twist)]
    }
    for(let k=0;k<parts;k++){
      const g=.66+.4*k/parts
      b.panel(edge(k,-1),edge(k,1),edge(k+1,1),edge(k+1,-1),j%2?0xc8b581:0xbf9d68,[g,g*.8,g+.17,g+.3],'joinery')
    }
  }
}

function primroses(b:Batch) {
  const rnd=growth(3278)
  // Three distinct crowns in the one broad bowl. Draw the flowers from
  // the heart of each rosette, with the oldest leaves lying outwards.
  const crowns=[[.134,.09],[-.143,.043],[.023,-.147]]
  const point=(i:number,a:number,r:number,h:number):Point=>{
    const [x,z]=crowns[i%3]
    return [x+r*sin(a),h,z+r*cos(a)]
  }
  for(let i=0;i<(b.low?24:48);i++){
    const a=i*spiral+.35*rnd(),t=Math.sqrt(rnd()),r=.024+.068*t
    const color=t<.45?0x94a660:[0x7b9248,0x73934e,0x69834e,0x839250][i%4]
    blade(b,point(i,a,r,.31),a,.139+.15*rnd(),.212-.143*t,.089+.053*rnd(),
      (.035+.036*rnd())*(b.low?1.31:1),rnd()-.5,color)
  }
  const seed=growth(7335)
  for(let i=0;i<(b.low?6:13);i++){
    const a=spiral*i+.34*seed(),r=.057+.131*seed()
    const top=point(i,a,r,.692-.47*r+.097*seed())
    stalk(b,point(i,a,r*.22,.31),top,.004,.086,0x83984d)
    blossom(b,'primrose',top,.049+.022*seed(),a,.435+r*4.3,i*.45,.285,
      [0xf5d897,0xe7d7a2,0xebbe75][i%3])
  }
}

export type Site='inn'|'cart'|'door'|'yard'

export function marketPlanter(b:Batch,site:Site,x:number,y:number,z:number,size:number,yaw:number) {
  b.push(x,y,z,0)
  b.scale(size,size,size)
  const inn=site==='inn',cart=site==='cart',door=site==='door'
  b.push(0,0,0,yaw)
  if(inn||cart)cooperage(b,inn)
  else crock(b,door)
  b.pop()
  if(inn)hellebores(b)
  else if(cart)marram(b)
  else if(door)primroses(b)
  else sprays(b,false)
  b.pop()
}
