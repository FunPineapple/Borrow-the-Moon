import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three'
import type { Context } from '../api'
import { mirror } from './mirror'
import { pane } from './pane'

test('wet shelf reconstructs the boat from the captured oblique depth on both tiers', () => {
  const scene=new Scene(), glass=pane(scene)
  const clip=new Matrix4()
  const renderer={
    extensions:{has(){return false}},
    setRenderTarget(){},
    render(_scene:Scene,eye:PerspectiveCamera){
      clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
    },
  } as unknown as WebGLRenderer
  for(const quality of ['low','high'] as const) {
    const camera=new PerspectiveCamera(49,quality==='low'?9/16:16/9,.075,650)
    const sea=mirror({renderer,scene,camera,quality} as Context,false)
    const inverse=glass.uFlatWorld.value
    try {
      for(const level of [-.94,-.15,1.46]) {
        camera.position.set(3,4,1)
        camera.lookAt(-4,level,-6)
        camera.updateMatrixWorld()
        sea.capture(level,inverse)
        assert.ok(sea.valid)
        assert.deepEqual(sea.matrix.elements,clip.elements)
        // Reuse the last capture while the main camera has started its
        // next move. A low-tier frame can be a tick ahead of its depth.
        camera.position.x+=.07
        camera.updateMatrixWorld()
        for(const height of [.03,.28,.64]){
          const plank=new Vector3(-4.1,level+height,-6.2)
          const point=plank.clone().applyMatrix4(clip)
          assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<1)
          point.z=2*Math.round((.5+.5*point.z)*16777215)/16777215-1
          assert.ok(point.applyMatrix4(inverse).distanceTo(plank)<.0001)
        }
      }
    } finally {
      sea.release()
    }
  }
})
