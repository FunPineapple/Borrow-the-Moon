import { DefaultLoadingManager as manager } from 'three'

// This module runs before any material definitions. Hold the transaction
// open through scene construction, including maps requested at import time.
const stage = 'harbor:assembly'
manager.itemStart(stage)
export function assetsReady(canvas: HTMLCanvasElement) {
  return new Promise<void>(done => {
    const finish = () => {
      clearTimeout(timeout)
      canvas.removeEventListener('webglcontextlost', pause)
      canvas.removeEventListener('webglcontextrestored', resume)
      manager.onLoad = () => {}
      done()
    }
    // Rebuilding the WebGL programs can take longer than the asset
    // timeout. Give pending maps their normal grace period on restore.
    let timeout = setTimeout(finish, 4200)
    function pause() { clearTimeout(timeout) }
    function resume() {
      pause()
      timeout = setTimeout(finish, 4200)
    }
    canvas.addEventListener('webglcontextlost', pause)
    canvas.addEventListener('webglcontextrestored', resume)
    manager.onLoad = finish
    manager.itemEnd(stage)
  })
}
