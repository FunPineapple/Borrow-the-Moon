import type { ColorRepresentation } from 'three'
import type { Batch } from './batch'

// No. 13's street front. Clip the solid wall and its weathered skin to
// the same five openings. Only the door reaches the projecting plinth.
// The threshold rises from .241 at the stop to .25 inside the hall.
const half=.356, sill=.240, head=1.91
type Opening=[left:number,right:number,bottom:number,top:number]
const windows:Opening[]=[]
for(const x of [-1.4762,1.4762])for(const y of [1.21,3.20])
  windows.push([x-.406,x+.406,y-.542,y+.542])
const openings:Opening[]=[[-half,half,sill,head],...windows]

export function aroundDoor(left:number,right:number,bottom:number,top:number,
    panel:(x0:number,x1:number,y0:number,y1:number)=>void,from=0) {
  // A skin tile may cross just one corner. The backing can span all five.
  for(let i=from;i<openings.length;i++){
    const [l,r,b,t]=openings[i]
    if(right<=l||left>=r||top<=b||bottom>=t)continue
    if(left<l)aroundDoor(left,l,bottom,top,panel,i+1)
    if(right>r)aroundDoor(r,right,bottom,top,panel,i+1)
    const x0=Math.max(l,left), x1=Math.min(r,right)
    if(bottom<b)aroundDoor(x0,x1,bottom,b,panel,i+1)
    if(top>t)aroundDoor(x0,x1,t,top,panel,i+1)
    return
  }
  panel(left,right,bottom,top)
}

export function streetWall(b:Batch,w:number,d:number,bottom:number,top:number,
    tint:ColorRepresentation,mat:'stone'|'lime') {
  // Keep the same outside and rear faces. A pair of solid boxes would
  // continue the jambs through the full depth of the room.
  const plinth=top<head, z=d/2, x=w/2
  b.box(0,(bottom+top)/2,0,w,top-bottom,d,tint,0,0,0,mat,plinth?0:2,false)
  if(plinth) {
    // Keep just the projecting ledge. A full cap would run across the
    // hall 87.5 mm above the floor and block the view down to the boards.
    const rim=(a:number,bx:number,rear:number,front:number)=>
      b.quad([a,top,front],[bx,top,front],[bx,top,rear],[a,top,rear],tint,mat)
    rim(-x,-half,z-.057,z)
    rim(half,x,z-.057,z)
    rim(-x,-x+.054,-z+.057,z-.057)
    rim(x-.054,x,-z+.057,z-.057)
    rim(-x,x,-z,-z+.057)
    b.quad([-x,bottom,-z],[x,bottom,-z],[x,bottom,z],[-x,bottom,z],tint,mat)
  }
  aroundDoor(-w/2,w/2,bottom,top,(x0,x1,y0,y1)=>{
    b.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],tint,mat)
  })
  if(plinth)return
  // Lime returns from the outer skin to the back of the timber cases.
  // Wind each face into the opening so the room light reaches the jambs.
  const front=z+.014, rear=z-.210
  const reveal=(x0:number,y0:number,x1:number,y1:number)=>
    b.panel([x0,y0,front],[x1,y1,front],[x1,y1,rear],[x0,y0,rear],
      tint,[.94,.94,.62,.62],'lime')
  for(const [l,r,bottom,top] of windows){
    reveal(l,bottom,r,bottom)
    reveal(r,bottom,r,top)
    reveal(r,top,l,top)
    reveal(l,top,l,bottom)
  }
}
