import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Faces } from './stock'

test('landing faces keep wide addresses, edits and rewound collar offsets on growth',()=>{
  const faces=new Faces(6)
  faces.push(0,1,2,0,2,3)
  faces.values()[3]=4
  const collar=faces.length
  faces.push(5,6,7,5,7,8)
  faces.length=collar
  faces.push(65534,65535,65536)
  faces.push(9,10,11,9,11,12)
  assert.deepEqual([...faces.values()],[0,1,2,4,2,3,65534,65535,65536,9,10,11,9,11,12])
})
