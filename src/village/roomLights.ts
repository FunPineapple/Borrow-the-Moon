import { landingShade } from './interior'
import { leftLight, rightLight } from './kitchen'
import { sashActorGLSL } from './sashActor'
import { windowShade } from './windowShade'

// The ground-floor pair are reached by the hand light. Upstairs lights
// answer the bell, first the stair, then the far room and the dormers.
export const sashVertex=/* glsl */ `
  if(room>=4.) {
    vec3 local=(intoKitchen*vec4(position,1.)).xyz-vec3(1.4762,-3.2,0.);
    passage=vec4(local,room);
    vColor.rgb=color.rgb*(1.+.38*lift);
  }
`

// The chimney is open at the front. Lower the unlit flame entirely
// behind the brass collar, then let it grow from the wick. Preserve
// its full coordinates for the colour gradient as it comes alight.
export const wickVertex=/* glsl */ `
  if(room==5. && roomArrival<${rightLight}+.48 && color.r>.52) {
    vec2 stem=passage.xz-vec2(1.601,-.458);
    if(dot(stem,stem)<.000484 && abs(passage.y-1.229)<.038) {
      float growth=smoothstep(${rightLight},${rightLight}+.48,roomArrival);
      transformed.y-=.86*(passage.y-1.154)*(1.-growth);
    }
  }
`

