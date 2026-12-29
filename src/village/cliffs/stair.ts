import { Color } from 'three'
import type { Batch, Point } from '../batch'

// Distance in centimetres from the left wall. The broad early steps have
// been reset with smaller stones where the porters wore through the noses.
const seams = [
  [173,287,449,529,699,800],
  [91,225,373,502,645,746],
  [147,299,427,608,793],
  [201,328,511,674,748],
  [104,256,359,443,614,784],
  [170,289,497,690],
  [84,247,361,454,622,772],
  [140,302,419,530,697],
  [192,351,558,756],
  [128,215,313,460,623,799],
  [165,258,378,536,716],
  [98,212,330,484,660,774],
]

/** Keep the original rise, run and rail sockets. The worn strip follows
 * the line from the landing to the door above it, across joints and repairs. */
export function stair(batch: Batch) {
  const { low } = batch
  const { sin, cos, exp, abs, max, min } = Math
  const palette = [0x898791,0x968878,0x747379,0x857d72,0x99978b,0x7a7076,0x78848a]
  const iron = new Color(0x57402b)
  const lime = new Color(0x9a8977)
  let seed = 19093
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223|0) >>> 0) / 4294967296
  const jitter = (r:number) => (2*random()-1)*r
  const rise = .1625, run = .344
  for (let i=0; i<seams.length; ++i) {
    const z = -69.013-i*run, t = 2.1+(i+1)*rise
    const lane = 14.86+.195*sin(i*.46)
    const drift = (x:number) => .043*sin(x*3.97+6.3*i)+.028*cos(x*13.61-i)
    // A shallow bed catches the light in the open joints on the upper flight.
    batch.box(15.45,t-.142,z-.252,8.9,.208,.30,i>6?0x847662:0x635b56,0,0,0,'lime')
    let l = 11
    let previous:Point[]|undefined
    for (let j=0; j<=seams[i].length; ++j) {
      const r = j===seams[i].length ? 19.9 : 11+seams[i][j]*.01
      const u = (l+r)*.5, w = r-l
      const newCut = (i===1&&j===3)||(i===4&&j===1)||(i===6&&j===4)
      const age = newCut ? .21 : .76+random()*.24
      const color = new Color(newCut ? 0xaba595 : palette[Math.floor(random()*palette.length)])
      const traffic = exp(-.61*(u-lane)**2)
      // Brown iron stain follows the rail. Old lower stones retain more spray
      // in their sheltered ends, new inserts still have the paler split face.
      const lee = abs(u-15.45)/4.45
      color.multiplyScalar((.92+jitter(.172)+.105*traffic-.24*lee**3)*(.97+.067*cos(3.73*u-i)))
      color.lerp(iron, max(0,lee-.69)*(.61+.45*sin(1.37*i)))
      const yaw = jitter(.016), lean = jitter(.007), offset = jitter(.008)
      const left = .037+random()*.058, right = .029+random()*.081
      const chip = (.26+.48*random())*w
      const bite = age*(.008+random()**2*.054)
      const radius = min(.22*w,.064+.126*random())
      const bend = .009+jitter(.012)
      const joint = (x:number) => .002+.006*(.5+.5*sin(x*9.1+i*4.3))**2
      const brokenL = i===4&&j===3 || i===0&&j===4 || i===8&&j===1
      const brokenR = i===2&&j===2 || i===7&&j===4 || i===1&&j===1
      const driftL = j===0?0:drift(l), driftR = j===seams[i].length?0:drift(r)
      const impact = !newCut && i<4 && j>0 && j<seams[i].length && (j+2*i)%3!==0
      const strike = w*(chip>w*.49?.24:.76)
      const extent = .036+.036*age
      const profile = (s:number) => {
        const x = l+s, along = s/w, mid = along-.5
        const worn = exp(-.61*(x-lane)**2)*age
        const end = max(0,1-min(s/left,(w-s)/right))
        const flake = max(0,1-(brokenL ? s/.243 : brokenR ? (w-s)/.19 : 1))
        const face = abs(s-chip)/radius
        const split = bite*max(0,1-face)
        const nick = age*max(0,sin(37.2*x+2.6*i)*cos(13.61*x-i)-.45)*.024
        const grain = sin(x*4.5+i*13.1)*.003+sin(x*21.4-i*2.7)*.002
        const scar = impact ? max(0,1-abs(s-strike)/extent)*age : 0
        const loss = min(.064,split+nick+.06*flake+.031*scar)
        const v = z+offset+yaw*mid+grain*1.7-bend*sin(Math.PI*along)-.014*end
        const h = t-.004+grain+lean*mid-.008*worn
        const front = v-loss-.019*worn
        const hollow = worn*(.011+.009*cos(4.78*x+1.88*i))
        const lip = h-hollow-.53*loss-.012*end-.009*flake
        const edge = (mid<0?1:-1)*(.003+.009*age+.004*sin(37.2*x)+.012*flake)*end
        const shoulder = x+edge, cheek = x+edge*.33
        const skew = driftL*(1-along)+driftR*along
        // Skew the joint in plan, carrying both adjacent sides together.
        // The vertical cheek shows through where the matching corner broke.
        const points:Point[] = [
          [x,h-.191,v-.033], [cheek,min(h-.089,lip-.058),v-.018-loss*.18],
          [cheek,lip-.045,front-.004], [cheek,lip-.025,front+.002],
          [shoulder,lip-.011,front-.003], [shoulder,lip-.004,front-.016],
          [shoulder+.21*skew,h-.002-.011*end-.014*flake-.51*hollow,v-.068-loss],
          [shoulder+.57*skew,h+.001-.005*end,z-.197], [shoulder+skew,h-.002-.008*end,z-.379],
        ]
        const nearRail = exp(-((abs(x-15.45)-3.82)**2)*7)
        const scurf = .077*sin(16.5*x+1.6*i)+.089*sin(9.43*x+4*i)
        const shade = (1+scurf)*(1-.19*end-.21*nearRail)
        const damp = min(1,nearRail*.67+end*.24+max(0,.37-i*.055)+scurf)
        const glint = .92+.16*worn+.47*flake-.61*loss+.21*scar
        const gain = [.23,.81-.19*damp,.88-.3*damp,.94+.18*flake,
          1.12*glint,1.28*glint,1.06+.16*worn,.94-.21*nearRail,.38-.13*damp]
        // Above the pale replacement stone the porters turned towards the
        // market. A long hollow runs back over the nose, fading at the bed.
        // Three old splits cross it obliquely, first on the riser and then
        // on the upper facet. Keep the rear bearings and loose corners.
        if(i>=2 && i<=6 && x>13.6 && x<17.6 && !newCut) {
          const sound=1-max(end,flake)
          const heel=(x-15.38-.48*cos(i*2.41))/.98
          const wear=max(0,1-heel*heel)*age*sound*(.85+.15*cos(8.3*x+i))
          const line=i===2?16.04:i===4?15.83:i===5?16.87:0
          const d=(x-line)*(i===4?-1:1)
          const cut=max(0,1-max(-5.9*d,2.35*d))*sound
          const splitTop=max(0,1-max(4.8*(.116-d),3.7*(d-.116)))*sound
          const drop=.018*wear+.014*cut
          const retreat=min(max(0,front-z+.067),.012*wear+.018*cut)
          points[1][1]=min(points[1][1],lip-.058-.75*drop)
          points[1][2]-=.36*retreat+.026*flake
          points[2][1]-=.75*drop; points[2][2]-=.46*retreat
          points[3][1]-=drop; points[3][2]-=.64*retreat
          points[4][1]-=.74*drop; points[4][2]-=.87*retreat
          points[5][1]-=.44*drop; points[5][2]-=retreat
          // Rise clear of the bed (38 mm down, 102 mm back) before
          // flattening into the horizontal surface of a worn slab.
          points[6][1]=max(points[5][1]+.001,t-.031,points[6][1]-.008*wear-.007*splitTop)
          points[6][2]=min(points[5][2]-.012,max(z-.098,points[6][2]-.019*wear-.017*splitTop))
          gain[2]*=1-.12*flake-.07*cut
          gain[3]*=1-.05*wear-.08*cut
          gain[4]*=1+.1*wear-.12*splitTop-.16*flake
          gain[5]*=1-.08*wear-.075*cut-.2*flake
          gain[6]*=1+.076*wear+.06*splitTop
        }
        for(let k=0;k<gain.length;k++)gain[k]*=shade
        if(low)for(const k of [4,2]){ points.splice(k,1); gain.splice(k,1) }
        return {points,gain}
      }

      // Concentrate samples where the arris breaks. The coarser flight
      // retains every large fracture, the same block boundaries and colours.
      const cuts = low
        ? [joint(l),left,w*.48,w-right,w-joint(r)]
        : [joint(l),left,w*.148,w*.28,w*.411,w*.545,w*.683,w*.81,w*.91,w-right,w-joint(r)]
      if (brokenL) cuts.push(.095,.243)
      if (brokenR) cuts.push(w-.19,w-.078)
      if (bite>.022) cuts.push(chip-radius,chip,chip+radius)
      if (impact && !low) cuts.push(strike-extent,strike,strike+extent)
      cuts.sort((a,b)=>a-b)
      const strips = cuts.filter((s,k) => !k||s-cuts[k-1]>.014).map(profile)
      // Point the joints between the matching skew cheeks. Follow the
      // lower of both broken lips, leaving the worn centre of the first
      // four steps open where the old bed has washed out.
      if(previous && (i>3 || l<13.1 || l>17.7)){
        const next=strips[0].points, last=next.length-1
        const depth=.005+.007*(.5+.5*cos(l*19+i))
        const bed=(k:number,side:number):Point=>{
          const a=previous![k],b=next[k]
          const x=side<0?a[0]-.009:b[0]+.009
          const y=min(a[1],b[1])-(k>=last-2?depth:.004)
          return [x,y,min(a[2],b[2])-(k>=last-2?.003:depth+.004)]
        }
        const profile=[0,last-5,last-3,last-2,last-1,last]
        const tone=[.21,.36,.51,.48,.46,.19]
        const mix=.74+.24*cos(11*l+1.2*i)
        for(let k=1;k<profile.length;k++){
          const a=profile[k-1],b=profile[k],u=tone[k-1]*mix,v=tone[k]*mix
          batch.panel(bed(a,-1),bed(a,1),bed(b,1),bed(b,-1),lime,[u,u,v,v],'lime')
        }
      }
      previous=strips[strips.length-1].points
      for (let k=1;k<strips.length;k++) {
        const {points:a,gain:p}=strips[k-1],{points:b,gain:q}=strips[k]
        for(let j=1;j<a.length;j++) {
          batch.panel(a[j-1],b[j-1],b[j],a[j],color,[p[j-1],q[j-1],q[j],p[j]],'lime')
        }
      }
      for (const isLeft of [true,false]) {
        const {points:p} = strips[isLeft ? 0 : strips.length-1]
        const back:Point = [p[p.length-1][0],t-.18,z-.379]
        for(let k=1;k<p.length;k++) {
          const dark = color.clone().multiplyScalar(.37+.23*k/p.length)
          batch.tri(back,p[isLeft?k-1:k],p[isLeft?k:k-1],dark,'lime')
        }
      }
      // Fill the deeper breaks with lime. A little of the repair shows
      // on the riser, then runs back into the bed under the two slabs.
      if(brokenL||brokenR||newCut) {
        const x = brokenR?r:l, side = brokenR?-1:1
        let lip:Point = [x,t-.041,z-.059]
        let end:Point = [x+side*.088,t-.013,z-.053]
        let rear:Point = [x+side*.054,t-.026,z-.128]
        let root:Point = [x-side*.015,t-.17,z-.027]
        let lower:Point = [x+side*.034,t-.146,z-.034]
        let cap=lime
        const repair=!newCut && i!==1
        if(repair) {
          // Key the pointing into the first intact strip beside the
          // fracture. Its two ends meet the riser and the worn roll.
          const cheek=strips[brokenR?strips.length-1:0].points
          const at=x+side*(brokenR?.078:.095)
          const edge=strips.reduce((a,b)=>abs(a.points[0][0]-at)<abs(b.points[0][0]-at)?a:b).points
          lower=edge[1]
          end=edge[edge.length-4]
          root=[x-side*.014,cheek[1][1]-.014,cheek[1][2]+.006]
          lip=[x-side*.014,t-.039,.5*(cheek[1][2]+end[2])]
          rear=[x+side*.037,t-.026,z-.149]
          if(i<3) {
            // The two lowest patches are worn flush. Dark stone dust
            // in the shallow return mutes the lime beneath the lamps.
            lip=[x-side*.012,min(t-.045,end[1]-.002),end[2]-.006]
            rear=[x+side*.049,min(t-.034,lip[1]+.011),z-.119]
            cap=lime.clone().lerp(color,.62).multiplyScalar(.56)
          }
        }
        if(brokenR) {
          batch.panel(lower,root,lip,end,lime,repair?[.53,.36,.53,.74]:[.43,.36,.74,.98],'lime')
          batch.tri(end,lip,rear,cap,'lime')
        } else {
          batch.panel(root,lower,end,lip,lime,repair?[.36,.53,.74,.53]:[.36,.43,.98,.74],'lime')
          batch.tri(lip,end,rear,cap,'lime')
        }
      }
      l=r
    }
  }
}
