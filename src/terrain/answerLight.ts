import { REPLY_GAP } from './address'

// A wick catches twice behind a hand, then the lamp is held still before
// being carried away. The second stroke only opens up a little more light.
export function answerLight(t:number,reduced:boolean) {
  if(t<=0||t>=3)return 0
  const rise=(x:number)=>{
    const u=Math.min(1,Math.max(0,x))
    return u*u*(3-2*u)
  }
  const held=reduced?rise(t/.24):
    .71*rise(t/.1)-.29*rise((t-.14)/.14)+.58*rise((t-REPLY_GAP)/.14)
  return held*(1-rise(t-2))
}
