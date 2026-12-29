// Regenerate the two-channel lunar material from the instrument tables.
// Run from project root with node tools/sky/lunar.mjs /path/to/tables [--verify].
// See docs/CREDITS.md. The original raw gridded numbers are never served.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { endianness } from 'node:os'

const folder=process.argv[2]
const verify=process.argv.includes('--verify')
if(!folder)throw Error('Supply the folder containing LDAM and LDEM tables')
if(endianness()!=='LE')throw Error('LOLA table reader requires a little-endian host')
const origin='https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/'
async function table(path,expected,Type,perDegree) {
  const name=path.split('/').pop()
  const bytes=await readFile(join(folder,name))
  const code=createHash('sha256').update(bytes).digest('hex')
  if(code!==expected)throw Error('Check input file against '+origin+path)
  const data=new Type(bytes.buffer,bytes.byteOffset,bytes.length/Type.BYTES_PER_ELEMENT)
  const w=360*perDegree,h=180*perDegree
  if(data.length!==w*h)throw Error('Wrong number of samples for '+name)
  // Both archives register the pixel centre, positive east, in [0,360)°.
  return (lon,lat)=>{
    const u=(lon*perDegree-.5+w)%w
    const v=Math.max(0,Math.min(h-1.00001,(90-lat)*perDegree-.5))
    const x=Math.floor(u),y=Math.floor(v)
    const a=u-x,b=v-y,i=y*w+x,j=y*w+(x+1)%w
    return (1-b)*((1-a)*data[i]+a*data[j])+b*((1-a)*data[i+w]+a*data[j+w])
  }
}

const albedo=await table('float_img/ldam_10_float.img',
  '6a14cac07b26e3d2c8576823e20c7f4aa47afb0b65ba55df11cf67e64c7b3761',Float32Array,10)
const height=await table('img/ldem_16.img',
  'a511e40d7a3ea3275945b4da2a1df377133264fab0be94b7434b1cf8907254cb',Int16Array,16)
const deg=180/Math.PI, radius=1737400
const byte=x=>Math.max(0,Math.min(255,Math.round(255*x)))
// A modest obliquity and libration. Camera rotation never rotates a crater.
const angle=13/deg, cs=Math.cos(angle),sn=Math.sin(angle)
const lat0=-3/deg, cl=Math.cos(lat0),sl=Math.sin(lat0)

function pack(size) {
  const out=Buffer.alloc(size*size*2)
  const samples=4, northOffset=[.25,-.75,.75,-.25]
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    let color=0,relief=0
    const u=(i+.5)*2/size-1,v=(j+.5)*2/size-1
    if(u*u+v*v>1.11)continue
    for(let k=0;k<samples;k++){
      // Rotate a four-sample quadrature grid to reduce polar aliasing.
      const a=u+(k-1.5)*.5/size,b=v+northOffset[k]/size
      const fit=1/Math.sqrt(Math.max(1.00001,a*a+b*b+.00001))
      const x=(cs*a-sn*b)*fit, y=(sn*a+cs*b)*fit
      const z=Math.sqrt(Math.max(0,1-x*x-y*y))
      const lon=deg*Math.atan2(x,cl*z-sl*y)+3.7
      const lat=deg*Math.asin(cl*y+sl*z)
      const mpp=radius*2/size
      // Half-metre height units. Compute a local east/north slope in metres
      // per metre at a physical offset, preserving the small crater rims.
      const step=Math.max(radius/deg/16,mpp*.46)
      const dLat=step/radius*deg
      const dLon=dLat/Math.max(.06,Math.cos(lat/deg))
      const east=height(lon+dLon,lat),west=height(lon-dLon,lat)
      const north=height(lon,lat+dLat),south=height(lon,lat-dLat)
      const slope=((east-west)*.625+(north-south)*.781)/(4*step)
      const crown=(4*height(lon,lat)-east-west-north-south)/(8*step)
      color+=albedo(lon,lat)
      relief+=Math.tanh(-3.55*slope+4.35*crown)
    }
    const offset=(j*size+i)*2
    out[offset]=byte((color/samples-.11)/.325)
    out[offset+1]=byte(.5+.5*relief/samples)
  }
  return out
}

for (const [n,name] of [[576,'lunar'],[288,'lunar-low']]){
  const data=pack(n),file=new URL('../../public/sky/'+name+'.bin',import.meta.url)
  if(verify) {
    if(!(await readFile(file)).equals(data))throw Error('Lunar bake differs for '+name)
  } else await writeFile(file,data)
  console.log(name,n,data.byteLength,createHash('sha256').update(data).digest('hex'))
}
