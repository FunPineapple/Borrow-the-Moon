import { strict as assert } from 'node:assert'
import test from 'node:test'
import { DirectionalLight, Vector3 } from 'three'
import { roadX } from '../layout'
import { placeShadow, shadowHeight, shadowWidth } from './shadow'

test('At a fixed lunar bearing, moving the shadow changes only whole texels on the masonry', () => {
  const key = new DirectionalLight()
  Object.assign(key.shadow.camera, { left: -shadowWidth/2, right: shadowWidth/2,
    top: shadowHeight/2, bottom: -shadowHeight/2, near: 1, far: 87 })
  key.shadow.camera.updateProjectionMatrix()
  const patch = new Vector3(5.4,1.4,-7)
  for (const size of [1024,2048]) {
    for (const light of [new Vector3(.09,.24,-.96),new Vector3(-.33,.57,-.87),new Vector3(.34,.3,-.76)]) {
      let previous: Vector3 | undefined
      for (let i=0; i<700; i++) {
        const s=i/10
        placeShadow(key.target.position,light,s,size)
        key.position.copy(light).setLength(43).add(key.target.position)
        key.updateMatrixWorld()
        key.target.updateMatrixWorld()
        key.shadow.updateMatrices(key)
        const projected=patch.clone().applyMatrix4(key.shadow.matrix).multiplyScalar(size)
        if (previous) {
          for (const step of [projected.x-previous.x, projected.y-previous.y])
            assert.ok(Math.abs(step-Math.round(step))<1e-8)
        }
        previous=projected
        const foot=new Vector3(roadX(-s), .3, -s).applyMatrix4(key.shadow.matrix)
        assert.ok(foot.x>.12 && foot.x<.88 && foot.y>.14 && foot.y<.86)
      }
    }
  }
  key.shadow.dispose()
})
