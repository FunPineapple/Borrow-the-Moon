/**
 * Assemble the fixed-step raw streams and verify every decoded video PTS.
 * FFMPEG can name a local binary. The default is ffmpeg on PATH.
 */
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {readFile,stat,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {promisify} from 'node:util'

const [dir='captures',...names]=process.argv.slice(2)
if(!names.length) names.push('short','portrait','full','rescue')
const invoke=promisify(execFile)
const ffmpeg=async args=> {
  const proc=await invoke(process.env.FFMPEG || 'ffmpeg',
    ['-hide_banner','-nostats','-nostdin',...args],
    {windowsHide:true,maxBuffer:32*1024*1024})
  return proc.stderr
}
const json=async filename=>JSON.parse(await readFile(filename,'utf8'))
async function fileSha256(filename) {
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(filename))hash.update(chunk)
  return hash.digest('hex')
}

// The mix checks the entire run. Also check the cues that survived the cut
// against the picture's marks. Actions precede a step, poses follow it.
function checkCues({name,marks,skip,encoded,fps},events) {
  if(name==='probe')return
  const full=name==='full'
  const rescue=full || name==='rescue'
  const calls=full?['call','send-pip','welcome']:['call']
  // Pip's first, unprompted greeting precedes the rescue cut.
  const counts=name==='rescue'?{}:{gate:1,seat:1}
  if(rescue)Object.assign(counts,{whistle:calls.length,yap:calls.length,reply:full?4:1,
    snuffle:1,dock:1,leap:1,landing:1,shake:1})
  if(full)Object.assign(counts,{lock:2,lanyard:1,catch:2,shutter:6,pilot:3,bell:1,window:1,latch:1})
  for(const [key,count] of Object.entries(counts)){
    const times=events[key]
    assert.equal(times?.length,count,'Wrong number of cues for '+key)
    assert.ok(times.every((t,i)=>Number.isFinite(t)&&t>=0&&t<encoded/fps&&(!i||t>times[i-1])),
      'Invalid cue order or range for '+key)
  }
  function check(key,i,mark,delay=0) {
    const frame=marks[mark]-skip-(calls.includes(mark)?0:1)
    assert.ok(Math.abs(events[key][i]-frame/fps-delay)<.003,key+' out of sync with '+mark)
  }
  function between(key,start,end) {
    const hits=events[key]
    assert.ok(hits?.length && hits.every((t,i)=>t>start && t<end && (!i||t>hits[i-1])),
      'Missing or mistimed '+key)
  }
  if(name!=='rescue'){
    const {gate,seat}=events
    check('seat',0,'opened')
    assert.ok(gate[0]>=marks.sluice/fps && gate[0]<seat[0],'Gate bite outside stroke')
    between('pawl',gate[0],seat[0])
  }
  if(!rescue)return
  for(const [i,mark] of calls.entries()){
    check('whistle',i,mark)
    check('yap',i,mark,.56)
    check('reply',i+(full?1:0),mark,.87)
  }
  check('dock',0,'tied')
  check('snuffle',0,'skiff')
  check('leap',0,'leap')
  check('landing',0,'landed')
  const {dock,leap,landing,shake}=events
  for(const key of ['cargo','haul'])between(key,(marks.haul-skip)/fps,dock[0])
  assert.ok(dock[0]<leap[0] && leap[0]<landing[0] && landing[0]<shake[0],'Rescue cue order')
  if(!full)return
  check('lock',0,'first-light')
  check('lock',1,'second-light')
  check('bell',0,'answered',.018)
  check('window',0,'home',.12)
  const {whistle,reply,lanyard,shutter,pilot,lock,latch}=events
  assert.ok(reply[0]<whistle[0] && reply[3]<latch[0],'Greeting or doorstep latch out of order')
  assert.ok(whistle[1]<lanyard[0] && lanyard[0]<events.catch[0] && events.catch[1]<shutter[0] &&
    Math.abs(events.catch[1]-events.catch[0]-.045)<.003,'Pip line or double catch out of time')
  for(const [i,t] of pilot.entries()){
    assert.ok(shutter[2*i+1]<t && t<(shutter[2*i+2]??lock[1]),'Pilot out of sync with flash '+(i+1))
  }
}