export const sashFragment=/* glsl */ `
  uniform float roomArrival,answerTime,welcomeTime,homeLight;
  uniform sampler2D dormerArt;
  uniform float dormerReady;
  uniform mat4 intoKitchen;
  ${landingShade}
  ${sashActorGLSL}
  ${windowShade}

  // The fascia is set back behind the stone face. Dormer lamps and
  // furniture are built from that rear plane, not from the front wall.
  vec3 sashOrigin(float id) {
    if(id>=8.)return vec3(id==8.?-1.1428:1.1858,4.987529,-.3648);
    return vec3(id==4.||id==6.?-1.4762:1.4762,id<6.?1.21:3.2,0.);
  }

  vec3 sashLamp(float id) {
    if(id==4.)return vec3(.2892,.42,-.90);
    if(id==5.)return vec3(.1248,.014,-.458);
    if(id==6.)return vec3(.224,.538,-.94);
    if(id==7.)return vec3(-.238,.055,-.637);
    if(id==8.)return vec3(-.175,.17,-.36);
    return vec3(.04,.035,-.225);
  }

  float roomPower(float id,float x) {
    if(id<6.) {
      float at=id==4.?${leftLight}-.09-.69*clamp(x,-.345,.345):${rightLight};
      return smoothstep(at,at+.68,roomArrival);
    }
    float at=id==6.?0.:id==7.?.55:1.36;
    return homeLight*smoothstep(at,at+.48,answerTime);
  }

  // Radius at lower and upper binding, and the two bindings' heights
  // relative to the flame. The western sitting room has a bare globe.
  vec4 diffuser(float id) {
    if(id==6.)return vec4(.168,.094,-.045,.156);
    if(id==7.)return vec4(.125,.080,-.061,.112);
    if(id==8.)return vec4(.111,.031,.001,.081);
    return vec4(.085,.058,-.040,.071);
  }

  // Work in the chimney's own frame. The flame grows from the wick,
  // with its hottest part low in the curved, leaning envelope.
  vec3 chimney(vec3 d,vec2 view,vec3 paint,float power,float r2) {
    float across=dot(d.xz,vec2(view.y,-view.x));
    vec3 glow=vec3(0.);
    if(d.y<.044 && r2<.000484) {
      if(paint.r<.52) glow=paint*(vec3(.16)+power*vec3(2.1,.52,.13));
      else {
        float lean=.007*smoothstep(-.006,.042,d.y);
        vec2 h=vec2(69.*(across-lean),24.*(d.y+.004));
        float heat=1.-smoothstep(.012,1.18,dot(h,h));
        glow=paint*power*(vec3(.81,.206,.035)+vec3(2.41,1.44,.43)*heat);
      }
    }else{
      float side=abs(across)*inversesqrt(.00001+r2);
      float arc=smoothstep(.48,.93,side);
      float lip=smoothstep(.19,.197,d.y);
      float heat=power/(1.+710.*d.y*d.y+1080.*across*across);
      glow=mix(vec3(.013,.018,.027),vec3(.176,.077,.032),power);
      glow+=vec3(1.15,.44,.082)*heat+paint*(.09+.55*arc*arc+.37*lip)*vec3(.58,.78,1.);
    }
    return glow;
  }

  vec3 windowReturn(vec3 paint,vec3 q,float id,vec3 n,vec3 dx,vec3 dy) {
    vec3 origin=sashOrigin(id),p=q-origin,lamp=sashLamp(id);
    bool dormer=id>=8.;
    float power=roomPower(id,p.x);
    vec3 ray=(lamp-p)*scaleRoom;
    float d2=dot(ray,ray);
    float face=max(0.,dot(n,ray)*inversesqrt(.004+d2));

    // Light coming through the glass is coolest at the sill. Beyond the
    // returns the solid angle of sky closes down on the side and back walls.
    vec3 toSky=vec3(-p.x,.168-p.y,(dormer?-.085:-.155)-p.z);
    float depth=dot(toSky,toSky);
    float upward=max(0.,dot(n,toSky))*inversesqrt(.013+depth);
    float pool=(.27+.73*upward)/(.19+depth);
    vec3 dusk=vec3(.071,.113,.206)*(.266+(dormer?.163:.297)*pool);
    vec3 light=dusk;
    if(id<6.) {
      // A quiet return from the open hall reaches the inner jambs by
      // way of the wet flags, independent of the two kitchen lamps.
      float inward=(id==4.?p.x:-p.x)+.43;
      float skySide=.32+.68*clamp(inward,0.,1.);
      float porch=abs(entryLeaf.w)*skySide*(.37+.63*upward);
      light+=vec3(.258,.117,.052)*porch/(1.+.71*depth);
    }
    vec3 source=vec3(0.);
    vec3 d=p-lamp;
    float oilR2=dot(d.xz,d.xz);
    if(id==5.) {
      vec2 green=p.xz+vec2(.1712,.386);
      bool bottle=paint.g>paint.r && p.y>-.2885 && p.y<-.0435 && dot(green,green)<.0021;
      if(bottle || (oilR2<.0094 && d.y>-.3027 && d.y<.204)) {
        vec3 eye=(intoKitchen*vec4(cameraPosition,1.)).xyz-q-vec3(1.4762,-3.2,0.);
        vec2 view=normalize(eye.xz*scaleRoom.xz);
        if(d.y>-.0458 && oilR2<.0047) {
          source=chimney(d,view,paint,power,oilR2);
          paint=vec3(0.);
        }else{
          // Brass reflects the opening. The bottle catches only a
          // narrow image of the wick, filtered out below a pixel.
          vec2 h=normalize(view+(bottle?vec2(.973,-.231):vec2(-.39,.92)));
          vec2 radius=bottle?green:d.xz;
          float shine=max(0.,dot(h,radius)*inversesqrt(.00002+dot(radius,radius)));
          shine*=shine; shine*=shine; shine*=shine; shine*=shine;
          if(bottle) {
            source=vec3(.181,.104,.045)*power*shine*shine/(1.+1420.*(dot(dx,dx)+dot(dy,dy)));
          }else{
            float swell=smoothstep(-.296,-.218,d.y);
            source=vec3(.146,.129,.098)*shine*(.23+.77*swell);
            source+=paint*power*(.08+.78*shine)*swell*vec3(1.,.86,.58);
          }
        }
      }
    }else if(power>0.) {
      float width=length(d.xz);
      vec4 edge=diffuser(id);
      float v=(d.y-edge.z)/(edge.w-edge.z);
      float r=mix(edge.x,edge.y,clamp(v,0.,1.));
      bool fabric=id>=6. && id!=8. && width<r+.004 && v>=-.015 && v<1.015;
      bool glass=id==4.?width<.092 && abs(d.y-.005)<.109:
                 d2<(dormer?.00139:id==6.?.00448:.00357);
      if((fabric||glass) && paint.r>.38 && paint.g>.164) {
        float center=1.-smoothstep(0.,r,abs(d.x));
        float energy=glass?3.2+1.42*center:(1.23+1.76*center)*(1.05-.42*v);
        source=paint*vec3(1.,.68,.374)*energy*power;
      }
    }
    // The printed dial is still there when only the blue sky lights it.
    bool clockFace=id==6. && abs(p.z+1.872)<.001;
    if(power>0. || clockFace) {
      float shade=id<=5.?1.:.29+.71*smoothstep(.16,.69,abs(ray.y)*inversesqrt(.002+d2));
      if(id==8.)shade=.12+.88*smoothstep(-.014,.052,ray.y);
      float clear=shadeObjects(p,lamp,id);
      if(id==4.||id==6.)clear*=actorShade(q,lamp+origin,id);
      if(id==7.)clear*=landingShadow(p,welcomeTime);
      float direct=shade*clear*(.062+.938*face)/(.137+d2);
      float bounce=.209+.16/(.49+d2);
      // The seat catches light returned by the plaster above it. The
      // longer kitchen has a cooler, more distant return beyond the desk.
      if(id==4.)bounce+=.18+.17*smoothstep(-.04,.58,-p.y);
      if(id==5.)bounce+=.127/(1.+.84*p.z*p.z);
      // Project the raised clock case onto the plaster along the lamp ray.
      // Its recessed face catches a broad, filtered reflection in the glass.
      if(id==6. && p.z< -1.85) {
        vec2 dial=(p.xy-vec2(-.26,.105))/vec2(.84,.88);
        if(p.z< -1.919) {
          vec2 offset=(lamp.xy-p.xy)*(.051/(lamp.z-p.z))/vec2(.84,.88);
          float gap=length(dial+offset)-.124;
          direct*=.05+.95*smoothstep(-.01,.012,gap);
          bounce*=.43+.57*smoothstep(-.045,.032,gap);
        }else if(clockFace && dot(dial,dial)<.00865) {
          // The clock occupies 10–24 pixels. Filter the quarter marks
          // and hands over a pixel so they do not wink out as we turn.
          // The two angles are the same as the belfry across the water.
          float px=max(.001,.61*max(length(dx.xy),length(dy.xy)));
          vec2 mark=abs(dial);
          float quarter=max(min(mark.x,mark.y)-.006,abs(max(mark.x,mark.y)-.073)-.010);
          vec2 line=vec2(dot(dial,vec2(cos(1.06),sin(1.06))),dot(dial,vec2(cos(-.56),sin(-.56))));
          vec2 rise=vec2(dot(dial,vec2(-sin(1.06),cos(1.06))),dot(dial,vec2(-sin(-.56),cos(-.56))));
          vec2 hand=max(abs(line)-vec2(.010,.008),abs(rise-vec2(.026,.034))-vec2(.032,.04));
          paint*=.32+.68*smoothstep(-px,px,quarter);
          paint*=.073+.927*smoothstep(-px,px,min(hand.x,hand.y));
          vec3 eye=(intoKitchen*vec4(cameraPosition,1.)).xyz-q-vec3(1.4762,-3.2,0.);
          vec3 halfRay=normalize(normalize(eye*scaleRoom)+normalize(ray));
          vec2 sheen=3.55*dial-halfRay.xy;
          float glint=1./(1.+38.*dot(sheen,sheen));
          source+=vec3(.19,.099,.044)*glint*glint*power/(1.+750.*(dot(dx,dx)+dot(dy,dy)));
          direct*=1.-.65*smoothstep(.068,.096,length(dial+vec2(.008,.006)));
        }
      }
      // The watcher stands between the oil and the two west drops.
      // Identify those by depth so the entire hem receives her shadow.
      // Soft transmitted light follows the folds. The unoccluded room
      // and sky still return a little colour to the shaded fibres.
      if((id==4.||id==6.)&&p.z>-.245&&p.z<-.212&&p.y>-.45&&p.y<.50&&p.x<-.1&&p.x>-.365) {
        float through=abs(dot(n,ray))*inversesqrt(.004+d2);
        float u=clamp((p.x+.354)/(id==6.?.083:.086),0.,1.);
        float tape=(id==6.?.062:-.072)-.012*u-.012*u*(1.-u);
        float tuck=1.-smoothstep(.009,.04,abs(p.y-tape));
        float fold=.72+.49*smoothstep(-.24,-.219,p.z);
        direct=clear*(.25+.47*through)*fold*(1.-.49*tuck)/(.21+d2);
        bounce*=.66-.23*tuck;
      }else if(p.z>(dormer?-.175:-.27) && abs(p.x)>(dormer?.12:.15))
        direct+=.165*clear/(.21+d2);
      // The brass head stops the flame shining through its own foot.
      // Blend the footprint out as each receiver sees more of the wick.
      if(id==5. && d.y<-.046)
        direct*=.086+.914*smoothstep(.24,1.93,oilR2/(d.y*d.y));
      if(id==7.) {
        // A grazing return from the sill shapes the earthen pot. Its
        // rolled lip shades the clay and the foot touches the oak.
        if(p.z>-.425 && p.y<-.315) {
          vec2 pot=p.xz-vec2(.14,-.321);
          float nearBase=smoothstep(-.479,-.384,p.y);
          float edge=length(pot);
          if(p.y>-.478 && edge<.07) {
            float ledge=1.-smoothstep(.001,.029,abs(p.y+.361));
            float curve=smoothstep(-.064,.048,pot.x);
            bounce*=.67+.37*nearBase+.63*(1.-curve)-.29*ledge;
          }else if(p.y<-.478) {
            float soil=smoothstep(.039,.086,edge);
            bounce*=.47+.53*soil;
            direct*=soil;
          }
        }
        // The boat print stands 3 cm off the plaster. Cast its shadow
        // away from the bedside lamp, with a softer bed-wall junction.
        if(p.z< -1.918) {
          float above=smoothstep(-.057,.133,p.y);
          vec2 gap=abs(p.xy-vec2(-.056,.389))-vec2(.221,.147);
          float edge=smoothstep(-.003,.018,max(gap.x,gap.y));
          bounce*=(.61+.39*above)*(.75+.25*edge);
          direct*=edge;
        }
      }
      vec3 warmth=id==6.?vec3(1.,.564,.266):vec3(1.,.493,.214);
      light+=power*warmth*(bounce+(dormer?.301:id==4.?.87:id==6.?.605:.526)*direct);
    }
    if(id==5. && abs(p.y+.289)<.001 && n.y>.7) {
      vec2 bottle=p.xz+vec2(.1712,.386),cup=p.xz+vec2(.2922,.430);
      float foot=min(smoothstep(.005,.014,oilR2),min(
        smoothstep(.0013,.0047,dot(bottle,bottle)),smoothstep(.00077,.0031,dot(cup,cup))));
      light*=.42+.58*foot;
    }
    if(id==4.||id==6.)light+=actorOil(q,n,id);
    // Read relief from the same village timber atlas as the hall. Match
    // the nearest wall's local axes and keep the gradient across silhouettes.
    bool side=abs(n.x)>.63,flatTop=abs(n.y)>.63;
    vec2 base=flatTop?p.xz:side?p.zy:p.xy;
    vec2 gx=flatTop?dx.xz:side?dx.zy:dx.xy;
    vec2 gy=flatTop?dy.xz:side?dy.zy:dy.xy;
    // Paint only the actual plaster. The books, telescope, panes and
    // hanging lamp still move in front of the artwork as the eye turns.
    bool cheek=id==8.&&side&&abs(p.x+.34)<.001&&p.z>-.981;
    bool rear=dormer&&p.z< -1.699&&abs(n.z)>.95;
    float tooth=0.;
    if(dormerReady>0.&&(cheek||rear)) {
      // A single 64 px cell. Colour covers the west return and the two
      // halves of alpha hold the value studies for the far walls.
      bool west=id==8.;
      vec2 originUV=cheek?vec2(-.26,.417):vec2(west?-.79:-.64,.72);
      vec2 unit=cheek?vec2(-1.,-1.)/.72:vec2(1./1.12,-1./.78);
      vec2 st=(base-originUV)*unit;
      vec2 uv0=vec2(964.,west&&!cheek?356.:324.);
      vec2 size=vec2(56.,cheek?56.:24.);
      vec2 uv=(uv0+size*clamp(st,0.,1.))/vec2(1024.,512.);
      vec2 rate=unit*size/vec2(1024.,512.),limit=vec2(.0038,.0076);
      vec4 art=textureGrad(dormerArt,uv,clamp(gx*rate,-limit,limit),clamp(gy*rate,-limit,limit));
      vec2 e=min(st,1.-st);
      float edge=smoothstep(0.,.045,min(e.x,e.y));
      float focus=1.-smoothstep(.005,.028,max(dot(gx,gx),dot(gy,gy)));
      float relief=max(0.,(255.*art.a-128.)/127.);
      vec3 pigment=cheek?vec3(.40)+art.rgb*vec3(.95,1.58,2.33):vec3(.02+2.51*relief);
      paint*=mix(vec3(1.),pigment,edge*focus);
    }else{
      tooth=textureGrad(hallTimber,.86*base,.86*gx,.86*gy).b-.53;
    }
    // The wool turns toward the lamp across the bolster, then
    // compresses into the seat. A woven selvedge follows its lean.
    if(id==4. && paint.g>paint.r && p.z<-.78 && p.y<-.114) {
      float rise=smoothstep(-.48,-.20,p.y);
      float crease=1.-smoothstep(.003,.048,abs(p.y+.468));
      float band=abs(p.x+.353+.098*(p.y+.302));
      float seam=(1.-smoothstep(.004,.017,band))/(1.+1120.*(dx.x*dx.x+dy.x*dy.x));
      paint*=.93+.37*rise-.34*crease+.82*tooth;
      paint+=vec3(.062,.057,.066)*rise*seam;
    }
    vec3 value=paint*light*max(.58,1.+.44*tooth);
    float hot=max(0.,max(value.r,max(value.g,value.b))-.65);
    return source+value/(1.+.66*hot);
  }
`
