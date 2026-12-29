import { coastWidth, coastHeight, waveSize } from './fields'

export type Charts = {coast:Uint8Array, waves:Uint8Array}

/** Sample the unchanging seabed and wave tile while the main thread builds
 * meshes. Missing, blocked and late workers use the same functions locally. */
export function prepareCharts() {
  let worker:Worker
  try { worker=new Worker(new URL('./chart-worker.ts',import.meta.url),{type:'module'}) }
  catch { return }

  let stop:()=>void
  const pending=new Promise<Charts|undefined>(resolve=>{
    function finish(charts?:Charts) {
      worker.terminate()
      resolve(charts)
    }
    stop=()=>finish()
    worker.onerror=event=>{ event.preventDefault(); stop() }
    worker.onmessageerror=stop
    worker.onmessage=({data}:MessageEvent<Charts>)=>{
      const valid=data?.coast instanceof Uint8Array && data.coast.length===2*coastWidth*coastHeight
        && data.waves instanceof Uint8Array && data.waves.length===waveSize*waveSize*4
      finish(valid ? data : undefined)
    }
  })
  return async () => {
    // Start this grace period only when the water module needs the arrays.
    const timer=setTimeout(stop,100)
    try { return await pending }
    finally { clearTimeout(timer) }
  }
}
