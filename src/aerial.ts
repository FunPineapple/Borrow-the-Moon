import { getWeather } from './sky/weather'
import { Matrix4, Vector3, Vector4 } from 'three'
import type { Context } from './api'

export function seaAir() {
  const uniforms = {
    eyeToWorld:{value:new Matrix4()}, lens:{value:new Vector4()},
    toLantern:{value:new Vector3()}, directionOfMoon:{value:new Vector3()},
    tide:{value:0}, evening:{value:0},
  }
  return {
    uniforms,
    update({camera,keeper,moonPosition,story,sim,scene}: Context) {
      const p = camera.projectionMatrix.elements
      uniforms.lens.value.set(1/p[0], 1/p[5], camera.near, camera.near/camera.far)
      uniforms.eyeToWorld.value.copy(camera.matrixWorld)
      uniforms.toLantern.value.subVectors(keeper.lantern,camera.position)
      uniforms.directionOfMoon.value.subVectors(moonPosition,camera.position).normalize()
      uniforms.evening.value=getWeather(scene)?.dusk.value??story?.dusk??0
      uniforms.tide.value=sim.sea
    },
  }
}

// An optical thickness estimate in the last few metres above the tide.
// The primary depth sample already includes the visible surface of the sea.
export const airGLSL = /* glsl */ `
  uniform float evening, tide;
  uniform vec3 directionOfMoon, toLantern;
  uniform mat4 eyeToWorld;
  vec3 throughAir(vec3 c, float center) {
    float len = length(airRay);
    vec3 dir = airRay/len;
    float depth = len*center;
    // Integrate an exponential density between the eye and the first hit.
    // The furthest sea and sky already include the offshore fog banks.
    float span = min(depth,148.);
    float a = max(0.,eyeToWorld[3].y-tide)*.138;
    float b = max(0.,eyeToWorld[3].y-tide+dir.y*span)*.138;
    float air = abs(a-b)<.007 ? exp(-.5*(a+b)) : (exp(-a)-exp(-b))/(b-a);
    float tau = .0038*air*span*(1.-smoothstep(98.,205.,depth));
    float forward = max(0.,dot(dir,directionOfMoon));
    float glow = pow(forward,27.);
    vec3 twilight = vec3(.448,.381,.509) + glow*vec3(.477,.289,.154);
    vec3 night = vec3(.263,.301,.464) + glow*vec3(.246,.237,.297);
    c=mix(c,mix(twilight,night,evening),1.-exp(-tau));

    // Single scattering by a spherical practical. The inverse-square
    // integral stops at the nearest surface, including the keeper's coat.
    float along=dot(toLantern,dir);
    if(along>.0) {
      vec3 rejection=toLantern-along*dir;
      float d2=dot(rejection,rejection);
      if (d2<4.) {
        float r=sqrt(d2+.018);
        float cone=(atan((depth-along)/r)+atan(along/r))/r;
        vec3 warmth=vec3(1.,.555,.185)*.011*cone*exp(-d2*1.84);
        c+=warmth*(1.-c);
      }
    }
    return c;
  }
`
