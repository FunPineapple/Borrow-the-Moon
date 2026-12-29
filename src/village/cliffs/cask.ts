import type { Batch, Point } from '../batch'

const {sin,cos,PI}=Math, tau=2*PI
const hoopY=[2.185,2.416,2.737,2.957]
const oak=[0x916950,0x7d5943,0x89624b,0x936e53,0x85624d,0x986d51,0x81614f]
const vertex=(a:number,y:number,r:number):Point=>[sin(a)*r,y,cos(a)*r]
const radius=(y:number)=>{
  const t=(y-2.098)/.95
  return .279+.228*t*(1-t)
}
type Sample=[Point,number]
function strip(b:Batch,left:Sample[],right:Sample[],colors:number[]){
  for(let i=0;i<left.length-1;i++){
    const [a,u]=left[i],[c,v]=right[i],[d,w]=right[i+1],[e,t]=left[i+1]
    b.panel(a,c,d,e,colors[i],[u,v,w,t],'joinery')
  }
}

// Hoop shadows darken the tannin in the oak. Each stave has a separate
// grain, a slightly crowned face and two worn arrises meeting in a check.
// Turn the same face over the chime and down to the head inside its croze.
function staves(b:Batch){
  const count=20
  const heights=[2.091]
  for(let i=0;i<hoopY.length;i++){
    const h=hoopY[i]
    if(b.low){
      if(i>0)heights.push((h+hoopY[i-1])*.5)
      heights.push(h-.026,h+.026)
    }else{
      heights.push(h-.053,h-.024,h+.024,h+.053)
      if(i===1)heights.push(2.575)
    }
  }
  heights.push(3.041)
  const edge=(i:number)=>tau/count*(i+.14+.067*sin(7*tau*i/count))
  const bottom:Point=[0,heights[0],0]
  for(let i=0;i<count;i++){
    const wood=oak[(i*3+Math.floor(i/4))%oak.length]
    const split=.46+.132*sin(i*3.52)
    const widths=b.low?[0,.043,split,.961,1]:[0,.037,split*.55,split-.018,split+.008,split*.61+.36,.966,1]
    const colors=heights.slice(1).map(()=>wood)
    colors.push(0x9f7958)
    if(!b.low)colors.push(0xa47d5f,0x866348,0x997357)
    colors.push(0xa47a58,0x90684b,0x65412f)
    const column=(u:number):Sample[]=>{
      const joint=u===0||u===1
      const turn=edge(i)*(1-u)+edge(i+1)*u
      const phase=i*38.73+u*15.23
      const grain=.98+.16*sin(phase)+.11*cos(phase*4.3)
      const row=heights.map((h):Sample=>{
        const seam=joint?-.0042:.00079*sin(i*2.68)+.00061*sin(PI*u)
        const water=Math.max(0,1-(h-2.091)/(.15+.064*sin(phase)))
        const band=hoopY.some(y=>Math.abs(y-h)<.028)
        const shade=band?(b.low?.675:.475):1
        const drift=joint?0:.007*sin(h*8.7+i+u*2.13)*sin(PI*u)
        const aged=grain+.096*sin(phase*1.4+h*21.42)+.082*sin(phase*2.1-h*8.4)
        const gain=(joint?.145:aged)*shade*(1-.66*water)
        return [vertex(turn+drift,h,radius(h)+seam),gain]
      })
      // The growth rings curve across the narrow saw cut. Recess the end
      // of each joint as well as its sides, leaving a closed V-shaped seam.
      const y=joint?3.045:3.048+.0011*sin(7.04*i)+.00036*sin(phase*1.6)
      const lift=joint?.194:grain
      const curl=joint?0:.0032*sin(i+u*3.15)
      row.push([vertex(turn,y-.001,.273),lift])
      if(!b.low)row.push(
        [vertex(turn,y,.267+curl),lift*.91],
        [vertex(turn,y-.00012,.264+curl),lift*.69],
        [vertex(turn,y,.258+curl),lift*1.07])
      row.push([vertex(turn,y,.249),lift*.87],[vertex(turn,y-.003,.246),lift*.89],
        [vertex(turn,3.022,.246),lift*.24])
      return row
    }
    let left=column(0)
    for(let k=1;k<widths.length;k++){
      const right=column(widths[k])
      // A few boards opened up at one end as they dried. The narrow
      // fissure runs across the end grain and stops under the next hoop.
      const crack=k===4&&!b.low
      const shade=crack?colors.map((c,j)=>{
        if(i%5===4&&j>=heights.length-3)return 0x4c3022
        if(i%4===2&&j<=4+i%3)return 0x4a332a
        if((i===5||i===0)&&j>=6&&j<=8)return 0x604432
        return c
      }):colors
      strip(b,left,right,shade)
      b.tri(right[0][0],left[0][0],bottom,0x39291f,'joinery')
      left=right
    }
  }
}

