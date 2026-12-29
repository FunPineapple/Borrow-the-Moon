import { Vector3 } from 'three'
import { plate, type Works, type Point, type Quad } from './blocks'

/** The same wired number as the net loft, two doors along. The opposite
 * door lost its plate. Only a rusty nail and a patch of better paint remain. */
export function enamel(b:Works,present:boolean) {
  const centre=present?.014:-.008
  const angle=present?.112:-.026,c=Math.cos(angle),s=Math.sin(angle)
  const point=(u:number,v:number,z:number)=>new Vector3(centre+u*c-v*s,1.799+u*s+v*c,z)
  const pin=point(-.015,.196,.202)
  b.pin(point(-.015,.196,.153),pin,.009,0x69321b)
  b.pin(point(-.015,.196,.199),point(-.015,.196,.208),.016,0x9b632d)
  if(!present)return
  // Pressed enamel, rolled copper edging, then the raised ivory figures.
  function stamp(points:Point[],back:number,front:number,tint:number){
    const n=points.length
    let start=0
    for(let j=0;j<2;j++){
      for(let i=0;i<n;i++){
        const [u,v]=points[i],p=point(u,v,j?front:back)
        const index=b.vertex(p.x,p.y,p.z,tint,j?1:.52,plate)
        if(i===0&&j===0)start=index
        if(i>1){
          if(j===0)b.tri(start,index,index-1)
          else b.tri(start+n,index-1,index)
        }
      }
    }
    for(let i=0;i<n;i++){
      const a=start+i,d=start+(i+1)%n
      b.quad(a,d,d+n,a+n)
    }
  }
  function rim(w:number,h:number,r:number,z:number,d:number,tint:number) {
    const points:Point[]=[]
    for(let i=0;i<4;i++){
      const x=i===0||i===3?w-r:r-w,y=i<2?h-r:r-h
      for(let k=0;k<=3;k++){
        const a=(i+k/3)*Math.PI*.5
        points.push([x+r*Math.cos(a),y+r*Math.sin(a)])
      }
    }
    stamp(points,z-d,z,tint)
  }
  rim(.174,.109,.031,.194,.029,0x7c4328)
  rim(.166,.099,.025,.198,.006,0x263d43)
  rim(.153,.087,.023,.202,.005,0xe4c895)
  rim(.145,.080,.02,.206,.005,0x25474e)
  const bar=(q:Quad)=>stamp(q,.204,.213,0xffe5b0)
  bar([[-.067,-.052],[-.044,-.052],[-.044,.06],[-.067,.06]])
  bar([[-.090,.029],[-.062,.039],[-.062,.06],[-.09,.044]])
  bar([[-.093,-.059],[-.019,-.059],[-.019,-.044],[-.093,-.044]])
  bar([[.047,-.058],[.071,-.058],[.071,.06],[.047,.06]])
  bar([[-.001,-.011],[.022,-.011],[.055,.055],[.048,.061]])
  bar([[-.001,-.024],[.092,-.024],[.092,-.007],[-.001,-.007]])
  bar([[.033,-.059],[.087,-.059],[.087,-.047],[.033,-.047]])
  for(const side of [-1,1]){
    const eye=point(.126*side,.062,.216)
    b.pin(point(.126*side,.062,.184),eye,.009,0x8e582c)
    b.pin(eye,pin,b.low?.005:.0035,0x80532e,5)
  }
}
