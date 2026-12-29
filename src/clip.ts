import { Frustum, Matrix4, type Box3, type Camera } from 'three'

export const boxStride = 7 // offset, lower corner, upper corner
export function appendBox(table:number[], offset:number, {min,max}:Box3) {
  table.push(offset, min.x, min.y, min.z, max.x, max.y, max.z)
}

/** Share planes across consecutive draws with identical transforms. A camera
 * can move or be cropped in place, so compare all three matrices by value. */
export function boxClipper() {
  const p = new Matrix4(), v = new Matrix4(), model = new Matrix4(), clip = new Matrix4()
  const volume = new Frustum()
  const planes = volume.planes.map(plane => ({plane,x:0,y:0,z:0,d:0,ix:0,iy:0,iz:0}))
  let system:Camera['coordinateSystem'] | undefined, reverse = false
  function set(camera:Camera, world:Matrix4) {
    if (system === camera.coordinateSystem && reverse === camera.reversedDepth &&
        p.equals(camera.projectionMatrix) && v.equals(camera.matrixWorldInverse) && model.equals(world)) return
    system = camera.coordinateSystem
    reverse = camera.reversedDepth
    p.copy(camera.projectionMatrix); v.copy(camera.matrixWorldInverse); model.copy(world)
    volume.setFromProjectionMatrix(clip.multiplyMatrices(p,v).multiply(model), system, reverse)
    for (const t of planes) {
      // Select the corner furthest along the normal once for every box.
      const {x,y,z} = t.plane.normal
      t.x = x; t.y = y; t.z = z; t.d = -t.plane.constant
      t.ix = x > 0 ? 4 : 1; t.iy = y > 0 ? 5 : 2; t.iz = z > 0 ? 6 : 3
    }
  }
  function hit(boxes:number[], j:number) {
    for (let i = 0; i < 6; ++i) {
      const t = planes[i]
      if (boxes[j+t.ix]*t.x + boxes[j+t.iy]*t.y + boxes[j+t.iz]*t.z < t.d) {
        // Adjacent boxes often fail the same plane.
        if (i) { planes[i] = planes[0]; planes[0] = t }
        return false
      }
    }
    return true
  }
  return {set,hit}
}
