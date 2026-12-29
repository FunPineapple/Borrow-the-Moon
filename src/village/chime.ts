import type { Story } from '../api'

/** Called on fixed village updates. The clapper runs later in the same
 * tick, so its first visible contact was stamped by the preceding tick.
 * Older recordings have only the release, which advances before village. */
export function chimeStart(previous:number|undefined, story:Pick<Story,'bell'|'bellStruck'>|undefined,
    now:number, dt:number) {
  if(!story || !(story.bellStruck ?? (story.bell>=1)))return undefined
  return previous ?? (story.bellStruck ? now-dt : now)
}

/** The third completed reply starts the lighthouse drive in this tick,
 * before village updates. Match lighthouse/phase even on a chapter seek. */
export function signalStart(previous:number|undefined, story:Pick<Story,'lit'>|undefined, now:number) {
  return story?.lit?.[1] ? previous ?? now : undefined
}

/** Holding the last level through a change of motion settings keeps an
 * already visible lamp from going dark. */
function raiseLamp(start:number|undefined, now:number, reduced:boolean, previous:number, delay:number) {
  if(start===undefined)return 0
  const age=now-start-delay
  // Allow for roundoff from adding 1/60 s through a chapter replay.
  if(age<=1e-8)return 0
  if(reduced)return age>=.25-1e-8 ? 1 : previous
  if(age>=.5-1e-8)return 1
  const t=age*2
  return Math.max(previous,t*t*(3-2*t))
}

export function chimeLight(start:number|undefined, now:number, reduced:boolean, previous=0) {
  return raiseLamp(start,now,reduced,previous,3.15)
}

export function signalLight(start:number|undefined, now:number, reduced:boolean, previous=0) {
  return raiseLamp(start,now,reduced,previous,1.25)
}
