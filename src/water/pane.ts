import { Matrix4, type Scene, type Texture } from 'three'

/** Reuse the wide mirror for the thin pools on the flats. Its shader
 * samplers must be unbound whenever we draw *into* the reflection. */
function makePane() {
  return {
    uFlatSky: {value:null as Texture|null},
    uFlatDepth: {value:null as Texture|null},
    uFlatUV: {value:new Matrix4()},
    uFlatWorld: {value:new Matrix4()},
    uFlatLevel: {value:-99},
    uShoreChart: {value:null as Texture|null},
    uShelfGrit: {value:null as Texture|null},
  }
}
const panes=new WeakMap<Scene,ReturnType<typeof makePane>>()
export function pane(scene:Scene) {
  let p=panes.get(scene)
  if(!p) panes.set(scene,p=makePane())
  return p
}