// Six separate head boards run with the atlas grain. Their chamfered
// seams fall below the bearing plane of the hand lamp at y = 3.030.
function head(b:Batch){
  const cuts=[-.249,-.171,-.082,.004,.081,.168,.249]
  const n=b.low?6:12
  for(let i=0;i<cuts.length-1;i++){
    const x0=cuts[i],x1=cuts[i+1]
    const wood=[0x816145,0x936e50,0x836048,0x906948,0x825d41,0x906f51][i]
    const colors=Array(n).fill(wood)
    const column=(u:number):Sample[]=>{
      const joint=u===0||u===1
      const x=x0*(1-u)+x1*u
      const length=Math.sqrt(.252**2-x*x)
      return Array.from({length:n+1},(_,k):Sample=>{
        const z=length*(1-2*k/n),r=Math.hypot(x,z)
        const rim=Math.min(1,Math.max(.22,(.247-r)*23))
        const base=Math.min(1,Math.max(.23,(Math.hypot(x-.015,z)-.109)*24))
        const grain=joint?.14:.97+.16*sin(i*65+u*10+z*8)+.097*sin(k*2.6+i*6+u*4.87)
        return [[x,joint?3.026:3.03,z],rim*base*grain]
      })
    }
    let left=column(0)
    for(const u of b.low?[.036,.50,.964,1]:[.034,.204,.32,.353,.58,.79,.966,1]){
      const right=column(u)
      strip(b,left,right,colors)
      left=right
    }
  }
}

// Each rolled hoop follows the changing slope of the bilge. The softened
// edges catch light separately from the pitted and blackened outer face.
function hoops(b:Batch){
  const n=b.low?40:64
  for(let i=0;i<hoopY.length;i++){
    const h=hoopY[i],joint=[1.109,1.354,1.53,1.23][i]
    function surface(a:number,t:number,r:number){
      const y=h+.0011*sin(a*3+i)+t
      return vertex(a,y,radius(y)+r)
    }
    const profile=b.low?
      [[-.022,-.005,.32],[-.022,.006,.57],[-.016,.009,.8],[.018,.009,1.1],[.022,-.004,.83]]:
      [[-.022,-.005,.29],[-.022,.006,.56],[-.018,.009,.72],[.003,.009,.88],
        [.019,.009,1.11],[.022,.005,1.24],[.022,-.005,.77]]
    const colors=b.low?[0x2b2929,0x4c4a46,0x39393b,0x605e59]:
      [0x2a2726,0x444444,0x383635,0x3b3d41,0x626260,0x454342]
    const column=(a:number):Sample[]=>profile.map(([t,r,g],k)=>{
      const scale=.96+.26*sin(a*37+i*2+k*4)+.24*cos(a*9-i*3)+.213*sin(a*21+k*3)
      const d=.00051*cos(a*19+i*3+k*7)
      const nick=.0011*sin(a*31+3.16*i+5.1*k)
      return [surface(a,t+nick,r+d),g*scale]
    })
    let p=column(joint)
    for(let k=1;k<=n;k++){
      const a=joint+tau*k/n,q=column(a)
      const rust=sin(a*8+i*5)+.71*cos(a*19+i)
      const tint=rust>.7?colors.map((c,j)=>j===2?0x553a2b:j===1?0x422f29:c):colors
      strip(b,p,q,tint)
      p=q
    }

    // A double-thickness lap with clipped corners, secured by two peened
    // rivets through the strap. Sink the return into the hoop at each end.
    const lap=(s:number):Sample[]=>{
      const a=joint+s/radius(h)
      const y=Math.abs(s)>.036?.015:.021
      const d=Math.abs(s)>.044?.005:.014
      return [[surface(a,-y,.004),.39],[surface(a,-y+.001,d),.74],
        [surface(a,y-.002,d),1.07],[surface(a,y,.004),1.25]]
    }
    p=lap(-.046)
    for(const s of [-.043,-.035,0,.035,.043,.046]){
      const q=lap(s)
      strip(b,p,q,[0x373538,0x525051,0x706861])
      p=q
    }
    for(const sign of [-1,1]){
      const a=joint+sign*.023/radius(h)
      const sides=b.low?6:10
      const cap=(angle:number,r:number,d:number)=>surface(a+r*cos(angle)/radius(h),r*sin(angle),d)
      const crown=surface(a,0,.0215)
      for(let j=0;j<sides;j++){
        const a0=tau*j/sides,a1=tau*(j+1)/sides
        const u=cap(a0,.007,.0195),v=cap(a1,.007,.0195)
        b.quad(cap(a0,.011,.012),cap(a1,.011,.012),v,u,0x605753,'joinery')
        b.tri(u,v,crown,0x78746b,'joinery')
      }
    }
  }
}

/** One hand-bound salt fish cask on the landing, aligned to the net
 * and the lamp foot. All faces stay in the existing joinery batch. */
export function cask(b:Batch){
  b.push(11.70,0,-66.98,0)
  staves(b)
  head(b)
  b.markMetal(()=>hoops(b))
  b.pop()
}
