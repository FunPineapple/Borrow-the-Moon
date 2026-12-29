import type {Batch,Point} from './batch'

type Rect=[x0:number,x1:number,y0:number,y1:number]
type Wall=(...r:Rect)=>void
const opening=(x:number,w:number,h:number):Rect=>[x-w*.5+.009,x+w*.5-.009,1.218-h*.5,1.202+h*.5]
const scaleShop=[opening(-4.53*.305,.77,1.04)]
const chandlers=[opening(-2.72*.34,.518,.932),opening(2.72*.34,.518,.932)]
const faces=(seed:number)=>seed===3?scaleShop:seed===13?chandlers:undefined

/** Cut the shop front and its weathered skin to the same size. The top
 * storey, door, shutter sweep and stone sides keep their original bounds. */
export function cutShop(seed:number,x0:number,x1:number,y0:number,y1:number,wall:Wall) {
  const list=faces(seed)
  if(list && y0<list[0][3] && y1>list[0][2]){
    for(const [l,r,b,t] of list){
      if(x1<=l||x0>=r)continue
      if(x0<l)wall(x0,l,y0,y1)
      const a=Math.max(x0,l),d=Math.min(x1,r)
      if(y0<b)wall(a,d,y0,b)
      if(y1>t)wall(a,d,t,y1)
      x0=r
    }
  }
  if(x1>x0)wall(x0,x1,y0,y1)
}

export function shopFront(b:Batch,seed:number,w:number,d:number,h:number,color:number,mat:'stone'|'lime'){
  const cut=!!faces(seed)
  b.box(0,h*.5-.2,0,w,h+.4,d,color,0,0,0,mat,2,!cut)
  if(cut)cutShop(seed,-w*.5,w*.5,-.4,h,(x0,x1,y0,y1)=>{
    const z=d/2
    b.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],color,mat)
  })
}

export function atShop(seed:number,x:number,v:number,yaw:number){
  return yaw===0 && v===1.21 && (seed===13||seed===3&&x<0)
}

/** The hanging balance occupies the deeper bay. The two narrow cases
 * are shallower and set their stock towards the side away from the quay.
 * The outer glass, frame, spill and swags of cloth keep their own planes. */
export function insideShop(w:number,h:number,x:number,u:number,v:number,d:number):Point {
  const slim=w<.6
  const t=slim?.075+(x<0?.014:.04):.246
  const z=slim?(d-.059)*2.42-t:(d-.063)*3.05-t
  const drift=slim?(x<0?.87:.72):.29
  return [u*w-t*drift,v*h-.173*t,z]
}

/** Make a real, splayed box instead of drawing the cheek of the opening
 * on its rear wall. Coloured by the same lamp and built into the lit mesh. */
export function recess(b:Batch,w:number,h:number,x:number,n:number,base:number,
    shade:(u:number,v:number)=>number) {
  const slim=w<.6, depth=slim?.365:.86
  const half=slim?.385:.657, y=slim?.537:.713
  const sheen=slim?.75:1
  const xDrift=slim?(x<0?.74:.56):.24
  const sample=(u:number,v:number,z:number)=>{
    const gain=1/(1+(.029-z)/7.4)
    const a=(u+xDrift*(.029-z))*gain/w,t=(v+.211*(.029-z))*gain/h
    const inside=(a:number)=>Math.min(.5,Math.max(-.5,a))
    return shade(inside(a),inside(t))*sheen
  }
  b.roomGrid(n,n,0,0,-depth,2*half,2*y,base,'lit',(a,t)=>sample(a*2*half,t*2*y,-depth))
  const corners:Point[]=[[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]]
  const cell=(j:number,d:number):Point=>{
    const [a,t]=corners[j%4]
    return d===0?[a*(w*.5-.006),t*(h*.5-.005),.027]:
      d===1?[a*(w*.5-.001),t*h*.5,-.026]:[a*half,t*y,-depth]
  }
  for(let j=0;j<4;j++){
    for(let m=1;m<=2;m++){
      const a=cell(j,m-1),p=cell(j+1,m-1),c=cell(j+1,m),e=cell(j,m)
      const gains=[a,p,c,e].map((point,k)=>sample(...point)*(m===1?(k<2?.113:.46):k<2?.48:.84))
      b.panel(a,p,c,e,m===1?0x9b6e55:base,gains,'lit')
    }
  }
}
