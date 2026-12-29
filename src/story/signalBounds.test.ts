import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera,Vector3,Vector4} from 'three'
import {track,orbit} from '../camera/track'
import {courses,direction,opening,stations} from './state'
import {signalBounds} from './signalBounds'

const lamp=stations[0]
const slope=new Vector3(), delta=new Vector3(), radial=new Vector3()
// A continuous sample anywhere in the shader interval may contribute.
// Ignore atmospheric attenuation and obstacles to test the larger support.
function mayContribute(q:Vector3,axis:Vector3,ray:Vector3,hit:number) {
  const a=q.dot(axis), b=ray.dot(axis), s=a+b*hit
  if(Math.max(a,s)<.27 || Math.min(a,s)>60)return false
  const c=Math.max(.00001,1-b*b)
  delta.copy(q).addScaledVector(axis,-a)
  slope.copy(ray).addScaledVector(axis,-b)
  const t=Math.max(0,Math.min(hit,-delta.dot(slope)/c))
  const sigma=.138+.0145*Math.max(0,Math.min(60,a+t*b))
  if(radial.copy(delta).addScaledVector(slope,t).lengthSq()>10.4*sigma*sigma)return false
  if(s>.3&&s<60&&radial.copy(delta).addScaledVector(slope,hit).lengthSq()<8*(.151+.0172*s)**2)
    return true
  const reach=2.53*sigma/Math.max(.023,Math.sqrt(c))
  const lo=a+b*Math.max(0,t-reach), hi=a+b*Math.min(hit,t+reach)
  return Math.max(lo,hi)>.29 && Math.min(lo,hi)<60
}

test('the signal scissor retains the illuminated interval and its derivative margin',t=>{
  const eye=new PerspectiveCamera(56,1,.075,650)
  const story=opening(), axis=new Vector3(), ray=new Vector3(), q=new Vector3()
  const box=new Vector4(), view=new Vector4()
  const {u,v}=courses[0]
  const aims=[[.11,.83],[u,v],[0,0],[1,0],[1,1],[0,1],[.6,.25]]
  const depths=[1,6,9,12,25,54,69,85,650]
  let tests=0, lit=0, clipped=0, full=0
  for(const [width,height] of [[1920,1080],[801,801],[487,1055]]) {
    eye.aspect=width/height
    view.set(5,7,width,height)
    let total=0
    for(const [mark,yaw,pitch] of [[36,0,0],[36,-.6,.25],[36,.6,-.3],[40,0,0],[43,0,0],[-1,0,0]]){
      const pose=orbit(track(mark<0?36:mark,eye.aspect,0),yaw,pitch,8)
      for(const [aim,tilt] of aims) {
        story.aim[0]=aim
        story.tilt[0]=tilt
        direction(story,0,axis)
        eye.position.set(pose.x,pose.y,pose.z)
        eye.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
        eye.fov=pose.fov
        eye.zoom=yaw?1.46:1
        if(mark<0) { // End-on view, including the guarded 1-b² denominator.
          eye.position.copy(lamp).addScaledVector(axis,-7)
          eye.lookAt(lamp)
        }
        eye.updateProjectionMatrix()
        eye.updateMatrixWorld()
        signalBounds(eye,lamp,axis,view,box)
        if(mark===36&&!yaw)total+=box.z*box.w/(width*height)
        if(box.equals(view)){full++;continue}
        clipped++
        q.copy(eye.position).sub(lamp)
        const e=eye.projectionMatrix.elements
        for(let j=0;j<23;j++) for(let i=0;i<37;i++) {
          const x=(i+.5)/37, y=(j+.5)/23
          ray.set((x*2-1)/e[0],(y*2-1)/e[5],-1).transformDirection(eye.matrixWorld)
          for(const hit of depths) {
            tests++
            if(!mayContribute(q,axis,ray,hit))continue
            lit++
            const px=view.x+x*width, py=view.y+y*height
            if(px<box.x+2 || px>box.x+box.z-2 || py<box.y+2 || py>box.y+box.w-2)
              assert.fail(`miss at ${width} ${height}, mark ${mark}, ${aim} ${tilt}, ${i} ${j}, hit ${hit}`)
          }
        }
      }
    }
    t.diagnostic(`${width}×${height} at the signal, mean tested rectangle ${(100*total/aims.length).toFixed(1)}%`)
  }
  assert.ok(clipped>0 && full>0 && lit>0)
  t.diagnostic(`${clipped} clipped, ${full} full, ${lit} of ${tests} ray-depth pairs may contribute`)
})

test('crossing the lamp or the far cap keeps the original draw',()=>{
  const camera=new PerspectiveCamera(55,1,.075,650)
  const view=new Vector4(0,0,1920,1080), box=new Vector4()
  const axis=new Vector3(0,0,-1)
  camera.position.copy(lamp)
  camera.updateMatrixWorld()
  assert.ok(signalBounds(camera,lamp,axis,view,box).equals(view))
  camera.position.z+=61
  camera.position.x+=200
  camera.updateMatrixWorld()
  assert.equal(signalBounds(camera,lamp,axis,view,box).z,0)
  assert.ok(signalBounds(camera,lamp,axis.negate(),view,box).equals(view))
})
