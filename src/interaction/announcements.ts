import type { Controls, Stop } from '../api'

export const completed = {
  skiff: {cue:'Skiff secured.', held:'Skiff secured. Release Space.'},
  signal: {cue:'Lamp lit.', held:'Lamp lit. Release Space.'},
  beacon: {cue:'The lighthouse answered.', held:'The lighthouse answered. Release Space.'},
  bell: {cue:'The keeper is heading home.', held:'Release Space. The keeper is heading home.'},
} satisfies Record<Stop, {cue:string, held:string}>

/** Announce changes once. Keep the current action available to a player
 * revisiting the status after a shortcut, including in a silent crossing. */
export function announcements(status: Pick<HTMLElement,'textContent'>,
  controls: Pick<Controls,'muted'|'hidden'|'inspect'>) {
  let previous='', muted=controls.muted, mode='play'
  return (cue:string, help=false, space?:Stop, reply='') => {
    const next=help?'help':controls.hidden?'hidden':controls.inspect?'inspect':'play'
    if(next==='help')cue=''
    if(next==='hidden')cue='Controls hidden. Press Escape to restore them.'
    if(next==='inspect')cue='Tide inspection. Tab to a stone. Press Escape to leave.'
    if(next!=='play')reply=''
    if(!reply && next===mode && muted===controls.muted && previous===cue)return

    let notice=''
    if(next!=='help'){
      if(muted!==controls.muted)notice=controls.muted?'Sound muted.':'Sound on.'
      else if(mode==='hidden')notice='Controls restored.'
      else if(mode==='inspect' && next==='play')notice='Inspection closed.'
    }
    // Leave a reply in the live region until the next change of cue.
    if(reply)notice=notice?notice+' '+reply:reply
    // Keep the event itself as the comparison key. Releasing Space must
    // not read the same result twice, even if it was held at the tie.
    const result=space && completed[space]
    const line=result && cue.startsWith(result.cue) ? result.held+cue.slice(result.cue.length) : cue
    const message=notice && line?notice+' '+line:notice||line
    if(status.textContent!==message)status.textContent=message
    previous=cue
    mode=next
    muted=controls.muted
  }
}
