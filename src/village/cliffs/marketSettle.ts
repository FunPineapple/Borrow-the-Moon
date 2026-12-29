import type { Batch, Point } from '../batch'

/** Slatted oak settle outside the inn. Worn ends, a hollow in the seat,
 * and blacksmith's arms return to the back stays. */
export function oakSettle(b:Batch) {
  b.push(23.5,4.063,-74.4,.31)
  const {sin,cos,PI}=Math, tau=2*PI, low=b.low, iron=0x474346, scale=0x77543e
  const lean=.018/.137
  for(let i=0;i<8;i++) {
    const slat=i>=4, k=i%4
    const y=slat?.638+k*.137:.48+(.0047*(k-1.3)**2)
    const z=slat?-.279-k*.018:-.23+k*.145
    const tint=slat?[0x715140,0x745746,0x765743,0x86644d][k]:[0x88614a,0x845b40,0x78543d,0x886145][k]
    const thickness=slat?.025:.027, half=slat?.055:.067
    const profile=[[-half+.008,-thickness],[half-.008,-thickness],[half,-thickness+.008],
      [half,thickness-.008],[half-.008,thickness],[-half+.008,thickness],
      [-half,thickness-.008],[-half,-thickness+.008]]
    // Turning a plank up for the back puts its front face towards the
    // quay. Carry the same pitch through its bolts and both back stays.
    const wood=(x:number,v:number,u:number):Point=>slat
      ?[x,y-v+lean*u,z+u+lean*v]:[x,y+u+.07*v*(k-1),z+v]
    const board=(s:number,ease:boolean)=>{
      const end=s*(1.041+.011*sin(i*s)+(ease?.009:0))
      return profile.map(([v,u])=>wood(end,ease?v*.9:v,ease?u*.78:u))
    }
    const left=board(-1,false), right=board(1,false)
    for(let j=0;j<8;j++){
      const p=(j+1)%8, rub=j===3||j===5
      const a=.92+.1*sin(i+1.9*j), c=1+.08*cos(3*i-j)
      b.panel(left[j],right[j],right[p],left[p],rub?0xb18560:tint,
        [a*.89,c*.96,c*1.08,a*1.05],'joinery')
    }
    for(const s of [-1,1]){
      const shoulder=s<0?left:right, end=low?shoulder:board(s,true)
      if(!low)for(let j=0;j<8;j++){
        const p=(j+s+8)%8
        b.panel(shoulder[j],end[j],end[p],shoulder[p],j%3?tint:0xb38865,
          [.96,.76,.86,1.08],'joinery')
      }
      if(s>0)end.reverse()
      for(let j=1;j<7;j+=2)b.quad(end[0],end[j],end[j+1],end[j+2],
        j===3?0x75523a:0x684832,'joinery')
      // The foot and return of each arm cover the front and back bolts.
      if(!low&&i!==3&&i!==4)b.markMetal(()=>{
        const head=(a:number)=>wood(s*.84+.014*sin(a),.014*cos(a),thickness)
        const top=wood(s*.84,0,thickness+.006)
        for(let j=0;j<8;j++)b.tri(head(tau*j/8),head(tau*(j+1)/8),top,0xb28d64,'joinery')
      })
    }
  }
  b.markMetal(()=>{
    const legs=low?[[-.012,.059,scale],[.049,.036,iron],[.419,.035,iron]]:[
      [-.012,.059,scale],[.019,.058,scale],[.036,.054,0x856951],
      [.057,.032,iron],[.106,.028,iron],[.343,.03,iron],[.419,.038,scale]
    ]
    for(const x of [-.84,.84]){
      const rim:Point[]=[], gain:number[]=[]
      for(const foot of [-.217,.184]){
        let prev=-1
        const sides=low?6:8
        for(const [h,r,tint] of legs){
          const z=foot*(1-.38*Math.max(0,h-.049))
          for(let j=0;j<sides;j++){
            const a=tau*j/sides
            rim[j]=[x+r*sin(a),h,z+r*cos(a)]
            gain[j]=(.94+.17*cos(a+1.6*x))*(h<0?.49:h>.4?.68:1)
          }
          prev=b.ring(rim,prev,tint,gain)
        }
      }
      // A short heel clears the back edge of the seat before the stay
      // takes the pitch of the back. Its foot beds in the curved rail.
      const face=(y:number)=>-.279-lean*(y-.638)-.023
      const stay=[[-.326,.417,.024],[face(.579)-.03,.579,.03],[face(1.092)-.03,1.092,.03]]
      let last=-1
      rim.length=4
      for(const [z,y,r] of stay){
        rim[0]=[x-.034,y,z+r]
        rim[1]=[x+.034,y,z+r]
        rim[2]=[x+.034,y,z-r]
        rim[3]=[x-.034,y,z-r]
        last=b.ring(rim,last,iron,[.82,.98,1.12,.91])
      }
      b.quad(rim[0],rim[1],rim[2],rim[3],scale,'joinery')
      last=-1
      for(const [z,y] of [[-.355,.468],[-.08,.455],[.065,.457],[.263,.477]]){
        rim[0]=[x-.041,y,z]
        rim[1]=[x-.041,y-.069,z]
        rim[2]=[x+.041,y-.069,z]
        rim[3]=[x+.041,y,z]
        if(last<0)b.quad(rim[3],rim[2],rim[1],rim[0],iron,'joinery')
        last=b.ring(rim,last,iron,[.71,1.11,.98,.69])
      }
      b.quad(rim[0],rim[1],rim[2],rim[3],scale,'joinery')
      if(!low){
        // A shallow cast arch braces each pair of legs under the rail.
        last=-1
        for(let j=0;j<=6;j++){
          const a=PI*j/6
          for(let k=0;k<5;k++){
            const t=tau*k/5, v=.018*cos(t)
            rim[k]=[x+.015*sin(t),.18+(.224+v)*sin(a),-.016+(.19+v)*cos(a)]
          }
          last=b.ring(rim,last,iron,[.63,.95,1.21,1.08,.81])
        }
      }

      // Worn bronze sockets meet the seat and lowest slat. The arm
      // rounds over from the socket, widening where the hand rests.
      const bend=low?6:11, sides=low?4:6
      last=-1
      for(let j=0;j<=bend;j++){
        const a=.84*PI*j/bend, crown=sin(a)
        for(let k=0;k<sides;k++){
          const t=tau*(k+.5)/sides, v=.023*cos(t)
          rim[k]=[x+(.025+.009*crown)*sin(t),.536+(.201+v)*crown,-.042+(.267+v)*cos(a)]
          gain[k]=.91+.27*cos(t)*crown+.08*sin(a*4+3*x)
        }
        last=b.ring(rim,last,crown>.79?0x76604f:iron,gain)
      }
      b.cyl(x,.534,.225,.028,.039,.047,0x926e48,8,0,0,0,'joinery')
      if(!low)b.cyl(x,.638,-.25,.034,.042,.025,0x94724d,8,PI/2-.13,0,0,'joinery')
    }
  })
  b.pop()
}
