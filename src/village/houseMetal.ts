import { Color } from 'three'
import type { Batch, Point } from './batch'
import { rivet } from './ironwork'

const full=Math.PI*2

/** The end house has a socketed cast-iron leader. Each spigot runs
 * inside the next collar. A pair of ears ties it to the corner stones.
 * Called within the existing metal span for the gutter and hopper. */
export function housePipe(b:Batch,x:number,top:number,z:number) {
  const n=b.low?6:8, tin=0x53626a
  const gain=[1.24,.66,.83,.61,.58,.68,.73,.91]
  let previous=-1
  function turn(y:number,r:number,tint:number,offset=0,angle=0,wear=gain){
    const section:Point[]=[]
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let i=0;i<n;i++){
      const a=full*i/n+.093,t=r*Math.cos(a)
      section.push([x-r*Math.sin(a),y+t*s,z+offset+t*c])
    }
    previous=b.ring(section,previous,tint,wear)
  }
  turn(top-.113,.049,0x343742)
  const clamps=b.low?3:4
  for(let i=0;i<clamps;i++){
    const y=.524+(top-1.003)*(1-i/(clamps-1))
    turn(y+.059,.05,tin)
    // Exposed socket lips lose paint in patches. One warmer replacement
    // sits between the old grey castings. The heel retains the dark wash.
    const lip=gain.map((g,k)=>g*(.94+.39*Math.cos(2.2*k+1.75*i-.9)))
    turn(y+.046,.067,i===1?0x9e8159:0x83877b,0,0,lip)
    if(!b.low)turn(y-.028,.065,i%2?0x5b4939:0x454d4d)
    turn(y-.037,.052,0x323943)
    // The quoin projects 45 mm from the wall. Bed the iron behind
    // that edge with enough room in front for the two fixing heads.
    b.box(x,y,z-.075,.197,.071,.075,0x544944,0,0,0,'joinery')
    if(!b.low)for(const side of [-1,1])rivet(b,x+.079*side,y,z-.038,.014,.46+i*side,0xa08862)
  }
  turn(.315,.052,0x75574a)
  turn(.231,.052,0x44444d,.009,.39)
  turn(.167,.054,tin,.069,.96)
  if(!b.low)turn(.142,.054,0x433739,.115,1.12)
  turn(.137,.065,0x91664f,.125,1.12)
  turn(.13,.065,0x956c51,.14,1.12)
  turn(.13,.044,0x60483e,.14,1.12)
  turn(.179,.037,0x16181e,.041,.67)

  rainGrate(b,x,z+.184)
}

/** Both leaders turn out over the same casting. Bed the edges in the
 * notches cut in the last flag course, leaving 13 mm under each rib. */
export function rainGrate(b:Batch,x:number,front:number) {
  // The cut edges of the stone already close the sides of the channel.
  b.quad([x-.123,.003,front+.12],[x+.123,.003,front+.12],
    [x+.123,.003,front-.12],[x-.123,.003,front-.12],0x19191e,'joinery')
  function bar(u:number,v:number,w:number,d:number,edge:boolean) {
    const a=x+u-w/2,c=a+w,r=front+v+d/2,t=r-d
    const top=edge?.018:.016
    b.panel([a,.003,r],[c,.003,r],[c,top,r],[a,top,r],0x58453b,[.42,.31,.83,.95],'joinery')
    b.panel([a,top,r],[c,top,r],[c,top,t],[a,top,t],edge?0x886450:0x6c5c50,[1,.92,.73,.81],'joinery')
    if(edge){
      const side=u>0?c:a
      const p=u>0?r:t,q=u>0?t:r
      b.panel([side,.003,p],[side,.003,q],[side,top,q],[side,top,p],0x493936,[.4,.47,.89,.91],'joinery')
    }
  }
  for(const s of [-1,1]){
    bar(s*.11,0,.026,.24,true)
    bar(0,s*.111,.194,.018,false)
  }
  const count=b.low?1:2
  for(let i=-count;i<=count;i++)bar(0,.09*i/count,.2,.021,false)
}

/** Fold the gilding over the two edges of a raised casting. The centre
 * of the narrow face catches a long highlight. The return just enters
 * the enamel, leaving no open gap at a grazing angle. */
type Rib=[number,number,number,number,number]
function forge(b:Batch,cuts:Rib[],vertical=false,ends=false) {
  const profile=([u,a,c,z]:Rib)=>{
    const at=(v:number,d:number):Point=>vertical?[v,u,d]:[u,v,d]
    return [at(a,.073),at(a,z-.012),at(.42*a+.58*c,z),at(c,z-.006),at(c,.073)]
  }
  let edge=profile(cuts[0])
  const ink=[0x71543c,0xba9056,0xf2d18a,0x906c45]
  const gain=[.21,.46,1.34,.71,.28]
  for(let i=1;i<cuts.length;i++){
    const next=profile(cuts[i])
    // Tarnish pools at the intersections. Wear the exposed corners
    // back to the brass and interpolate across each continuous ridge.
    const a=cuts[i-1][4],c=cuts[i][4]
    for(let j=0;j<4;j++){
      const l=gain[j],r=gain[j+1]
      b.panel(edge[j],next[j],next[j+1],edge[j+1],ink[j],[l*a,l*c,r*c,r*a],'joinery')
    }
    edge=next
  }
  if(ends)for(const side of [0,cuts.length-1]){
    const p=profile(cuts[side])
    for(let i=1;i<4;i++)b.tri(p[0],p[i],p[i+1],0x93663a,'joinery')
  }
}

