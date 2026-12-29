/** The keeper leaves the fourth tread only after Pip has cleared it.
 * Direction names the destination of a turn. At the bottom he turns
 * uphill on separate treads, then backs down the last step to Pip. */
export interface Follow {
  active:boolean
  stride:number
  direction:1|-1
  pivot:boolean
  turn:number
  moving:boolean
  homeTurn:boolean
}

export const emptyFollow=():Follow=>({
  active:false,stride:0,direction:1,pivot:false,turn:0,moving:false,homeTurn:false,
})

type FollowPair={follow:Follow,previousFollow:Follow}
export function readFollow(walk:FollowPair,out:Follow,alpha:number){
  const a=walk.previousFollow,b=walk.follow
  Object.assign(out,b)
  if(!a.active||!b.active)return out
  out.stride=a.stride+(b.stride-a.stride)*alpha
  if(b.pivot){
    // Two consecutive pivots share a planted stance. The second starts
    // at zero, even when no stride separates it from the first one.
    const start=a.pivot && a.direction===b.direction && a.homeTurn===b.homeTurn ? a.turn : 0
    out.turn=start+(b.turn-start)*alpha
  }
  return out
}

export function followKeeper(){
  const follow=emptyFollow(),previous=emptyFollow(),rest=emptyFollow()
  let from=0,elapsed=0,duration=0
  function reset(){
    if(!follow.active&&!previous.active)return
    Object.assign(follow,rest)
    Object.assign(previous,rest)
    from=elapsed=duration=0
  }
  function step(dt:number,up:boolean){
    if(!up&&!follow.active&&!previous.active)return
    Object.assign(previous,follow)
    if(!follow.active){
      follow.active=up
      return
    }
    // Complete the current footfall or turn. Only the latest request
    // matters at the next plant, including a reversal during a pivot.
    if(elapsed>=duration){
      follow.pivot=follow.moving=false
      follow.turn=0
      const at=follow.stride
      if(!at&&(follow.homeTurn||!up)){
        Object.assign(follow,rest)
        return
      }
      if(!follow.homeTurn){
        if(!up&&at===1){
          // One boot is still on four. If we just took the first step
          // we already face uphill and can bring the other boot back.
          // Otherwise finish the turn before backing down.
          follow.homeTurn=true
          if(follow.direction===1){
            follow.direction=-1
            return
          }
          follow.pivot=true
        }else if(follow.direction!==(up?1:-1)){
          follow.direction=up?1:-1
          follow.pivot=true
        }else if(at===16&&up)return
      }
      from=at
      elapsed=0
      const tread=follow.direction>0 ? at+1 : at
      duration=(follow.pivot ? 42 : tread<=8 ? 22 : tread===16 ? 18 : 23)/60
    }
    elapsed=elapsed+dt+1e-9>=duration ? duration : elapsed+dt
    if(follow.pivot)follow.turn=elapsed/duration
    else{
      follow.moving=true
      follow.stride=from+follow.direction*(elapsed/duration)
    }
  }
  return {follow,previous,step,reset}
}
