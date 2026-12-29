import type { Context, System } from '../api'
import { Batch } from './batch'
import { RoomMapping } from './roomMapping'
import { chimeLight, chimeStart, signalLight, signalStart } from './chime'
import { answer } from './answer'
import { addVillageAmbient } from './ambient'
import { addGranite } from './cliffs'
import { laundryWind } from './cliffs/laundryWind'
import { headland, waterfront } from './headland'
import { cottage } from './shed'
import { landmarks } from './landmarks'
import { stormShutters } from './shutters'
import { threshold } from './threshold'
import { numberLight } from './number'
import { homecoming } from './homecoming'
import { visitorLight } from './visitorLight'

/** Each row is sited by hand around the harbor and the switchback up the head.
 * The empty spaces either side of the keeper's house frame the answering light. */
const plots: [number,number,number,number,number,number,number,number,boolean?][] = [
  // Quay and fish market
  [-3.12,2.1,-69.68, 1.87, 4.24,3.69,2.62, 16],
  [1.67, 2.1,-69.72,  .23, 5.16,3.71,3.55,  7],
  [6.28, 2.1,-69.31, 1.39, 4.14,3.13,4.48, 18],
  [9.53, 2.1,-70.86,  .09, 2.72,3.17,2.88, 13],
  [14,   2.1,-71.68, -.11, 4.84,3.84,4.11, 11,true],
  [20.33,2.1,-70.84, -.64, 4.53,3.12,3.58,  3],
  [24.37,2.1,-69.48, 1.42, 4.44,3.38,3.74,  9],
  [28.61,2.1,-69.23, -.04, 4.58,3.73,2.55,  4],
  // Upper village, including the two gables flanking the church
  [1.17,4.85,-77.2,  .24, 3.94,3.62,3.25,  6],
  [5.86,4.85,-77.93, .17, 4.34,3.87,4.18,  1],
  [10.46,4.85,-76,   -.13, 4.09,3.83,3.37, 17],
  [15.22,4.85,-76.84,1.42, 4.24,3.96,4.14,  2],
  [19.67,4.85,-77.42,-.18, 3.92,3.46,3.31, 14],
  [24.17,4.85,-75.75, .18, 3.76,3.58,3.15, 15],
  [28.69,5.54,-74.43,-.09, 4.31,3.52,3.10,  8],
  [32.68,5.54,-74.8,-.28, 3.15,3.83,3.72,   5],
  [8.33,7.14,-84.48, .30, 4.96,3.76,3.94, 21],
  [13.66,7.14,-84.73,1.27, 4.27,4.21,3.75, 12],
  [18.94,7.14,-84.46,-.13,4.43,4.16,4.66, 20],
  [36.44,8.45,-79.62,-.39,3.91,3.25,3.06, 10],
]

export default function village(ctx: Context, skyBlockers=false): System {
  const batch = new Batch(ctx.quality === 'low')
  batch.skyBlockers=skyBlockers
  const rooms = new RoomMapping(batch.low,ctx.camera?.position)
  batch.rooms = rooms
  headland(batch)
  waterfront(batch)
  for (const [x,y,z,yaw,w,d,h,seed,home] of plots) {
    const lower = y<3
    const height = lower ? 4.05 : y<5 ? 6.19 : y<6 ? 6.61 : y
    const u = lower ? x*.973+1.05 : x*1.09
    batch.push(u,height,z-9,0)
    batch.scale(.9,.86,.88)
    cottage(batch,yaw,w,d,h,seed,lower,home)
    batch.pop()
  }
  const sweep = landmarks(ctx,batch)
  const leaves=ctx.story && batch.answeringSash && stormShutters(batch,batch.answeringSash)
  const {group,cast,aperture,setReply,shopLight,loftLight,dispose} = batch.finish()
  const plate=numberLight(batch,group)
  const open=leaves?.(group)
  const swing=threshold(batch,group), walk=homecoming(ctx)
  const spill=ctx.story && visitorLight(aperture,ctx)
  ctx.scene.userData.entrance=Object.assign(walk,{spill})
  const disposeGranite = addGranite(group,batch.low,ctx.sim,ctx.controls,skyBlockers)
  const dry=laundryWind(batch,group)
  const disposeAmbient = addVillageAmbient(group,batch.low)
  ctx.scene.add(group)
  const watcher=batch.answeringSash && answer(ctx,batch.answeringSash,cast,spill?.palm,spill?.wick,aperture)
  let age = 0, rung:number|undefined
  let strike:number|undefined, ignition:number|undefined
  if(ctx.story)shopLight.value=loftLight.value=0
  return {
    update(dt) {
      age = ctx.keeper.home ? age + dt : 0
      walk.update(dt)
      if(rung===undefined && ctx.story?.bell)rung=ctx.sim.time
      if(ctx.story){
        strike=chimeStart(strike,ctx.story,ctx.sim.time,dt)
        shopLight.value=chimeLight(strike,ctx.sim.time,ctx.controls.reduced,shopLight.value)
        ignition=signalStart(ignition,ctx.story,ctx.sim.time)
        loftLight.value=signalLight(ignition,ctx.sim.time,ctx.controls.reduced,loftLight.value)
      }
      sweep.update()
    },
    render(dt,alpha) {
      rooms.render(dt)
      const fade=Math.min(1,age*1.7)
      const light=fade*fade*(3-2*fade)
      if(rung!==undefined){
        // Keep the doors open when normal motion resumes during this stroke.
        if(ctx.controls.reduced)rung=-Infinity
        open?.(ctx.sim.time-rung,light)
      }
      const angle=walk.open
      swing(angle)
      dry(ctx.controls.reduced?0:ctx.sim.time)
      const welcome=watcher?.render(age,walk,alpha)??-1
      setReply(light,age,ctx.controls.reduced?0:ctx.sim.time,welcome,watcher?.warmth,
        angle,watcher?.shade,walk.landing(welcome))
      if(spill){
        const a=walk.previousDash,b=walk.dash
        spill.update(a.active&&b.active ? a.meet+(b.meet-a.meet)*alpha : b.meet,ctx.controls.reduced)
      }
      sweep(ctx.sim.time)
      plate(ctx,welcome)
    },
    reset() {
      strike=ignition=undefined
      shopLight.value=loftLight.value=ctx.story?0:1
      age=0; rung=undefined; open?.(0); walk.reset(); swing(0); dry(0)
      watcher?.render(0); setReply(0); sweep(0); plate()
      spill?.update(0)
    },
    dispose() { delete ctx.scene.userData.entrance; watcher?.dispose(); disposeAmbient(); disposeGranite(); dispose(); sweep.dispose() }
  }
}
