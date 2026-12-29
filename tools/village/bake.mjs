/** Rebuild with node tools/village/bake.mjs. Each pixel spans about 8 mm.
 * Red contains stone relief, green contains warm mineral tone, blue contains
 * seamless multiscale grit shared by the plaster, slate and wood materials. */
import { saveSurface } from '../surface.mjs'

const N=512
let state=45389
const rand=()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296
const noise=Float64Array.from({length:N*N},()=>rand()-.5)
const smooth=t=>t*t*(3-2*t)
const clamp=t=>Math.min(1,Math.max(0,t))
function grain(x,y,p,q=p) {
  x*=p/N
  y*=q/N
  const u=Math.floor(x), v=Math.floor(y), a=smooth(x-u), b=smooth(y-v)
  const read=(i,j)=>noise[(i&(p-1))+N*(j&(q-1))]
  return (1-b)*(read(u,v)*(1-a)+read(u+1,v)*a)+b*(read(u,v+1)*(1-a)+read(u+1,v+1)*a)
}
// Amounts are measured along one tile and wrap on both axes.
function partition(count,size,origin,variation) {
  const boundaries=[origin]
  for(let i=1;i<count;i++)boundaries.push(origin+(i+variation*(rand()-.5))*size/count)
  boundaries.push(origin+size)
  return boundaries
}
function section(stops,x) {
  const u=x-N*Math.floor((x-stops[0])/N)
  let i=1
  while(stops[i]<u)i++
  return [i-1,u-stops[i-1],stops[i]-u]
}
const beds=partition(17,N,0,.67)
const course=beds.slice(1).map((y,i)=>{
  const joints=partition(8+Math.round(rand()*5),N,rand()*70,1.02)
  return { joints, blocks:joints.slice(1).map(()=>({
    split:y-beds[i]>26&&rand()<.21, tone:rand(), heal:rand()*.9,
    radius:1.4+rand()*3.8, shear:(rand()-.5)*.24,
  })) }
})
const data=Buffer.alloc(N*N*4)
for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const a=grain(x,y,8),b=grain(x,y,16),c=grain(x,y,32),d=grain(x,y,64),e=grain(x,y,128),f=grain(x,y,256),g=grain(x,y,512)
  const grit=.54+.319*a+.26*b+.262*c+.24*d+.187*e+.178*f+.163*g
  const Y=y+3.7*b+2.31*d+1.6*e+1.3*f+.83*g
  const [j,lo,hi]=section(beds,Y)
  const row=course[j]
  const X=x+5*a+2.7*grain(x+91,y,32)+2*grain(x,y+114,128)+g
  const [i,l,r]=section(row.joints,X)
  const block=row.blocks[i]
  // A few tall courses contain two thinner repairs. Rounded arrises become
  // increasingly ragged toward the joint.
  const joint=block.split?Math.min(lo,hi,Math.abs(lo-hi+block.shear*(l-r))*.5):Math.min(lo,hi)
  const edge=Math.min(l,r),q=block.radius
  const dist=Math.min(edge,joint,q-Math.hypot(Math.max(0,q-edge),Math.max(0,q-joint)))
  const rise=smooth(clamp((dist-.32+g*.72+f*.43)/3.28))
  const gritPit=smooth(clamp((.291-grit)*6))
  const mortar=.19+.12*d+.18*f+.21*g
  const face=.64+.087*block.heal+.08*(grit-.5)+.045*d+.036*e+.045*g-.139*gritPit
  const tone=block.split&&lo>hi ? block.heal : block.tone
  const index=(y*N+x)*4
  data[index]=4*Math.round(63*clamp(mortar+(face-mortar)*rise))
  data[index+1]=8*Math.round(31*clamp(.1+.73*tone+.12*c+.09*e+.1*g))
  data[index+2]=4*Math.round(63*clamp(grit))
  data[index+3]=255
}
saveSurface('village/saltwork.webp',N,N,data)
