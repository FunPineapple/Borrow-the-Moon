// The six fitted rooms use coordinates relative to their own sash.
// Project the silhouettes onto the static bulb's ray. Each penumbra
// narrows at contact and broadens with distance from the receiver.
export const windowShade=/* glsl */ `
  float shadeObjects(vec3 p,vec3 lamp,float id) {
    float clear=1.;
    float radius=.06;
    float level=0.;
    vec4 board=vec4(0.);
    if(id<4.5){
      // The wool slopes above the solid seat. Stop at the wood so the
      // higher end of the cushion cannot eclipse its own front edge.
      board=vec4(-.4183,-1.06,.3145,.245);
      level=-.539;
      radius=.089;
    }else if(id<5.5){
      board=vec4(-.0042,-.525,.398,.22);
      level=-.289;
      radius=.04;
      // Both bottles stand to the left of the oil lamp. Project onto
      // their centre planes together and keep a little transmitted light.
      if(p.x<-.1712 && p.y<-.012){
        vec2 run=vec2(-.1712,-.2922)-p.x;
        vec2 t=run/(lamp.x-p.x);
        vec2 y=p.y+(lamp.y-p.y)*t;
        vec2 z=p.z+(lamp.z-p.z)*t;
        vec2 r=vec2(.044-.026*smoothstep(-.153,-.115,y.x),
                    .034+.006*smoothstep(-.289,-.148,y.y));
        vec2 d=max(abs(z+vec2(.386,.430))-r,y+vec2(.043,.148));
        d=max(d,max(-.289-y,.004-run));
        vec2 w=.004+radius*max(t,vec2(0.));
        vec2 through=smoothstep(-w,w,d);
        clear=.23+.77*min(through.x,through.y);
      }
    }else if(id<6.5){
      // Shear the top plane of the handrail flat. Its run is 1.125,
      // with a .352 drop and a .545 return toward the far corner.
      float below=-.015-p.y-(.352/1.125)*(p.x+.465);
      if(below>.001) {
        float above=lamp.y+.015+(.352/1.125)*(lamp.x+.465);
        float t=below/(below+above);
        vec2 at=mix(p.xz,lamp.xz,t);
        float across=at.y+.765+(.545/1.125)*(at.x+.465);
        float d=max(abs(at.x-.0975)-.5625,abs(across)-.036);
        float w=.004+.072*t;
        clear=smoothstep(-w,w,d);
      }
    }else if(id<7.5){
      board=vec4(-.177,-.6375,.203,.1825);
      level=-.19;
      // The blanket spans the rear of the room. Its long edge is the
      // first interruption for rays reaching the floor behind the bed.
      if(p.y<-.041 && p.z<-.978){
        float t=(-.04-p.y)/(lamp.y-p.y);
        vec2 d=abs(mix(p.xz,lamp.xz,t)+vec2(.275,1.419))-vec2(.985,.441);
        float w=.004+.061*t;
        clear=smoothstep(-w,w,max(d.x,d.y));
      }
    }else{
      radius=.037;
      // The eastern shelf receives light from below. Elsewhere both
      // attic floors step down behind the same deep window seat.
      if(id>8.5 && p.y>.096){
        board=vec4(-.202,-.296,.138,.106);
        level=.095;
      }else{
        board=vec4(0.,-.292,.34,.158);
        level=-.32;
      }
    }
    float h=level-p.y;
    if(id!=6. && h*(lamp.y-level)>0. && abs(h)>.001){
      float t=h/(lamp.y-p.y);
      vec2 edge=abs(mix(p.xz,lamp.xz,t)-board.xy)-board.zw;
      float w=.004+radius*t;
      clear=min(clear,smoothstep(-w,w,max(edge.x,edge.y)));
    }
    return clear;
  }
`
