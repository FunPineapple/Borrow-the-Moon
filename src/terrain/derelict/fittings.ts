import { Vector3 } from 'three'
import { enamel } from './enamel'
import { board, iron, shell, wrack, type Works } from './blocks'

const V=(x:number,y:number,z:number)=>new Vector3(x,y,z)
const tau=2*Math.PI
const rust=0x58352b

export function damagedDoor(b:Works,blue:boolean) {
  const stops=[-.565,-.42,-.25,-.146,.03,.166,.29,.447,.565]
  const crown=(x:number)=>1.59+Math.sqrt(Math.max(.002,.571**2-x*x))
  const paint=blue?[0x396379,0x315869,0x50777a,0x356474]:[0x5e6158,0x55645f,0x725e50,0x4a5659]
  const low=b.low
  // Each split follows the grain. Rise and drop are local metres. The
  // tongue starts and ends at a fraction of this particular board's width.
  const breaks=[
    [.026,.11,.64,.022],[-.039,.57,.9,.096],[-.065,.17,.46,.042],
    [.008,.28,.89,.016],[.073,.11,.37,.081],[-.027,.31,.72,.027],
    [.014,.46,.91,.043],[-.049,.15,.43,.019],
  ]
  enamel(b,blue)
  for(let i=0;i<8;i++) {
    const l=stops[i]+.003,r=stops[i+1]-.003
    const foot=i===1?.298:i===4?.156:.03+.067*b.random(),z=.115+.012*b.random()
    const [rise,u,v,drop]=breaks[blue?i:(i+3)%8]
    const heel=foot-Math.min(0,rise)
    b.piece([[l,heel],[r,heel+rise],[r,crown(r)],[l,crown(l)]],z,.106,b.pick(paint),.009,board)
    if(!low) {
      const a=l+(r-l)*u,c=l+(r-l)*v
      const left=heel+u*rise,right=heel+v*rise
      const h=Math.min(foot-.018,drop)
      // The longer splits show pale oak just behind the painted skin.
      const core=h>.06?0xb79b74:h>.03?0xa58a68:0x907759
      b.piece([[a+.003,left-h*(rise>0?1:.24)],[c-.003,right-h*(rise>0?.16:1)],
        [c,right+.026],[a,left+.026]],z+.009,.072,core,.002,board,true)
    }
  }
  // Rear braces are visible from the rescue boat. The nearer face has
  // older ironwork, a damaged staple and a loose ring with a worn heel.
  for(const h of [.426,1.521]) {
    b.block(0,h,.049,1.13,.124,.082,0x45332c,.006,0,board,true)
    b.block(-.082,h,.194,.98,.067,.038,rust,.006,.016,iron,true)
    b.pin(V(-.546,h-.098,.21),V(-.546,h+.101,.21),.038,0x423035)
    for(const x of [-.447,-.233,-.063,.11,.336]){
      b.pin(V(x,h+.006*x,.15),V(x,h+.006*x,.232),.018,0x9c6133,5)
    }
  }
  b.block(.291,.92,.186,.133,.18,.042,0x4b3127,.019,0,iron,true)
  b.pin(V(.29,.93,.15),V(.29,.93,.278),.036,rust)
  // A continuous forged hoop through the eye. The lower outside face
  // has been burnished by hands. The upper shoulder stays in shadow.
  const count=low?8:14,sides=low?4:6
  let first=0
  for(let i=0;i<count;i++){
    const a=tau*i/count+Math.PI*.5,dx=Math.cos(a),dy=Math.sin(a)
    for(let j=0;j<sides;j++){
      const t=tau*j/sides,r=.09+.018*Math.cos(t),face=Math.sin(t)
      const p=b.vertex(.29+r*dx,.835+r*dy,.252+.018*face,0x7f4d2b,.81+.17*face-.19*dy,iron)
      if(i===0&&j===0)first=p
      const next=first+((i+1)%count)*sides,k=(j+1)%sides
      b.quad(p,next+j,next+k,first+i*sides+k)
    }
  }
  if(blue){
    const pivot=b.point(.29,.925,.252)
    return {first,count:count*sides,pivot,front:b.point(.29,.925,1.252).sub(pivot).normalize()}
  }
}

