// Rebuild with node tools/sky/stratus.mjs from the project directory.
// Requires Playwright and Google Chrome with WebGL2. No model or input assets.
// The atlas records transport coefficients. Chrome's WebP encoder and GPU
// float arithmetic can vary by platform. The release maps pin the shipped
// version. Add --verify for a byte-for-byte check on the original setup.
import windowsChromeQA from '../windowsChromeQA.mjs'
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { artOutput } from '../artwork.mjs'

const verify = process.argv.includes('--verify')
const output = artOutput('sky/')
if(!verify)await mkdir(output,{recursive:true})
const browser = await chromium.launch(windowsChromeQA({ channel:'chrome', headless:true }))
try {
  const page = await browser.newPage()
  page.on('console', e => console.log(e.text()))
  const images = await page.evaluate(bake)
  for(const [name,image] of Object.entries(images)) {
    const bytes = Buffer.from(image.split(',')[1],'base64')
    console.log(name,bytes.length,'bytes')
    if(!image.startsWith('data:image/webp;'))throw new Error('WebP encoder unavailable')
    const file = new URL(name,output)
    if(verify) {
      const original=await readFile(file)
      if(!original.equals(bytes))throw new Error('Local bake differs from '+name)
    } else await writeFile(file,bytes)
  }
} finally {
  await browser.close()
}

