import { CatmullRomCurve3, Vector3 } from 'three'
import type { Batch, Point } from '../batch'
import { lay } from './rope'

const { PI, sin, cos }=Math
const tau=2*PI

/** Turned mahogany marker with a faded band of paint. The old eye has a
 * short lanyard bound with tarred whipping, ready for the next set. */
export function float(b:Batch,x:number,y:number,z:number,color:number){
  const low=b.low, n=low?12:21
  const cream=0xead5ad, stripe=0xd6c296, tar=0x463831
  b.push(x,y,z,x*.86)
  const rings:[number,number,number][]=[
    [0,.067,tar],[.017,.093,0xbda17d],[.044,.115,stripe],[.082,.127,cream],
    [.113,.13,color],[.171,.128,color],[.199,.126,color],[.212,.126,cream],
    [.248,.124,stripe],[.262,.122,cream],[.304,.119,color],[.352,.11,color],
    [.38,.101,color],[.411,.087,cream],[.433,.069,stripe],[.443,.05,cream],
    [.443,.034,0x7c543a],[.458,.032,tar],[.467,.026,0x94663e],
  ]
  const at=(j:number,k:number):Point=>{
    const [h,r]=rings[k],a=tau*j/n
    const w=r*(1+.011*sin(3*a+.45)+.008*sin(7*a+5*h))
    return [w*sin(a),h+.0021*sin(5*a+3*h)*(k>0?1:0),w*cos(a)]
  }
  for(let j=0;j<n;j++){
    const tint=.956+.119*sin(4.81*j+x)+.049*cos(j*7.15)
    for(let k=1;k<rings.length;k++){
      const d=tint*(k<3?.58+.16*k:1), stain=.067*sin(8*j+3*k)
      b.panel(at(j,k-1),at(j+1,k-1),at(j+1,k),at(j,k),rings[k][2],
        [d-.069,d+stain,d+.095,d+.028],'joinery')
    }
    b.tri([0,0,0],at(j+1,0),at(j,0),tar,'joinery')
    b.tri([0,.463,0],at(j,rings.length-1),at(j+1,rings.length-1),tar,'joinery')
  }
  const eye:Point[]=[],m=low?10:18
  for(let j=0;j<=m;j++){
    const t=j/m, a=(1.76*t-.88)*PI
    eye.push([.039*sin(a)*(.84+.42*cos(a)),.497+.047*cos(a),.008*cos(a)+.009*sin(a)])
  }
  lay(b,eye,.011,0x966e46,low?5:7,.49,.4,false)
  b.pop()
}

const iron=0x57504a, rust=0x8a5134, edge=0x89765d, black=0x37373b
type Section=[number,number,number,number,number]

// Distance along the iron, two radii, bend away from its backing plate,
// and bare metal peeking through the blacking. The running turns below
// follow this same measured surface right out to the ends.
const horn:Section[]=[
  [0,.047,.046,-.202,iron],[.083,.047,.044,-.205,iron],
  [.133,.044,.041,-.207,0x655a4c],[.192,.039,.037,-.212,iron],
  [.26,.035,.032,-.224,iron],[.296,.035,.031,-.231,0x625648],
  [.315,.038,.033,-.237,0x73614e],[.328,.037,.033,-.24,0x8a755c],
  [.338,.032,.029,-.241,0x6c6153],[.342,.026,.024,-.242,iron],
  [.343,.019,.017,-.242,0x443b36],
]

/** Two feet leave daylight under the horns. Revolve the casting over a
 * rounded foot and a bell, heat upsetting the ends before they taper off. */
function cleat(b:Batch) {
  const lite=b.low
  const plate=19.763, height=3.551, z=-65.73
  const n=lite?9:16
  // A section is an axial station, horizontal radius, vertical radius,
  // centreline bend and paint. The plate turns across the wall, the shaft
  // along it. Worn metal on top and salt rust at the foot share the same mesh.
  function cast(path:Section[],sides:number,along=false,round=1,y=0) {
    const bend=(v:number)=>round===1?v:Math.sign(v)*Math.abs(v)**round
    const ring=(row:Section,j:number):Point=>{
      const [p,r,h,offset]=row,angle=tau*(j+.5)/sides
      const scale=along?1+.013*sin(7*angle+p*15)+.009*cos(angle*3-p*13):1
      const u=bend(cos(angle))*r*scale,v=bend(sin(angle))*h*scale
      return along?[offset+u,y+v+.013*(p/.343)**4,p]:[-p,y+v,offset+u]
    }
    let previous=-1
    const points:Point[]=[],light:number[]=[]
    for(let i=0;i<path.length;i++){
      const row=path[i]
      for(let j=0;j<sides;j++){
        points[j]=ring(row,j)
        const rub=along&&j<sides*.5?Math.max(0,.61+.49*sin(71*row[0]+5*j)):0
        light[j]=.82+.18*sin(j*2.965+i*.834)+.119*cos(i*3.811+j*8.11)+.39*rub
      }
      previous=b.ring(points,previous,row[4],light)
    }
    for(let j=0;j<sides;j++){
      for(const k of [0,path.length-1]){
        const row=path[k]
        const center:Point=along?[row[3],y+.013,row[0]]:[-row[0],y,row[3]]
        b.tri(ring(row,k?j:j+1),ring(row,k?j+1:j),center,row[4],'joinery')
      }
    }
  }
  b.push(plate,height,z,0)
  b.markMetal(()=>{
    cast([[-.145,.264,.091,0,black],[-.041,.271,.099,0,black],
      [-.034,.271,.1,0,rust],[-.016,.264,.094,0,iron],[-.007,.261,.09,0,edge],
      [0,.254,.085,0,iron]],lite?16:28,false,.54)
    for(const hand of [-1,1]){
      const support=hand*.084
      cast([[-.003,.069,.073,support,black],[.009,.071,.074,support,rust],
        [.015,.066,.069,support,edge],[.023,.059,.063,support,iron],
        [.045,.047,.054,support,black],[.138,.039,.043,support*1.04,iron],
        [.177,.044,.048,support*1.07,edge],[.201,.045,.041,support*1.09,iron]],n)
      for(const dy of [-.041,.041]) {
        const center=hand*.201
        cast([[-.002,.032,.032,center,black],[.006,.03,.03,center,rust],
          [.011,.027,.027,center,iron]],lite?7:12,false,1,dy)
        cast([[.01,.022,.022,center,black],[.024,.021,.021,center,iron],
          [.028,.017,.017,center,edge],[.029,.014,.014,center,black]],6,false,1,dy)
      }
    }
    const one=horn.slice(1)
    const path:Section[]=one.map(([p,u,v,h,c])=>[-p,u,v,h,c] as Section).reverse()
    path.push(...horn)
    cast(path,lite?11:19,true,.84)
  })
  b.pop()
}

