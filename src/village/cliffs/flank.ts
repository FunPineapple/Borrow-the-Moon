import { Color } from 'three'
import type { Batch, Point } from '../batch'

// The first market flags and both runs of coping meet on this bed.
export const marketFront=-64.427

// The curb follows the head of the old setts. These joints are shared with
// the few plants that have taken root on the rim of the market.
export function copingJoints(left:boolean) {
  return left?[0,1.06,2.13,3.49,4.62,5.54,6.59,7.64,8.52,9.29]:
              [0,1.24,2.39,3.63,4.72,5.78,6.78,8.01,9.29]
}

/** Raised wharf, from the saw cuts in the stoop to the market table.
 * u measures distance up the flight. d measures relief from the rubble core.
 * Strip off each skin in turn and there is still a joint behind it. */
export function flank(b:Batch,left:boolean) {
  const {sin,cos,abs,max,min}=Math
  const x=left?11:19.9,sign=left?1:-1,low=b.low
  let seed=left?775:1271
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const noise=(s:number)=>s*(rnd()*2-1)
  const point=(u:number,y:number,d:number):Point=>[x+sign*d,y,-64-u]
  const panel=(p:Point,q:Point,r:Point,s:Point,c:Color,a:number,d:number,e:number,f:number)=>{
    if(left)b.panel(p,q,r,s,c,[a,d,e,f],'lime')
    else b.panel(q,p,s,r,c,[d,a,f,e],'lime')
  }
  const tri=(p:Point,q:Point,r:Point,c:Color)=>b.tri(left?p:q,left?q:p,r,c,'lime')
  const palette=[0x807671,0x91867c,0x868381,0x8e8983,0x837f7b,0x857a73,0x78727a]
  // The old returns have settled differently on either side of the slip.
  // Keep the bottom, the cap and the ends fixed. Adjacent stones share
  // both the bed and the lean of each end joint.
  const beds=[2.025,2.455,2.864,3.324,3.763]
  const face=(u:number,row:number)=>beds[row]+
    .0078*sin(u*2.9+row*7)+.0038*cos(u*7.38-row*3)+
    (row===0||row===4?0:min(1,u,9.29-u)*(.039*sin(u*1.31+sign*row*1.42)-.012))
  const lean=(u:number,row:number)=>u===0||u===9.29?0:.047*sin(u*4.36+row*2.27+sign)
  const mix=(a:number,b:number,f:number)=>a+(b-a)*f
  const band=low?[0,.76,1]:[0,.34,.78,1]
  const curve=band.map(f=>sin(Math.PI*f))
  // Set flush with the back of the damaged arrises. Pale lime remains
  // where the mason has recently pointed a handful of the looser blocks.
  b.box(x+sign*.017,2.898,-68.645,.04,1.747,9.29,0x514a46,0,0,0,'lime')
  for(let row=0;row<4;row++) {
    const stagger=row===0?.13:row===1?-.32:row===2?.29:-.18
    const n=row===2?9:10
    let l=0
    for(let i=0;i<n;i++){
      const r=i===n-1?9.29:(i+1+stagger+noise(.136))*9.29/n
      const id=i+10*row+(left?0:43)
      // The upper few steps bury the lower courses.
      if(l>5.11+(row+1)*.948)break
      const repaired=id===22||id===45||id===75||id===14
      const cleat=!left && row===3 && l<1.73&&r>1.73
      const age=repaired?.32:.74+.46*rnd()
      const relief=cleat?.089:.077+noise(.010)
      const roll=cleat?.0006:noise(.014)
      const corner=.021+rnd()*.027
      const old=palette[Math.floor(rnd()*palette.length)]
      const color=new Color(repaired?0x9d998c:old).multiplyScalar(
        (.87+noise(.138))*(row===0?.89:1))
      // Darker mineral staining collects on the lower courses.
      const bleed=.5+.5*cos(l*4.61+.84*row+sign)
      if(!repaired)color.lerp(new Color(0x67523e),(.28-.047*row)*bleed)
      const damage={edge:id%4,spot:.18+rnd()*.56,size:.094+.13*rnd(),bite:.025+.042*rnd()}
      const footL=l+lean(l,row),footR=r+lean(r,row)
      const headL=l+lean(l,row+1),headR=r+lean(r,row+1)
      const inner:Point[]=[], shade:number[]=[]
      const outer:Point[][]=[],tint:number[][]=[]
      // A series of non-concentric rings turns over the edges. Recess the
      // high spots of the arris first. The face is nearly flat between them.
      for(let e=0;e<4;e++) {
        const horizontal=e%2===0, nx=(low?5:8)-(r-l<.92?1:0), ny=low?3:4
        const m=horizontal?nx:ny
        const glint=e===2?.24:e===0?-.21:-.03
        for(let j=0;j<m;j++){
          const f0=(j+.5)/m
          const t=.5-.493*cos(Math.PI*(f0+.112*sin(j*3.7+id*4.3)/m))
          const a=e===0?t:e===1?1:e===2?1-t:0
          const k=e===0?0:e===1?t:e===2?1:1-t
          const u=mix(mix(footL,footR,a),mix(headL,headR,a),k)
          const lo=face(u,row),hi=face(u,row+1)
          const h=mix(lo,hi,k)
          const edge=horizontal?min(t,1-t):min(t,1-t)*.6
          const round=max(0,1-edge/.12)
          const fracture=e===damage.edge?
            damage.bite*max(0,1-abs(t-damage.spot)/damage.size):0
          const scale=age*(.007+.022*(.5+.5*sin(17.3*u+id*7+38*h))+.9*fracture)
          const intact=.002+age*(.003+.0029*sin(u*7.1+h*22+id))
          const back=.032+.0031*sin(13.4*u+id)
          const remote=cleat?.001:.0037
          const bumps=remote*sin(14*u+h*4+id)*sin(15*h-6*u)
          const d=relief+roll*(a-.5)+bumps
          const points:Point[]=[],tones:number[]=[]
          const grain=.084*sin(u*17+id-h*2)
          const span=mix(horizontal?hi-lo:r-l,Math.sqrt((r-l)*(hi-lo)),round)
          for(let i=0;i<band.length;i++) {
            const f=band[i]
            const margin=intact+f*f*(scale+corner*round*.56)
            // Collapse toward the body of the block. Neighboring edges
            // then stay ordered even when a chip reaches into a corner.
            const inset=min(.28,2*margin/span)
            const depth=back+(d-back)*(1-(1-f)**2)
            const wear=scale*.19*f*(1-f)+fracture*.26*f*f
            const tone=.98+glint*curve[i]+grain
            points.push(point(mix(u,(l+r)/2,inset),mix(h,(lo+hi)/2,inset),depth-wear))
            tones.push(mix(repaired?.53:.31,tone,min(1,f*1.47)))
          }
          outer.push(points)
          tint.push(tones)
          if(!low)inner.push(point(mix(u,(l+r)/2,.39),mix(h,(lo+hi)/2,.4),d+.0017))
          shade.push(.937+.037*sin(h*14.1-id))
        }
      }
      const center=point((l+r)/2,(face((l+r)/2,row)+face((l+r)/2,row+1))/2,relief+.0028)
      for(let j=0;j<outer.length;j++){
        const k=(j+1)%outer.length
        const a=outer[j],v=outer[k],z=tint[j],w=tint[k]
        const end=a.length-1
        for(let s=0;s<end;s++){
          panel(a[s],v[s],v[s+1],a[s+1],color,z[s],w[s],w[s+1],z[s+1])
        }
        if(!low)panel(a[end],v[end],inner[k],inner[j],color,z[end],w[end],shade[k],shade[j])
        tri(low?a[end]:inner[j],low?v[end]:inner[k],center,color.clone().multiplyScalar(shade[j]))
      }
      if(repaired||id===33){
        const lime=new Color(0xa09480)
        const tip=(k:number,side:number)=>{
          const u=mix(footL,footR,k/6)
          const rise=sin(k*Math.PI/6)*(.78+.21*cos(u*19.4))
          return point(u,face(u,row)+side*(.01+.026*rise),.041+.022*rise-.002*side)
        }
        for(let k=0;k<6;k++)panel(tip(k,-1),tip(k+1,-1),tip(k+1,1),tip(k,1),lime,.91,.88,.74,.71)
      }
      l=r
    }
  }
  // The market flags end in a narrow runnel against the raised coping.
  // Set one rib at the turn so neither tier leaves a notch behind the cap.
  b.box(x+sign*.059,3.8965,-68.645,.124,.294,9.29,0x5e554e,0,0,0,'lime')
  const joints=copingJoints(left)
  for(let i=1;i<joints.length;i++){
    const l=joints[i-1],r=joints[i]
    const color=new Color(i===3?0x8e8278:i%3?0xa69d91:0x92887d)
      .multiplyScalar(.85+noise(.084))
    const crest=4.068+noise(.004)
    const out=.178+noise(.012), roll=noise(.007)
    const parts=low?7:12
    const turn=-64-marketFront, corner=i===1?Math.round(parts*.41):-1
    const ribs:Point[][]=[],shades:number[][]=[]
    const scar=.23+.51*rnd(), wear=.008+.021*rnd(),lean=noise(.004)
    for(let j=0;j<=parts;j++){
      const t=j/parts
      const u=j===corner?turn:mix(l+.004,r-.004,.5-.5*cos(Math.PI*t))
      const end=max(0,1-min(u-l,r-u)/.048)
      const chip=wear*max(0,1-abs(t-scar)/.145)
      const front=out+roll*(t-.5)+.0031*cos(14*u+i)-.013*end
      const h=crest+lean*(t-.5)+.0022*sin(13*u)-.013*end
      const bottom=face(u,4)+.007+.0025*cos(17*u)
      const back=u<turn?.009:-.22
      const points:[number,number,number][]=[
        [.047,bottom,.31],[front-.021,bottom,.48],[front-.005,bottom+.013,.69],
        [front,bottom+.034,.96],[front+.002,h-.065,.94],
        [front-chip*.32,h-.034-chip,.98],[front-.005-chip*.8,h-.017-chip*.47,1.13],
        [front-.017-chip,h-.005-chip*.21,1.22],[front-.038-chip,h,1.03],
        [front-.106,h+.001,.93],[back+.018,h-.002,.82],[back,h-.013,.58],[back,4.018,.36]
      ]
      if(low){points.splice(9,1);points.splice(5,1);points.splice(2,1)}
      ribs.push(points.map(([d,y])=>point(u,y,d)))
      shades.push(points.map(p=>p[2]*(1-.35*end)))
    }
    for(let j=0;j<parts;j++){
      const a=ribs[j],d=ribs[j+1],z=shades[j],v=shades[j+1]
      for(let k=1;k<a.length;k++)panel(a[k-1],d[k-1],d[k],a[k],color,z[k-1],v[k-1],v[k],z[k])
    }
    const dark=color.clone().multiplyScalar(.47)
    for(const j of [0,parts]){
      const a=ribs[j], p=point(a[0][2]*-1-64,3.959,.025)
      for(let k=0;k<a.length;k++){
        const n=(k+1)%a.length
        tri(j===0?a[k]:a[n],j===0?a[n]:a[k],p,dark)
      }
    }
  }
}
