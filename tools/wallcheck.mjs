// Run node --import tsx tools/wallcheck.mjs for high detail, or add --quality=low.
import { parseArgs } from 'node:util'
import * as T from 'three'
import {createGate} from '../src/street/gate.ts'
import {createPosts} from '../src/street/posts.ts'
import {createPavers} from '../src/street/pavers.ts'
import {COURT,roadX,roadWidth,bed} from '../src/layout/index.ts'
import {Flow} from '../src/sim/flow.ts'

const { values:{ quality } }=parseArgs({options:{quality:{type:'string',default:'high'}}})
if(quality!=='high' && quality!=='low')throw Error('Choose --quality=high or --quality=low')
const scene = new T.Scene(),ctx={scene,quality,sim:{gate:0},keeper:{},controls:{reduced:true}}
const gate=createGate(ctx); createPosts(ctx,new T.MeshStandardMaterial())
createPavers(ctx,new T.MeshStandardMaterial())
const road=scene.getObjectByName('Harbor setts')
const {near,far,left,right}=COURT
const blade=scene.getObjectByName('Drop gate')
const frame=scene.getObjectByName('Fixed guides and windlass')
const masonry=scene.getObjectByName('Tide-worn court')
const posts=scene.children.find(m=>m.name.startsWith('Storm refuges'))
// Project horizontal mesh sections across each wall. Include the road prism
// on both lips only after verifying its actual simulation bed is above y.
function sections(meshes,axis,pos,half,y){
 const d=axis===0?2:0, spans=[]
 for(const mesh of meshes){
  const g=mesh.geometry,p=g.attributes.position.array,ii=g.index.array
  const off=mesh.position.toArray(),Y=y-off[1]
  for(let i=0;i<ii.length;i+=3){
   const a=ii[i]*3,b=ii[i+1]*3,c=ii[i+2]*3
   if(Math.max(p[a+1],p[b+1],p[c+1])<Y || Math.min(p[a+1],p[b+1],p[c+1])>=Y)continue
   const pts=[]
   for(const [j,k] of [[a,b],[b,c],[c,a]]){
    const u=p[j+1],v=p[k+1]
    if((u<Y)===(v<Y))continue
    const f=(Y-u)/(v-u)
    const lerp=h=>off[h]+p[j+h]+(p[k+h]-p[j+h])*f
    pts.push([lerp(axis),lerp(d)-pos])
   }
   if(pts.length!==2)continue
   const [[x,r],[z,s]]=pts
   if(Math.min(r,s)>half || Math.max(r,s)<-half)continue
   const clip=t=>Math.abs(t)<=half ? t:Math.sign(t)*half
   const ex=t=>r===s?x:x+(z-x)*(clip(t)-r)/(s-r)
   const l=ex(r),h=r===s?z:ex(s)
   spans.push([Math.min(l,h),Math.max(l,h)])
  }
 }
 return spans
}
function holes(spans,a,b){
 let x=a;const out=[]
 for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
  if(lo>x+1e-6 && x<b)out.push([x,Math.min(lo,b)])
  x=Math.max(x,hi)
 }
 if(x<b)out.push([x,b])
 return out
}
const checks=[]
for(const [name,axis,pos] of [['near',0,near],['far',0,far],['left',2,left],['right',2,right]]){
 let max=0,maxAt,uncovered=0,behindRoad=0,rawMax=0
 for(let k=0;k<85;k++){
  const y=-.55+.02*k
  const spans=sections([masonry,posts,frame,blade],axis,pos,.5,y)
  if(axis===0){
   const a=roadX(pos)-roadWidth(pos)/2,b=roadX(pos)+roadWidth(pos)/2
   for(let i=0;i<265;i++)if(bed(a+.005+i*.01,pos)<y)throw Error('sill below water')
   spans.push([a,b])
  }
  let gaps=holes(spans,axis===0?left:far,axis===0?right:near)
  for(const [a,b] of gaps)rawMax=Math.max(rawMax,b-a)
  // At the left abutment, the curved road beds into the end of the
  // mortar core. Verify that overlap on the actual rendered retaining
  // face. Keep the size of the original joint in the report as well.
  if(name==='left' && gaps.some(([a])=>a>near-.02)){
   const joined=sections([road],axis,pos,.16,y)
   const before=gaps.length
   gaps=gaps.flatMap(([a,b])=>a>near-.02?holes(joined,a,b):[[a,b]])
   if(gaps.length<before)behindRoad++
  }
  if(gaps.length)uncovered++
  for(const [a,b] of gaps)if(b-a>max){max=b-a;maxAt={y,a,b}}
 }
 checks.push({name,rows:85,rowsWithGaps:uncovered,maxGapM:max,maxAt,rowsBackedByRoad:behindRoad,beforeRoadM:rawMax})
}
const positions=[]
for(const fraction of [0,.25,.5,.75,1]){
 ctx.sim.gate=fraction;gate.reset()
 const box=new T.Box3().setFromObject(blade),expected=-.52+1.5*fraction
 positions.push({fraction,expected,actual:box.min.y,error:box.min.y-expected})
}
const y=.13
const gap=holes(sections([masonry,frame,blade],0,near,.5,y),4.6,6.3)
const measured=gap[0][1]-gap[0][0]
const flow=new Flow()
for(let i=0;i<1200;i++)flow.step(1/60,1,0)
const retained=flow.court
for(let i=0;i<1200;i++)flow.step(1/60,1,1)
const after20s=flow.court
for(let i=0;i<240*60;i++)flow.step(1/60,1,1)
const drained=flow.court
const passed=checks.every(c=>c.beforeRoadM<=.015001&&c.maxGapM<.003)&&positions.every(p=>Math.abs(p.error)<.005)&&Math.abs(measured-1.35)<.09&&Math.abs(retained-1.14)<.001&&Math.abs(drained+.52)<.001
const report={passed,quality,checks,positions,measured,hydraulicWidth:1.35,retained,after20s,drained,limitations:'Projected wall sections every 20 mm in height over 1 m slabs. The left abutment includes the actual road backing within 160 mm of the wall axis. This cannot establish watertight topology. Allowances are 15 mm for the recessed joint, 3 mm after backing, 5 mm for blade travel, 90 mm combined guide intrusion and 1 mm for water levels.'}
const out=JSON.stringify(report,null,2);console.log(out)

if(!passed)process.exitCode=1
