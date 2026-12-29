import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Mesh,PerspectiveCamera,Scene} from 'three'
import type {Context} from '../src/api'
import {createSearchlight} from '../src/story/searchlight'
import {signal} from '../src/story/signal'
import {opening,stations,train} from '../src/story/state'
import {finish} from '../src/story/workshop'

test('the shore survey keeps the relay and omits the moving drum before and after recovery',t=>{
  const location=Object.getOwnPropertyDescriptor(globalThis,'location')
  Object.defineProperty(globalThis,'location',{configurable:true,value:{search:''}})
  t.after(()=>{
    if(location)Object.defineProperty(globalThis,'location',location)
    else Reflect.deleteProperty(globalThis,'location')
  })
  const scene=new Scene(),instruments=new Group(),quay=new Mesh(),story=opening(),metal=finish()
  instruments.name='Keeper’s instruments'
  quay.name='Quay causeway'
  scene.add(instruments,quay)
  story.stop='signal'
  const surveys:number[][]=[]
  const renderer={
    shadowMap:{},getRenderTarget:()=>null,setRenderTarget(){},
    render(world:Scene,lens:PerspectiveCamera){
      const ids:number[]=[]
      world.traverseVisible(m=>{if(m instanceof Mesh&&m.layers.test(lens.layers))ids.push(m.id)})
      surveys.push(ids)
    },
  }
  const canvas=new EventTarget()
  const ctx={scene,story,canvas,renderer,camera:new PerspectiveCamera(),quality:'low',
    controls:{reduced:false},keeper:{z:-36},sim:{time:0}} as unknown as Context
  const lamp=signal(ctx,story,instruments,metal,0)
  lamp.render()
  signal(ctx,story,instruments,metal,1).render()
  const [first,relay]=instruments.children
  const drum=first.getObjectByName('Gimbal • brass search lantern')!
  const expected=[first.getObjectByName('Enamel pedestal')!.id,first.getObjectByName('Elevation yoke')!.id]
  relay.traverseVisible(m=>{if(m instanceof Mesh&&!m.material.transparent)expected.push(m.id)})
  expected.push(quay.id)
  const beam=createSearchlight(ctx)!
  t.after(()=>beam.dispose())
  beam.prepare(false)
  const pitch=drum.rotation.x
  train(story,0,stations[1])
  lamp.render()
  assert.notEqual(drum.rotation.x,pitch)
  beam.prepare(false)
  assert.equal(surveys.length,1)
  canvas.dispatchEvent(new Event('webglcontextlost'))
  beam.prepare(false)
  assert.deepEqual(surveys,[expected,expected])
  scene.traverse(m=>assert.equal(m.layers.isEnabled(27),false))
})
