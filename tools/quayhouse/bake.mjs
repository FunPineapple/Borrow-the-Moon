/**
 * Original, deterministic surface recipes for the near fishing house.
 * Rebuild with: node tools/quayhouse/bake.mjs
 * Units in the wood recipe are metres. Both maps store linear data, so
 * the WebPs intentionally omit gamma and display colour-space metadata.
 */
import { saveSurface } from '../surface.mjs'

const sat=x=>x<0?0:x>1?1:x
const smooth=x=>(x=sat(x),x*x*(3-2*x))
const range=(a,b,t)=>smooth((t-a)/(b-a))
const mix=(a,b,t)=>a+(b-a)*t
const sq=x=>x*x
const {abs,floor,sin,cos,exp,sqrt,min,max}=Math
function hash(x,y,s) {
  let n=Math.imul(x,0x1f715d7d)^Math.imul(y,0x6e78a489)^Math.imul(s,0x64e5a3d1)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function n(u,v,k,a,b=a) {
  const x=u*a, y=v*b, i=floor(x), j=floor(y)
  const tx=smooth(x-i),ty=smooth(y-j)
  const i0=((i%a)+a)%a,j0=((j%b)+b)%b
  const i1=(i0+1)%a, j1=(j0+1)%b
  return mix(mix(hash(i0,j0,k),hash(i1,j0,k),tx),
             mix(hash(i0,j1,k),hash(i1,j1,k),tx),ty)
}
function fb(u,v,s,f,fy=f) {
  return n(u,v,s,f,fy)*.48+n(u,v,s+1,f*2,fy*2)*.254+
    n(u,v,s+2,f*4,fy*4)*.15+n(u,v,s+3,f*8,fy*8)*.083+n(u,v,s+4,f*16,fy*16)*.033
}
function veins(x,y,k,N) {
  x*=N;y*=N
  let f=9,g=9,t=0
  for(let j=floor(y)-1;j<=floor(y)+1;j++)for(let i=floor(x)-1;i<=floor(x)+1;i++) {
    const ix=((i%N)+N)%N, iy=((j%N)+N)%N
    const dx=x-i-.09-.82*hash(ix,iy,k),dy=y-j-.09-.82*hash(ix,iy,k+1)
    const d=dx*dx+dy*dy
    if(d<f){g=f;f=d;t=hash(ix,iy,k+2)}else if(d<g) g=d
  }
  return [sqrt(g)-sqrt(f),t,sqrt(f)]
}
function bake(file,w,h,recipe,factor,repeat=false){
  const rgba=Buffer.alloc(w*h*4)
  // Recipe y grows upward. WebP stores the top row first.
  const pixel=(i,j)=>4*((h-1-j)*w+i)
  const heights=new Float32Array(w*h)
  const idx=(x,y)=>repeat?((x+w)%w+w*((y+h)%h)):min(w-1,max(0,x))+w*min(h-1,max(0,y))
  const encode=(f,bits)=>Math.min(255,Math.round(sat(f)*(255>>(8-bits)))<<(8-bits))
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const p=j*w+i
    const [hgt,value,stain]=recipe((i+.5)/w,(j+.5)/h)
    heights[p]=hgt
    rgba[pixel(i,j)+2]=encode(value,6)
    rgba[pixel(i,j)+3]=max(16,encode(.08+.92*stain,5))
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=pixel(i,j)
    rgba[k]=encode(.5+factor*(heights[idx(i-1,j)]-heights[idx(i+1,j)]),5)
    rgba[k+1]=encode(.5+factor*(heights[idx(i,j-1)]-heights[idx(i,j+1)]),5)
  }
  saveSurface('quayhouse/'+file,w,h,rgba)
}
function granite(u,v) {
  const grain = n(u,v,81,431), coarse=fb(u,v,34,5,7)
  const bend = fb(u,v,50,9,13)
  const x=u+(bend-.5)*.102+(grain-.5)*.003
  const y=v+(coarse-.5)*.063+(grain-.5)*.003
  const quartz = fb(x,y,104,8,18)
  const [dist,plate]=veins(x,y,235,12)
  const [,spark,r]=veins(u,v,540,149)
  const grit=fb(u,v,416,48,38)
  const split=(1-range(.006,.043,dist))*range(.43,.74,coarse+.18*(grain-.5))
  const pit=(1-range(.10,.29,r))*range(.66,.89,spark)
  const mica=range(.66,.94,spark)*range(.50,.76,grain)
  const crystal=range(.63,.79,quartz+.17*(grit-.5))*(1-split)
  const chips=range(.48,.77,grain+.15*grit)*range(.56,.79,grit)
  const iron=range(.42,.74,coarse+.29*(grain-.5)+.12*(plate-.5))
  const hgt=.65*quartz+.21*plate+.61*bend+.046*grain+.12*grit-.11*split-.15*pit+.069*mica
  const intensity=.466+.22*(plate-.5)+.48*(grit-.5)+.25*(grain-.5)+.25*crystal+.26*mica+.19*chips-.31*split-.41*pit
  return [hgt,intensity,iron]
}

