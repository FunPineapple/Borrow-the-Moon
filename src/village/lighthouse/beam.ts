import {
  AddEquation, CustomBlending, CylinderGeometry, Mesh, OneFactor, OneMinusDstColorFactor,
  ShaderMaterial, type BufferGeometry, type Vector4,
} from 'three'

// Metres from the clock's pinnacle to the lamp, including the church's
// parent transform in landmarks(). Both tiers share the same pitched roof.
export const clockRoof = { toLamp: [15.18, .08, .90], rise: 1.55, run: 1.67 } as const

/** A finite shaft of light in the marine haze. Its envelope is only a raster
 * bound. Each fragment follows the sightline through the luminous section. */
export function beamVolume(low: boolean, phase: { value: Vector4 }): Mesh<BufferGeometry, ShaderMaterial> {
  // Cut the faint tail before it can overtake a camera crossing the quay.
  const length = 37, lens = .88, radius = .46, spread = .135
  const geometry = new CylinderGeometry(radius + spread*length, radius + spread*lens,
    length-lens, low ? 16 : 28, 1, false)
  geometry.translate(0, (length+lens)/2, 0).rotateZ(-Math.PI / 2)
  const p = geometry.attributes.position
  for (let i=0; i<p.count; i++) p.setY(i,p.getY(i)-.025*p.getX(i))
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const material = new ShaderMaterial({
    uniforms: { phase },
    transparent: true, depthWrite: false,
    // Like the signal in the channel, scatter into the available headroom.
    blending: CustomBlending, blendSrc: OneMinusDstColorFactor, blendDst: OneFactor, blendEquation: AddEquation,
    defines: low ? { LEAN_SHAFT: 1 } : {},
    vertexShader: /* glsl */ `
      varying vec3 point, ray;
      void main() {
        point = position;
        ray = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 point, ray;
      uniform vec4 phase;
      const float extent=${length}.0, lens=${lens}, initial=${radius}, slope=${spread};
      float radius(float x) {
        return initial+slope*x;
      }

      const vec3 lamp=vec3(${clockRoof.toLamp.join(',')});
      const float eave=${clockRoof.run}, rise=${clockRoof.rise}, pitch=rise/eave;
      vec3 entry, stepRay;
      vec3 world(vec3 v) {
        vec2 site=phase.xy*v.x+vec2(-phase.y,phase.x)*v.z;
        return vec3(site.x,v.y,site.y);
      }
      #ifndef LEAN_SHAFT
      vec2 wave0, waveStep;
      vec2 waves(vec3 v) {
        return vec2(dot(v,vec3(.32,.91,.17)),dot(v,vec3(-.57,1.46,.39)));
      }
      #endif
      float largest(vec4 v) { return max(max(v.x,v.y),max(v.z,v.w)); }
      // Interval in metres inside four planes p + t*d <= 0.
      vec2 clip4(vec4 p, vec4 d) {
        vec4 t=p/max(abs(d),vec4(.00001));
        return vec2(largest(mix(t,vec4(-1000.),greaterThan(d,vec4(0.)))),
                   -largest(mix(t,vec4(-1000.),lessThan(d,vec4(0.)))));
      }
      vec2 square(vec2 mid,vec2 halfSpan) {
        vec2 lo=mid-halfSpan, hi=mid+halfSpan;
        return vec2(max(lo.x,lo.y),min(hi.x,hi.y));
      }
      // Preserve the full coverage of a ray crossing a joint between
      // adjacent solids, even if the nearer interval is very short.
      vec2 firstSolid(vec2 a,vec2 b) {
        if(a.x>=a.y) return b;
        if(b.x>=b.y) return a;
        if(a.y<b.x) return a;
        if(b.y<a.x) return b;
        return vec2(min(a.x,b.x),max(a.y,b.y));
      }
      float profile(vec2 offset) {
        float rim=max(0.,1.-dot(offset,offset));
        // The waist throws a compact core. Prisms above and below it
        // return a broader skirt into the same aperture.
        return rim*(.30+.70*rim);
      }

      // Stop at the first visible face. Keep the entire stone interval
      // until its coverage is known, even as the cone moves through it.
      float belfry(vec3 d, vec2 h, vec2 dh, inout float span, inout float through) {
        vec3 p=lamp+entry, v=stepRay;
        if(abs(p.x*v.z-p.z*v.x)>1.85*(abs(v.x)+abs(v.z))) return 0.;
        // Include subpixel coverage of the depth-tested silhouette.
        // On the harbor rail half a pixel is roughly 15 to 55 mm.
        // Measure at the clock, independent of the moving cone entrance.
        float pad=clamp(.00055*(length(ray)-dot(p,v)),.015,.055);
        vec4 sides=vec4(p.xz,-p.xz), speed=vec4(v.xz,-v.xz);
        // The seams project 15 mm near the ridge and 48 mm past
        // the slates at the eave. The cornice below steps back again.
        float lip=rise/(eave+.048);
        vec2 slate=clip4(p.y-.016-pad+lip*sides,v.y+lip*speed);
        vec2 inv=1./max(abs(v.xz),vec2(.00001,.0001));
        vec2 mid=p.xz*mix(inv,-inv,greaterThanEqual(v.xz,vec2(0.)));
        vec2 stone=square(mid,(1.455+.65*pad)*inv);
        vec2 coping=square(mid,(1.535+.65*pad)*inv);
        vec2 cornice=square(mid,(1.6+.65*pad)*inv);
        // All playable views look up at the clock from the harbor.
        float up=1./max(.00001,v.y);
        float overhang=(-rise-.012-p.y)*up;
        slate.x=max(slate.x,overhang);
        cornice.x=max(cornice.x,(-1.735-pad-p.y)*up);
        cornice.y=min(cornice.y,overhang);
        coping.x=max(coping.x,(-2.063-pad-p.y)*up);
        coping.y=min(coping.y,overhang);
        stone.y=min(stone.y,overhang);
        vec2 hit=firstSolid(firstSolid(stone,coping),firstSolid(cornice,slate));
        float cover=smoothstep(0.,.036,hit.y-hit.x);
        float t=cover>0.?hit.x:1000.;
        // The four finials stand proud of the eaves. Measure the taper
        // at closest approach in plan and include the projected top rim.
        float vane=mid.y;
        vec2 posts=vane+vec2(-1.398,1.398)*inv.y;
        vec2 atX=p.x+posts*v.x;
        vec2 offset=atX-mix(vec2(-1.398),vec2(1.398),greaterThanEqual(atX,vec2(0.)));
        float planar=inversesqrt(max(.00001,dot(v.xz,v.xz)));
        posts-=offset*(v.x*planar*planar);
        vec2 y=p.y+posts*v.y;
        vec2 x=abs(offset)*(abs(v.z)*planar);
        vec2 widths=.045+.145*clamp(-1.182-y,0.,.42);
        vec2 edge=max(max(x-widths,y+1.182-.045*v.y*planar),-1.57-y)-pad;
        float post=1.-smoothstep(0.,.028,min(edge.x,edge.y));
        float pin=(edge.x<edge.y?posts.x:posts.y)-.045*planar;
        bool iron=false;
        // A sliver of the roof can overlap the metal's silhouette.
        // Keep the stronger coverage at the joint.
        if(post>0. && (pin<t || post>cover)) {
          t=pin;
          cover=max(cover,post);
          iron=true;
        }
        // Tapered spindle, horizontal bar, arrow and swallowtail.
        vec2 vanePoint=p.xy+vane*v.xy;
        if((vane<t || cover<1.) && abs(vanePoint.x)<.48 && vanePoint.y>-.065) {
          float a=vanePoint.x, b=abs(vanePoint.y-.23);
          float pole=max(abs(a)*abs(v.z)-.075+.074*vanePoint.y,vanePoint.y-.4);
          float bar=max(abs(a)-.29,b-.041);
          float head=max(-a-.415,max(a+.22,b-.5*(a+.42)));
          float tail=max(.16-a,max(a-.31,b-.045-.41*(a-.16)));
          float wing=1.-smoothstep(0.,.026,min(min(pole,bar),min(head,tail)));
          if(wing>0. && (vane<t || wing>cover)) {
            t=vane;
            cover=max(cover,wing);
            iron=true;
          }
        }
        cover*=smoothstep(.91,.944,-phase.x);
        if(cover==0.) return 0.;
        // A view under the eaves can see the far slope. Wait for the
        // shaft to clear it before handing the fine silhouette back
        // to native depth. Fade the integrated light at the edge.
        if(t<=0.) {
          float back=hit.y>hit.x?max(hit.y,t):t;
          through=1.-cover*smoothstep(-2.25,-.14,back);
          // At t=0 a partially covered pixel must still integrate the
          // same short chord as it did when the entrance was visible.
          float chord=mix(1.,through,smoothstep(-.6,0.,t));
          span*=chord;
          through/=max(.0001,chord);
          return 0.;
        }
        float u=t/max(.001,radius(point.x+t*d.x));
        if(u>=span) return 0.;
        span=mix(span,u,cover);

        // The south pitch sees the drum at a grazing angle. The west
        // pitch, with its back to the lamp, only sees foreground mist.
        vec3 q=p+t*v;
        float south=smoothstep(-.026,.026,q.z-abs(q.x));
        float incidence=(lamp.y+pitch*lamp.z)/(sqrt(1.+pitch*pitch)*length(lamp-q));
        float warmth=t>overhang ? south*(.16*sqrt(incidence)+.92*incidence) : 0.;
        if(iron) warmth=.057;
        return cover*profile(h+u*dh)*warmth;
      }

      // Project the clock's silhouette from the lamp. Intersect the
      // whole sightline with the shadow so individual fog samples never
      // flicker as they enter and leave it.
      vec4 shadowPlanes(vec3 site) {
        float west=-site.x;
        vec2 q=lamp.x*site.zy+west*lamp.zy;
        return vec4(q.x*vec2(1.,-1.)-eave*west,q.y+pitch*q.x*vec2(1.,-1.));
      }
      // Primitive of the optical profile along a chord. In coordinates
      // centered on closest approach the rim takes the form R*(1-z*z).
      // The factor R cancels in the blocked fraction, leaving f=.70*R.
      vec4 profileIntegral(vec4 z,float f) {
        vec4 s=z*z;
        return z*((.30+f)+s*((-.10-(2./3.)*f)+s*(.20*f)));
      }
      float transmission(float a,float b,float root,float span,float dx) {
        float at=-lamp.x-entry.x;
        if(at<=0. && stepRay.x>=0.) return 1.;
        vec2 t=clip4(shadowPlanes(entry),shadowPlanes(stepRay));
        float endT=radius(point.x)*span/max(.001,1.-slope*dx*span);
        if(stepRay.x<0.) t.x=max(t.x,at/min(-.00001,stepRay.x));
        else t.y=min(t.y,at/max(.00001,stepRay.x));
        t.x=max(t.x,0.);
        t.y=min(t.y,endT);
        if(t.x>=t.y) return 1.;
        vec2 u=t/(radius(point.x)+slope*dx*t);
        vec4 z=clamp((b+a*vec4(0.,span,u))/max(.00001,root),-1.,1.);
        vec4 F=profileIntegral(z,.70*min(1.,root*root/a));
        float blocked=clamp((F.w-F.z)/max(.00001,F.y-F.x),0.,1.);
        float west=-entry.x-.5*(t.x+t.y)*stepRay.x;
        float softness=.12+initial*max(0.,west/lamp.x-1.);
        return 1.-blocked*smoothstep(0.,softness,t.y-t.x);
      }

      float density(float u, vec2 h, vec2 dh, float x, float dx) {
        // Map normalized path length back to metres along the optical axis.
        float t=radius(x)*u/max(.001,1.-slope*dx*u);
        float along=x+dx*t;
        vec2 offset=h+dh*u;
        float fog=exp(-.028*along)*(1.-smoothstep(.58*extent,extent,along));
        #ifndef LEAN_SHAFT
        // Thin pockets of salt air stay in world space while the beam turns.
        vec2 w=wave0+t*waveStep;
        float sea=sin(w.x);
        fog*=1.+.123*sea+(.083+.058*sea)*sin(w.y+1.37*sea);
        #endif
        return profile(offset)*fog;
      }

      void main() {
        // The transformation u=t/(r+dr*t) straightens the ray in the
        // normalized cross-section. Its Jacobian supplies inverse-square
        // attenuation, also when looking head-on along the light.
        vec3 d=normalize(ray);
        float x=point.x;
        float r=radius(x);
        vec2 h=(point.yz+vec2(.025*x,0.))/r;
        vec2 dh=(d.yz+vec2(.025*d.x,0.))-slope*d.x*h;
        float a=max(1.e-8,dot(dh,dh)), b=dot(h,dh);
        float c=max(0.,1.-dot(h,h));
        float root=sqrt(b*b+a*c);
        float side=b>0. ? c/max(root+b,1.e-8) : (root-b)/a;
        float cap=d.x>0. ? extent : lens;
        float span=min(side,abs(cap-x)/max(1.e-7,abs(d.x)*radius(cap)));
        entry=world(point);
        stepRay=world(d);
        // Only the westward sector can touch the clock or its shadow.
        float surface=0., through=1.;
        if(phase.x<-.91) {
          surface=belfry(d,h,dh,span,through);
          through*=transmission(a,b,root,span,d.x);
        }
        #ifndef LEAN_SHAFT
        wave0=waves(entry);
        waveStep=waves(stepRay);
        #endif
        // Three Gauss-Legendre nodes integrate the quartic beam exactly
        // in uniform air. Only the slower changes in haze are approximate.
        float sum=.277778*(density(span*.112702,h,dh,x,d.x)+density(span*.887298,h,dh,x,d.x))
                  +.444444*density(span*.5,h,dh,x,d.x);
        sum*=through;
        float view=clamp(.025*d.y-d.x,-1.,1.);
        float forward=inversesqrt(1.16-.80*view);
        float angular=.65+.19*forward*forward*forward;
        float flux=phase.z*(3.-phase.z*(3.-phase.z));
        float light=1.-exp(-1.43*flux*span*sum*angular/r);
        vec3 radiance=mix(vec3(1.12,.108,.008),vec3(1.12,.325,.075),light*light);
        // A sightline down the beam should still pick out the lit drum.
        float veil=.92-.26*smoothstep(.88,1.,view);
        gl_FragColor=vec4(radiance,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb*=veil*light+phase.z*surface;
      }`
  })
  return new Mesh(geometry, material)
}
