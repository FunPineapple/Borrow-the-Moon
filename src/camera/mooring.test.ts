import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { gestures } from '../interaction/gestures'
import { moonArc, moonSize } from '../sky/arc'
import { opening } from '../story/state'
import harborCamera from './index'

test('the first moon position at the skiff still takes a drag after the camera settles', () => {
  for (const [w,h] of [[360,950],[390,844],[320,568],[768,1024],[820,820],[1024,768],[1366,768],[2100,900]]) {
    const camera = new PerspectiveCamera(44, w/h, .075, 650)
    const canvas = Object.assign(new EventTarget(), {
      clientWidth:w, clientHeight:h, dataset:{} as Record<string,string>, style:{},
      getBoundingClientRect: () => ({left:0,top:0,width:w,height:h}),
      focus() {}, setPointerCapture() {}, hasPointerCapture: () => false,
    })
    const story = opening()
    story.stop = 'skiff'
    story.afloat = true
    const ctx = {
      camera, canvas, story, controls:{yaw:0,pitch:0,zoom:1},
      keeper:{x:11.4,y:1.69,z:-26}, sim:{moon:0,sea:1.46,time:0},
      moonPosition:new Vector3(), gatePosition:new Vector3(5.45,1.92,-6.54),
    } as unknown as Context
    const rig = harborCamera(ctx)
    const events = new AbortController()
    gestures(ctx, events.signal, () => {})
    try {
      rig.render!(30,1)
      const start = moonArc(ctx,0,new Vector3()).project(camera)
      const x = (1+start.x)*w/2, y = (1-start.y)*h/2
      story.secured = true
      ctx.moonRadius = moonSize(ctx)
      const v = new Vector3()
      for (let i=0; i<180; ++i) {
        ctx.sim.time += STEP
        rig.render!(STEP,1)
        moonArc(ctx,0,ctx.moonPosition)
        const depth = -v.copy(ctx.moonPosition).applyMatrix4(camera.matrixWorldInverse).z
        const r = ctx.moonRadius*camera.projectionMatrix.elements[5]*h/(2*depth)
        v.applyMatrix4(camera.projectionMatrix)
        assert(Math.hypot((v.x-start.x)*w,(v.y-start.y)*h)/2 < r, 'target escaped at '+w+'×'+h)
      }
      function pointer(type:string, clientY:number) {
        canvas.dispatchEvent(Object.assign(new Event('pointer'+type), {
          button:0, pointerId:1, pointerType:w<h?'touch':'mouse', clientX:x, clientY,
        }))
      }
      pointer('down',y)
      assert.equal(canvas.dataset.dragging,'moon')
      pointer('move',1)
      pointer('up',1)
      assert(ctx.sim.moon > .95 && !ctx.controls.yaw && !ctx.controls.pitch)
    } finally {
      events.abort()
      rig.dispose!()
    }
  }
})
