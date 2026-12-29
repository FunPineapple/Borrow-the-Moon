import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { artOutput } from './artwork.mjs'

const encoder=fileURLToPath(new URL('./surface.py',import.meta.url))
const verify=process.argv[2]==='--verify'
if(process.argv.length>(verify?3:2))throw Error('Expected only an optional --verify')

// The Python dependency belongs only to these two offline art recipes.
export function saveSurface(file,w,h,rgba) {
  const {status,stdout,error}=spawnSync(process.env.PYTHON||'python',[encoder,String(w),String(h)],{
    input:rgba,stdio:['pipe','pipe','inherit'],maxBuffer:4*1024*1024,windowsHide:true,
  })
  if(error)throw error
  if(status!==0||!stdout.length)throw Error('WebP encoder failed for '+file)
  if(stdout.length>=700000)throw Error('Surface exceeds transfer allowance for '+file)
  const url=artOutput(file)
  if(verify) {
    if(!readFileSync(url).equals(stdout))throw Error('Surface bake differs for '+file)
  } else {
    mkdirSync(new URL('./',url),{recursive:true})
    writeFileSync(url,stdout)
  }
  console.log(verify?'Verified':'Baked',file,w,h,stdout.length,'bytes')
}
