import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareCharts, type Charts } from './chart-request'
import { coastWidth, coastHeight, waveSize } from './fields'

test('Chart sampling stops once and falls back on a denial, timeout, error or incomplete message', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  const install = (value: unknown) =>
    Object.defineProperty(globalThis,'Worker',{value,configurable:true})
  try {
    install(class { constructor(){ throw new Error('Worker denied') } })
    assert.equal(prepareCharts(),undefined)

    for(const event of ['success','partial','error','decode','silent']) {
      let stops=0
      let send:()=>void = ()=>{}
      const correct:Charts = {
        coast:new Uint8Array(2*coastWidth*coastHeight),
        waves:new Uint8Array(waveSize*waveSize*4),
      }
      install(class {
        declare onerror: (e:Event)=>void
        declare onmessage: (e:{data:Partial<Charts>})=>void
        declare onmessageerror: ()=>void
        terminate(){ stops++ }
        constructor(){
          send=()=>{
            if(event==='success') this.onmessage({data:correct})
            if(event==='partial') this.onmessage({data:{coast:correct.coast}})
            if(event==='error') this.onerror(new Event('error'))
            if(event==='decode') this.onmessageerror()
          }
        }
      })
      const take=prepareCharts()
      assert.ok(take)
      send()
      assert((await take()) === (event==='success' ? correct : undefined),event)
      assert.equal(stops,1,event)
    }
  } finally {
    if(previous) Object.defineProperty(globalThis,'Worker',previous)
    else Reflect.deleteProperty(globalThis,'Worker')
  }
})
