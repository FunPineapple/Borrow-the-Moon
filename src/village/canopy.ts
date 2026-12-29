import { Color } from 'three'
import type { Batch, Point } from './batch'
import { rivet } from './ironwork'

// The two knees carry the overhang from the jambs. Cut a cove under
// the arm, leaving the full depth of oak where it bears on the post.
function bracket(b:Batch,sign:number,paint:number) {
  const x=sign*.478, oak=0x73523e
  const wood=new Color(paint).lerp(new Color(0x66756c),.39)
  b.box(x,1.94,.204,.076,.563,.062,wood,0,0,0,'joinery')
  b.box(x,2.153,.364,.078,.064,.52,oak,.245,0,0,'joinery')
  const edge=(side:number,t:number,top:boolean):Point=>[
    x+side*.034, (top?2.114:2.067)-(top?.218:.336)*(1-t)**2,
    .228+(top?.204:.348)*t*t,
  ]
  const n=b.low?4:7
  for(let i=0;i<n;i++){
    const u=i/n,v=(i+1)/n
    for(const s of [-1,1]){
      const a=s>0?v:u,c=s>0?u:v
      b.panel(edge(s,a,false),edge(s,c,false),edge(s,c,true),edge(s,a,true),
        wood,[.74+.46*a,.74+.46*c,.38+.26*c,.38+.26*a],'joinery')
    }
    b.panel(edge(-1,u,false),edge(1,u,false),edge(1,v,false),edge(-1,v,false),
      wood,[.52,.83,1.03,.73],'joinery')
    b.quad(edge(1,u,true),edge(-1,u,true),edge(-1,v,true),edge(1,v,true),0x383531,'joinery')
  }
  // A flat strap follows the sawn cheek and is through-bolted to the
  // bearer. The peened heads sit flush on the weather side of the plate.
  b.markMetal(()=>{
    rivet(b,x,1.701,.235,.015,sign,0x9c7954)
    if(b.low)return
    b.push(x,0,0,sign*Math.PI/2)
    const strap=(t:number,w:number):Point=>{
      const p=edge(1,t,false),q=edge(1,t,true)
      return [-sign*(p[2]+(q[2]-p[2])*w),p[1]+(q[1]-p[1])*w,.035]
    }
    for(let i=0;i<n;i++){
      const a=(sign>0?i+1:i)/n,c=(sign>0?i:i+1)/n
      b.panel(strap(a,.24),strap(c,.24),strap(c,.57),strap(a,.57),
        0x6a5041,[.67,.89,1.19,1.03],'joinery')
    }
    for(const t of [.12,.81]){
      const [u,v,z]=strap(t,.4)
      rivet(b,u,v,z,.012,t,0xb0926b)
    }
    b.pop()
  })
}

// A sheet folded across the width of the hood. Use one narrow band of
// mineral staining below each outer slate and a bright, rubbed arris.
type Fold=[height:number,depth:number,gain:number]
function flashing(b:Batch,fold:Fold[],colour:number,back=false) {
  const ends=back?[-.653,-.183,.653]:[-.6545,-.503,-.439,.256,.48,.6545]
  const wash=back?[.71,.96,.72]:[.81,.68,.47,1.06,.73,.93]
  const at=(i:number,j:number):Point=>[ends[i],fold[j][0],fold[j][1]]
  for(let j=1;j<fold.length;j++)for(let i=1;i<ends.length;i++){
    const a=fold[j-1][2],c=fold[j][2],l=wash[i-1],r=wash[i]
    b.panel(at(i-1,j-1),at(i,j-1),at(i,j),at(i-1,j),colour,
      [l*a,r*a,r*c,l*c],'joinery')
  }
  if(!back)for(const i of [0,ends.length-1]){
    const cap=(j:number)=>at(i,i?fold.length-1-j:j)
    b.quad(cap(0),cap(1),cap(2),cap(3),0x4d4440,'joinery')
    b.quad(cap(3),cap(4),cap(5),cap(6),0x645752,'joinery')
    b.tri(cap(0),cap(3),cap(6),0x574c44,'joinery')
  }
}

/** The keeper's door hood. Two courses lap onto a dark boarding, with
 * a lead upstand chased into the wall and folded verges over the ends. */