/** A ship's badge. Keep the original outline clear of the drip
 * flashing and the answering window, but seat the rim against stone. */
export function roundel(b:Batch,paint:number) {
  b.push(0,2.915,0,0)
  b.markMetal(()=>{
    const n=b.low?24:32
    const enamel=new Color(paint).multiplyScalar(.68)
    let previous=-1
    function turn(r:number,z:number,tint:number|Color,y=0,count=n,rub=1) {
      const gain:number[]=[],rim:Point[]=[]
      for(let i=0;i<count;i++){
        const a=i*full/count,u=Math.cos(a),v=Math.sin(a)
        rim.push([u*r,y+v*r,z])
        // Rain collects under the peened heads and along the lower arc.
        // Keep the open eye independent of the four fixing points.
        const stain=y===0?Math.max(0,.76-Math.abs(u*u-v*v))*(.49-.21*v):0
        gain.push(Math.max(.27,1+rub*(.18*v-.08*u+.16*Math.sin(3*a+.2)+.16*Math.cos(7*a)
          +.08*Math.cos(11*a)-stain)))
      }
      previous=b.ring(rim,previous,tint,gain)
      return rim
    }
    turn(.381,.008,0x292627)
    turn(.383,.052,0x624b3e)
    turn(.354,.072,0x586f63)
    turn(.341,.094,0xe2bc79)
    turn(.323,.076,0x494738)
    if(!b.low)turn(.311,.08,0x978764)
    const rim=turn(.301,.079,enamel,0,n,.52)
    for(let i=0;i<n;i++)b.tri(rim[i],rim[(i+1)%n],[0,0,.084],enamel,'joinery')

    // Bed each peened head into the sloping seat outside the rolled lip.
    for(const s of [-1,1])for(const t of [-1,1]){
      const a=Math.atan2(t,s)+.014*s,c=Math.cos(a),v=Math.sin(a)
      const peak:Point=[.366*c,.366*v,.078],sides=b.low?5:7
      const seat=(j:number):Point=>{
        const k=a+j*full/sides,d=.01*Math.cos(k),w=.016*Math.sin(k)
        return [(.366+d)*c-w*v,(.366+d)*v+w*c,.061-.69*d]
      }
      for(let j=0;j<sides;j++)b.tri(seat(j),seat(j+1),peak,
        seat(j)[1]>peak[1]?0xeac18a:0x946338,'joinery')
    }
    // The shank flares at the crown and neck. The stock has two
    // hammered ends and crosses the shank beneath the open eye.
    forge(b,[[-.202,-.028,.028,.115,.54],[-.033,-.019,.018,.124,1.16],[.153,-.02,.021,.108,.52]],true)
    const stock:Rib[]=[[-.136,.085,.135,.137,1.18],[-.074,.093,.128,.131,.79],
      [.071,.093,.128,.131,.61],[.136,.085,.135,.137,1.04]]
    if(b.low)stock.splice(1,2,[0,.093,.128,.131,.61])
    forge(b,stock,false,true)
    if(!b.low)rivet(b,.001,.11,.131,.011,.35,0xac773e)
    previous=-1
    const eye=b.low?10:13
    turn(.054,.074,0x68533e,.192,eye)
    if(!b.low)turn(.057,.108,0xaa8550,.192,eye)
    turn(b.low?.047:.041,.122,0xeaca89,.192,eye)
    turn(.026,.112,0x897045,.192,eye)
    turn(.026,.074,0x654637,.192,eye)
    // Curved arms share one cross-section at the foot of the shank.
    for(const s of [-1,1]){
      const arm:Rib[]=[[0,-.224,-.17,.127,.88],[s*.068,-.214,-.166,.123,1.04+.09*s],
        [s*.121,-.188,-.149,.119,1.03-.11*s],[s*.159,-.151,-.116,.118,.81],[s*.184,-.11,-.076,.122,.68]]
      if(b.low)arm.splice(3,1)
      forge(b,arm)
      const rim:Point[]=[[s*.112,-.095,.115],[s*.216,-.022,.121],
        [s*.218,-.083,.122],[s*.201,-.152,.109]]
      const ridge:Point=[s*.182,-.086,.145]
      const brass=s<0?[0xe4c582,0xad8b53,0x82704c,0xc29658]:[0xdabc78,0xc69754,0x8e704b,0xa88451]
      for(let j=0;j<4;j++){
        const p=rim[j],q=rim[(j+1)%4]
        b.tri(p,q,ridge,brass[j],'joinery')
        b.panel([p[0],p[1],.077],[q[0],q[1],.077],q,p,0x806244,[.23,.28,.83,.65],'joinery')
      }
    }
  })
  b.pop()
}