/** A figure of eight with the standing part under the final turn. Let
 * the line spill towards the foot of the pots, ending in a loose flake. */
function hawser(b:Batch) {
  const low=b.low
  const grips:Point[]=[
    [18.834,3.038,-65.804],[18.887,3.146,-65.756],[18.924,3.189,-65.712],
    [18.969,3.179,-65.666],[19.046,3.173,-65.617],
    [19.156,3.201,-65.648],[19.297,3.295,-65.689],
    [19.406,3.423,-65.72],[19.473,3.501,-65.729],
    [19.482,3.556,-65.671],[19.505,3.609,-65.58],
    [19.549,3.616,-65.534],[19.598,3.586,-65.521],
    [19.609,3.539,-65.535],[19.593,3.497,-65.571],[19.543,3.482,-65.617],
    [19.462,3.494,-65.679],[19.42,3.554,-65.745],[19.462,3.603,-65.817],
    [19.54,3.615,-65.906],[19.591,3.594,-65.942],[19.611,3.538,-65.95],
    [19.602,3.493,-65.912],[19.541,3.473,-65.838],[19.491,3.435,-65.766],
    [19.428,3.322,-65.614],[19.087,2.659,-65.025],
    [18.997,2.314,-64.741],[18.983,2.159,-64.621],
    [18.979,2.123,-64.552],[18.977,2.123,-64.48],
  ]
  const curve=new CatmullRomCurve3(grips.map(p=>new Vector3().fromArray(p)))
  curve.arcLengthDivisions=530
  const line:Point[]=curve.getSpacedPoints(low?99:192).map(p=>p.toArray())
  const turns=low?172:348
  for(let j=1;j<=turns;++j){
    const f=5.15*j/turns, a=tau*f, r=.316-.0486*f
    // Successive turns bear against one another. Keep their eccentricity
    // in phase so a kink in the outer wrap displaces the next one too.
    const drift=.009*sin(a*2-.07*f)+.0048*sin(a*3+.043*f)+.003*sin(a*5)
    line.push([18.661+(r+drift)*cos(a)+.013*sin(a+.04*f),
      2.122+.0016*sin(a*2.49)+.0012*sin(f*3.11),
      -64.48+.900*(r+drift)*sin(a)+.005*sin(a*3-.034*f)])
  }
  const contacts=new Map<Point,Point>()
  for(const p of line){
    const z=Math.abs(p[2]+65.73)
    if(z>=.303||p[0]<19.425||p[1]<3.44)continue
    let k=1
    while(horn[k][0]<z)k++
    const a=horn[k-1],b=horn[k],f=(z-a[0])/(b[0]-a[0])
    const mix=(i:number)=>a[i]+(b[i]-a[i])*f
    const x=19.763+mix(3),y=3.551+.013*(z/.343)**4
    const dx=p[0]-x,dy=p[1]-y,len=Math.hypot(dx,dy)
    if(len<.0001)continue
    const nx=dx/len,ny=dy/len
    const edge=1/Math.sqrt((nx/mix(1))**2+(ny/mix(2))**2)
    // Draw the eye tight to the iron. Running legs just outside the
    // contact band leave tangentially instead of kinking at a control.
    const ease=Math.max(0,Math.min(1,1-(len-edge-.019)/.020))
    if(!ease)continue
    const gap=edge+.0177-len
    p[0]+=nx*gap*ease
    p[1]+=ny*gap*ease
    contacts.set(p,[nx*ease,ny*ease,0])
  }
  lay(b,line,.021,0xb08a5b,low?6:9,low?.81:1,low?.61:.95,true,
    p=>contacts.get(p)??[0,Math.max(0,Math.min(1,(2.146-p[1])/.022)),0])
}

export function wicker(b:Batch){
  cleat(b)
  hawser(b)
  float(b,19.248,2.09,-65.031,0xac4435)
  float(b,19.487,2.09,-65.308,0x207778)
}