export function canopy(b:Batch,paint:number,slate:number) {
  b.box(0,2.241,.323,1.265,.096,.74,0x433a38,.245,0,0,'joinery')
  for(const sign of [-1,1])bracket(b,sign,paint)
  const beds=[0x586475,0x455357,0x626a73,0x5f5a5b,0x4f5e68,0x5c575b]
  const base=new Color(slate)
  for(const row of [0,1]){
    const cut=row?[-.634,-.485,-.227,.017,.239,.492,.634]:[-.634,-.373,-.136,.116,.389,.634]
    const head=row?.047:.35, foot=row?.397:.694
    for(let i=0;i<cut.length-1;i++){
      const left=cut[i],right=cut[i+1]-.004
      const ink=new Color(beds[(i+row*3)%beds.length]).lerp(base,.37)
      const key=i*5.7+row*2.9,fall=.003*Math.sin(key)
      const chip=(row?i===4:i===1||i===3)
      const sections=chip?[0,.77,1]:[0,1]
      const point=(t:number,tail:boolean):Point=>{
        const z=tail?foot+fall+.004*(t-.5)-(t===.77?.015:0):head
        const y=row?2.332+.188*(foot-z):2.228+.25*(foot-z)
        return [left+(right-left)*t,y+.003*(t-.5)*Math.cos(key),z]
      }
      for(let j=1;j<sections.length;j++){
        const a=sections[j-1],c=sections[j]
        const p=point(a,true),q=point(c,true)
        // The lip of each upper slab rests on the lower course. Tint
        // the riven edge separately so it catches the last cool skylight.
        const lower=(v:Point):Point=>[v[0],row?2.227+.25*(.694-v[2]):2.201,v[2]-.004]
        const l=lower(p),r=lower(q)
        const wind=(i===1?.73:1)+.14*Math.sin(key)
        const u=i-row*.5
        b.course(point(a,false),p,q,point(c,false),ink,u+a,u+c,4+row,5+row,
          [.52*wind,.92*wind,1.18-.22*c+.14*Math.cos(key),.61])
        b.panel(l,r,q,p,ink,[.46,.56,1.39,1.28],'roof')
        if(!b.low){
          if(a===0)b.tri(point(a,false),l,p,0x37363a,'roof')
          if(c===1)b.tri(point(c,false),q,r,0x494854,'roof')
        }
      }
    }
  }
  b.markMetal(()=>{
    // Follow the stepped slate profile with a single turned-over verge.
    for(const s of [-1,1]){
      const points=[[.047,2.409],[.389,2.347],[.41,2.314],[.694,2.236]]
      const at=(i:number,k:number):Point=>{
        const [z,y]=points[i]
        return [s*(k===2?.612:.647),k?y:2.276-.25*z,z]
      }
      for(let i=1;i<points.length;i++){
        const a=s>0?i:i-1,c=s>0?i-1:i
        b.panel(at(a,0),at(c,0),at(c,1),at(a,1),0x6f6057,[.46,.59,.84,1.04],'joinery')
        b.panel(at(a,1),at(c,1),at(c,2),at(a,2),0x827d74,[1.26,1.07,.68,.74],'joinery')
      }
      // Turn the leading tab over the cut end of the outermost slate.
      const left=s>0?.612:-.647, right=left+.035
      const tab=[[2.201,.696],[2.224,.7],[2.228,.701],[2.236,.694]]
      for(let j=1;j<tab.length;j++){
        const [a,z]=tab[j-1],[c,d]=tab[j]
        b.panel([left,a,z],[right,a,z],[right,c,d],[left,c,d],
          j===2?0x53463c:0x837665,[.57,.76,1.18,.96],'joinery')
      }
    }
    flashing(b,[[2.374,.127,.59],[2.399,.071,1.09],[2.447,.048,.83],[2.455,.005,1.3]],0x78767a,true)
    flashing(b,[[2.12,.639,.42],[2.12,.686,.55],[2.13,.694,.88],[2.178,.694,.96],
      [2.186,.709,1.23],[2.198,.709,1.07],[2.204,.673,1.48]],0x796f63)
    for(const x of [-.478,.478]){
      rivet(b,x,2.154,.694,.014,x,0xb69768)
      if(!b.low)b.box(x,2.149,.69,.049,.062,.014,0x584d45,0,0,0,'joinery')
    }
  })
}