for(const name of names) {
  assert.ok(['short','portrait','full','rescue','probe'].includes(name),'Unknown take')
  const path=join(dir,name)
  const v=await json(path+'.json'), a=await json(path+'-mix.json')
  assert.equal(v.name,name)
  assert.equal(a.name,name)
  assert.equal(v.fps,60)
  assert.equal(v.fps,a.fps)
  assert.equal(v.skip,a.skip)
  assert.equal(v.encoded,a.frames)
  assert.equal(a.samples,800*v.encoded)
  assert.equal(a.sampleRate,48000)
  checkCues(v,a.events)
  assert.equal(a.channels,2)
  assert.equal(a.bits,24)
  assert.equal((await stat(path+'.wav')).size,44+6*a.samples)
  assert.ok(a.maxHydraulicError<1e-7 && a.maxTickSkewMs<3 && a.maxCueSkewMs<3)
  // A previous take can have the same length and different performances.
  assert.match(v.traceSha256,/^[a-f0-9]{64}$/,'Missing recording trace digest')
  assert.equal(a.traceSha256,v.traceSha256,'Picture and sound used different traces')
  assert.equal(await fileSha256(path+'.wav'),a.wavSha256,'WAV differs from the mix')
  assert.equal(await fileSha256(path+'.h264'),v.rawSha256,'Video differs from the recording')

  // Annex B lacks container timestamps. WebCodecs was checked for in-order
  // output, so both presentation and decode clocks can advance by 1/60 s.
  // Preserving the elementary stream keeps the browser's exact color tags.
  await ffmpeg(['-loglevel','error','-framerate','60','-i',path+'.h264',
    '-channel_layout','stereo','-i',path+'.wav','-map','0:v:0','-map','1:a:0',
    '-c:v','copy','-bsf:v','setts=pts=N/(60*TB):dts=N/(60*TB):duration=1/(60*TB)',
    '-video_track_timescale','60000','-c:a','aac','-b:a','256k',
    '-movflags','+faststart','-y',path+'.mp4'])
  // Each filter prints a single observation in several writes. Keep their
  // stderr streams separate so concurrent decoders cannot interleave lines.
  const decode=await ffmpeg(['-xerror','-i',path+'.mp4','-map','0:v:0',
    '-vf','showinfo=checksum=0','-fps_mode','passthrough','-f','null','-'])
  assert.ok(/config in time_base: 1\/60000, frame_rate: 60\/1/.test(decode),'Wrong video timebase')
  let count=0
  for(const match of decode.matchAll(/\bn:\s*(\d+) pts:\s*(-?\d+) [^\n]+? s:(\d+)x(\d+) /g)) {
    const [,frame,pts,width,height]=match.map(Number)
    assert.equal(frame,count,'Missing decoded frame')
    assert.equal(pts,1000*frame,'Presentation timestamp drift')
    assert.equal(width,v.width)
    assert.equal(height,v.height)
    count++
  }
  assert.equal(count,v.encoded,'Decoded frame count')
  // Check the decoded AAC clock too. A final AAC access unit can carry
  // fewer than one block of padding beyond the last requested sample.
  const audio=await ffmpeg(['-xerror','-i',path+'.mp4','-map','0:a:0',
    '-af','ashowinfo,ebur128=peak=true:framelog=verbose','-f','null','-'])
  assert.ok(/Audio: aac .*48000 Hz, stereo/.test(audio),'Missing stereo AAC track')
  let decodedSamples=0
  for(const match of audio.matchAll(/\bpts:\s*(-?\d+) [^\n]*?rate:48000 nb_samples:(\d+)/g)) {
    const [,pts,n]=match.map(Number)
    assert.equal(pts,decodedSamples,'Missing or out-of-order AAC samples')
    decodedSamples+=n
  }
  assert.ok(decodedSamples>=a.samples && decodedSamples<a.samples+1024,'Decoded audio length')
  const loudness=Number(audio.match(/\bI:\s*([-.\d]+) LUFS/)?.[1])
  const peak=Number(audio.match(/\bPeak:\s*([-.\d]+) dBFS/)?.[1])
  assert.ok(Number.isFinite(loudness) && loudness>-60 && peak<-.1,'Silent or clipped track')
  const report={name,source:v.source,width:v.width,height:v.height,frames:count,fps:v.fps,
    renderWidth:v.width*(v.scale??1),renderHeight:v.height*(v.scale??1),
    seconds:count/v.fps,allPresentationTimesVerified:true,audio:'AAC-LC 48 kHz stereo',
    integratedLUFS:loudness,truePeakDBTP:peak,sampleRate:a.sampleRate,samples:a.samples,
    decodedSamples,aacPadding:decodedSamples-a.samples,allAudioTimesVerified:true,
    maxCueSkewMs:a.maxCueSkewMs,maxTickSkewMs:a.maxTickSkewMs,
    maxHydraulicError:a.maxHydraulicError,traceSha256:v.traceSha256,
    bytes:(await stat(path+'.mp4')).size,sha256:await fileSha256(path+'.mp4')}
  await writeFile(path+'-delivery.json',JSON.stringify(report,null,2)+'\n')
  console.log(name,count+' frames verified',loudness+' LUFS',peak+' dBTP')
}