export function staples(b:Works,x:number,y:number,z:number,tilt:number) {
  // A torn tie on the sea side, flared where the shank has rusted.
  const h=.082+.105*b.random()
  const a=V(x+tilt*.59,y+h,z+.033)
  const c=V(a.x-.051,y+h+.026,z+.02)
  const d=V(x-.109+tilt*.26,y+h*.93,z+.018)
  b.pin(V(x,y-.128,z),a,.021,rust)
  b.pin(a,c,.021,0x905032)
  b.pin(c,d,.021,0x895137)
  b.pin(d,V(x-.12,y-.158,z+.051),.023,rust)
}

/** Long strands hang under projecting imposts. These few clumps are caught
 * on the moulding by the flood rather than growing out of the upper wall. */
export function strand(b:Works,x:number,y:number,z:number) {
  const rng=b.random
  for(let i=0;i<(b.low?5:11);i++){
    const over=(rng()-.5)*.182, phase=rng()*tau, length=.24+.61*rng()
    const tint=b.pick([0x65411b,0x8f6531,0x513511,0x53451e,0x63511e])
    const count=b.low?7:12
    b.blade(()=>{
      for(let j=0;j<=count;j++){
        const t=j/count,angle=phase+9*t, width=.003+.017*Math.sin(Math.PI*t)
        const dx=width*Math.cos(angle*.84),dz=width*Math.sin(angle*.84)
        const middle=x+over+.034*Math.cos(angle)+t*t*over*.92
        const depth=z-.039+.104*Math.min(1,8*t)+.023*Math.sin(angle)
        const h=y-length*t
        const shade=.47+.37*Math.sin(2.7*t)
        const a=b.vertex(middle-dx,h,depth-dz,tint,shade*.58,wrack)
        b.vertex(middle,h,depth+.013,tint,shade*1.18,wrack)
        b.vertex(middle+dx,h,depth+dz,tint,shade,wrack)
        if(j){b.quad(a-3,a,a+1,a-2);b.quad(a-2,a+1,a+2,a-1)}
      }
    })
  }
}

/** Attaches to a measured jamb face. A short rosette of mussels and
 * pale acorn barnacles sits where the wash has caught the ribbon weed. */
export function colony(b:Works,x:number,y:number,z:number,size:number) {
  const rng=b.random,low=b.low
  const count=Math.floor(size*(low?9:22))
  for(let i=0;i<count;i++) {
    const a=x+(rng()-.5)*.228,h=y+(rng()-.5)*.21,w=.013+.037*rng()**2
    const tint=b.pick([0xb6a483,0xa4886b,0x313136,0x3a3639,0xd1c4a5])
    const n=5
    const first=b.vertex(a,h,z+w*.53,0x1a1719,.66,shell)
    for(let j=0;j<n;j++) {
      const t=tau*(j+.21*rng())/n
      const u=w*Math.cos(t),v=w*Math.sin(t)
      b.vertex(a+u*.91,h+v*.91,z-.062,tint,.24,shell)
      b.vertex(a+u*.63,h+v*.62,z+w*.9,tint,1,shell)
      const p=first+1+j*2,q=first+1+((j+1)%n)*2
      b.quad(p,q,q+1,p+1)
      b.tri(p+1,q+1,first)
    }
  }
  for(let j=0;j<Math.ceil(size*(low?3:7));j++) {
    const height=(.23+.35*rng())*size, offset=(rng()-.5)*.18
    const phase=tau*rng(), twist=2+7*rng()
    const tint=b.pick([0x665329,0x826727,0x403319,0x392d17,0x493817])
    const n=low?5:9
    b.blade(()=>{
      for(let k=0;k<=n;k++){
        const f=k/n
        const mid=x+offset+.037*Math.cos(f*6+phase)+f*f*.095*Math.sin(phase)
        const depth=z-.03+.077*Math.min(1,4*f)+.018*Math.cos(f*8+phase)+.07*f*f
        const width=.006+.021*Math.sin(Math.PI*f)
        const dx=Math.cos(f*twist+phase)*width,dz=Math.sin(f*twist+phase)*width
        const shade=.29+.67*Math.sin(Math.PI*f*.84)
        const p=b.vertex(mid-dx,y-.03-f*height,depth-dz,tint,shade,wrack)
        b.vertex(mid+dx,y-.03-f*height,depth+dz,tint,shade*.85,wrack)
        if(k>0) b.quad(p-2,p,p+1,p-1)
      }
    })
  }
}