function bake() {
  const edge = 128, count = edge**3
  let seed = 41791
  function rng() {
    seed = (Math.imul(seed,1664525)+1013904223) | 0
    return (seed>>>0) / 4294967296
  }
  const tile = new Uint8Array(count*4)
  for(let i=0;i<tile.length;i++) tile[i]=rng()*256

  // Periodic cellular field. The valleys erode the edges of the cloud banks.
  const sites = new Float32Array(16**3*3)
  for(let i=0; i<sites.length; ++i) sites[i]=.13+.74*rng()
  for(let i=0; i<count; i++) {
    const x=(i&127)/8, y=(i>>7&127)/8, z=(i>>14)/8
    let r=1
    for(let a=(x|0)-1;a<=(x|0)+1;a++)
      for(let b=(y|0)-1;b<=(y|0)+1;b++)
        for(let c=(z|0)-1;c<=(z|0)+1;c++) {
          const k = ((a&15) + (b&15)*16 + (c&15)*256)*3
          const dx=x-(a+sites[k]),dy=y-(b+sites[k+1]),dz=z-(c+sites[k+2])
          r=Math.min(r,dx*dx+dy*dy+dz*dz)
        }
    tile[i*4+2] = Math.round(255*(1-Math.sqrt(r)))
  }

  const width = 8192, height = 896
  const canvas = document.createElement('canvas')
  const buffer = document.createElement('canvas')
  canvas.width=1024; canvas.height=height
  buffer.width=width; buffer.height=height
  const ctx=buffer.getContext('2d',{alpha:false})
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true})
  if(!gl)throw new Error('WebGL2 required to regenerate cloud transport')
  const volume=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_3D,volume)
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,edge,edge,edge,0,gl.RGBA,gl.UNSIGNED_BYTE,tile)
  const program=gl.createProgram()
  function attach(kind,source) {
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    void main(){
      gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);
    }`)
  attach(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform highp sampler3D volume;
    uniform float offset;
    out vec4 channels;
    const float radius=6371.;
    const float altitude=1.35;
    const float depth=.64;
    const vec3 towards=vec3(-.288,.071,-.955);
    vec4 weather(vec3 p){return textureLod(volume,p/128.,0.);}
    float density(vec3 p){
      float h=(p.y+dot(p.xz,p.xz)/(2.*radius)-altitude)/depth;
      if(h<0. || h>1.)return 0.;
      vec3 q=vec3(p.x*.295, h*.57, p.z*.315) + vec3(22.8,5.6,64.9);
      vec4 warp=weather(vec3(q.x*2.53,6.,q.z*2.53));
      q.y+=.39*(warp.a-.5);
      h+=.31*(warp.b-.5)+.118*(weather(q*10.4).g-.5);
      vec4 major=weather(q);
      q+=.47*(major.arg-.5);
      float cloud = .43*major.r + .254*weather(q*2.15).g +
        .15*weather(q*4.42).a + .092*weather(q*9.5).r + .066*weather(q*21.2).a;
      float top = .72+.19*(major.g-.5);
      cloud -= .29*smoothstep(.48,top+.26,h) + .23*(1.-smoothstep(.04,.35,h));
      vec3 swell=p*vec3(.117,.208,.144);
      float erode=.135*weather(swell*128.*.92).b+.077*weather(swell*344.).b+
        .047*weather(swell*929.).b+.032*weather(swell*2029.).g;
      return smoothstep(.551,.632,cloud+erode-.155)*smoothstep(0.,.14,h)*(1.-smoothstep(.80,1.,h));
    }
    float opticalPath(vec3 p) {
      float n = density(p+towards*.036)*.07;
      n += density(p+towards*.124)*.115;
      n += density(p+towards*.305)*.23;
      n += density(p+towards*.63)*.43;
      n += density(p+towards*1.26)*.82;
      n += density(p+towards*2.51)*1.6;
      return n*8.5;
    }
    float travel(float h,float y) {
      float dy=radius*y;
      return 2.*radius*h/(sqrt(dy*dy+2.*radius*h)+dy);
    }
    void main() {
      vec2 uv = vec2((gl_FragCoord.x+offset)/8192.,gl_FragCoord.y/896.);
      float angle=(uv.x-.5)*6.28318530718;
      float y=.70*uv.y*mix(.56,1.,uv.y);
      vec3 ray=vec3(sin(angle)*sqrt(1.-y*y),y,-cos(angle)*sqrt(1.-y*y));
      float start=travel(altitude,y);
      float ds=(travel(altitude+depth,y)-start)/80.;
      float transmit=1.;
      float direct=0., ambient=0.;
      for(int j=0;j<80;j++) {
        vec3 p = ray*(start+(float(j)+.5)*ds);
        float rho=density(p);
        if(rho<.001)continue;
        float h=(p.y+dot(p.xz,p.xz)/(2.*radius)-altitude)/depth;
        float opacity=transmit*(1.-exp(-8.5*rho*ds));
        float t=opticalPath(p);
        // Direct transmission plus two broader, increasingly softened
        // scattering lobes. The live shader applies the spectral colors.
        direct += opacity*(.64*exp(-t)+.24*exp(-.29*t)+.12*exp(-.082*t));
        ambient += opacity*max(0.,.15+.9*h-.16*rho);
        transmit -= opacity;
        if(transmit<.005)break;
      }
      channels=vec4(sqrt(direct),1.-transmit,sqrt(ambient),1.);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u=gl.getUniformLocation(program,'offset')
  for(let x=0;x<width;x+=canvas.width) {
    gl.uniform1f(u,x)
    gl.drawArrays(gl.TRIANGLES,0,3)
    ctx.drawImage(canvas,x,0)
    const error = gl.getError()
    if(error)throw new Error('WebGL error '+error)
  }
  // Check opacity coverage and the wrapped azimuth before encoding. Small
  // numerical differences between GPUs should leave these broad bounds intact.
  const data=ctx.getImageData(0,0,width,height).data
  let sum=0, variation=0, join=0
  for(let y=0;y<height;y++) {
    const row=y*width*4+1
    join+=Math.abs(data[row]-data[row+4*(width-1)])
    for(let x=0;x<width;x++) {
      const i=row+x*4
      sum+=data[i]
      if(x>0)variation+=Math.abs(data[i]-data[i-4])
    }
  }
  const coverage=sum/(width*height*255)
  const seam=join*(width-1)/variation
  console.log('Mean opacity '+coverage.toFixed(3)+', wrap gradient / mean '+seam.toFixed(2))
  if(!(coverage>.10 && coverage<.85 && seam<4.5))throw new Error('Cloud continuity check failed')
  const small=document.createElement('canvas')
  small.width=width/2; small.height=height/2
  const scale=small.getContext('2d',{alpha:false})
  scale.imageSmoothingQuality='high'
  scale.drawImage(buffer,0,0,small.width,small.height)
  return {
    'stratus.webp':buffer.toDataURL('image/webp',.86),
    'stratus-low.webp':small.toDataURL('image/webp',.82),
  }
}