const edges = [-.57,-.455,-.284,-.175,.013,.131,.312,.407,.57]
const knots=[[-.354,3.79,.022,.059],[.102,4.346,.024,.091],[.498,3.23,.035,.074],[-.461,2.738,.025,.065],[-.07,3.112,.017,.053],[.173,4.58,.023,.073]]
// Drag marks from carrying the baskets, key misses and long cracks where
// the end grain has swollen. A few expose the older, paler coat.
const gouges=[]
function wearZone(cx,cy,r,h,slant,len,count){
  for(let j=0;j<count;j++) {
    const k=gouges.length
    const a=slant+(hash(k,5,204)-.5)*.83,l=len*(.25+.73*hash(k,5,600))
    const x=cx+r*(hash(k,3,157)-.5),y=cy+h*(hash(k,2,42)-.5)
    const u=l*cos(a),v=l*sin(a)
    const width=.0014+sq(hash(k,6,932))*.003
    gouges.push({x,y,u,v,l,width})
  }
}
wearZone(-.09,3.336,.58,.43,.43,.18,11)
wearZone(.17,3.527,.14,.14,-.62,.086,16)
wearZone(.02,2.737,.92,.23,.21,.219,12)
wearZone(.07,2.68,.82,.24,1.54,.246,15)
wearZone(.15,4.17,.34,.28,1.43,.106,7)
function bluePine(u,v){
  const x=(u-.5)*1.14,y=v*2.58+2.52
  let board=0
  while(board<7&&x>edges[board+1]) board++
  const variation=hash(board,517,4)
  const lx=x-edges[board], w=edges[board+1]-edges[board]
  const edge=min(lx,w-lx)
  const hand=sq((x-.235)/.113)+sq((y-3.76)/.213)
  let curl=0,knot=0, knotWeight=0
  for(const [kx,ky,w,h] of knots) {
    const dx=(x-kx)/w,dy=(y-ky)/h,d2=dx*dx+dy*dy
    if(d2>23) continue
    curl+=w*dx*exp(-d2*.227)
    knotWeight+=1-range(.31,1.29,d2)
    knot+=(.57+.37*sin(18*sqrt(d2)))*(1-range(.21,3.21,d2))
  }
  const river=fb(u,v,812,14,7)
  const sx=u-.88*curl+(river-.5)*.008+.001*sin(11*v+board)+board*.105
  const grain=fb(sx,v,367,125,6)
  const cut=n(sx,v,936,387,23)
  const pigment=fb(sx,v,646,41,4)
  const chip=fb(u,v,903,28,41)
  const tear=fb(sx,v,130,80,35)
  const fine=n(u,v,18,313,766)
  const scar=range(.719,.83,grain+.12*(fine-.5))
  let gouge=0
  for(const g of gouges) {
    if(abs(x-g.x)>abs(g.u)+.012||abs(y-g.y)>abs(g.v)+.012)continue
    const dx=x-g.x,dy=y-g.y
    const t=(dx*g.u+dy*g.v)/(g.l*g.l)
    if(t<0||t>1)continue
    const dist=abs(dy*g.u-dx*g.v)/g.l+.0024*(fine-.5)
    gouge=max(gouge,(1-range(.0002,g.width,dist))*sin(t*3.14159))
  }
  const rim=(1-range(.0,.009,edge))*.22
  const worn=sat(.31*exp(-hand)+.12*(1-range(.01,.051,edge))
    +.42*(1-range(.0,.32,y-2.52))+.092*variation+.085*knotWeight+.375*gouge)
  const salt=.28*tear+.29*chip+.28*pigment+.15*fine+.077*scar+.33*rim
  const peel=range(.687,.786,worn*.59+salt)
  const split=1-range(.0023,.0087,edge)
  const depth=.154*grain+.035*cut+.053*fine+.145*pigment-.073*peel-.046*scar-.07*knot-.15*gouge-.22*split
  const value=.49+.32*(pigment-.5)+.255*(grain-.5)+.155*(cut-.5)+.16*(fine-.5)
     -.28*knot-.22*scar+.062*(variation-.5)-.35*split+.20*gouge
  return [depth,value,peel]
}

bake('granite.webp',416,416,granite,1.22,true)
bake('blue-pine.webp',400,896,bluePine,1.29)
