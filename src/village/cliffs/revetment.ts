/** Wave-washed masonry and piling toes. All the piles lie beyond the
 * outermost tide gauge, including those under the two market decks.
 * Like the road, the grass, shell colonies and timber all sample the
 * history of their own height. Salt and rust are permanent deposits. */
export const revetment=/* glsl */`
    bool pier=surfaceID==3. && P.z>-63.16 && P.y<3.89 && (P.x<10.45 || P.x>22.92);
    bool flank=abs(abs(P.x-13.)-19.)<.13 && P.z<-63.976;
    bool apron=P.z> -64.12 && P.z< -63.55;
    bool wall=(surfaceID==1. || surfaceID==4.) && (apron || flank) && P.y<3.79;
    bool grille=hardware>.5 && apron && P.y<1.37;
    if(pier || wall || grille) {
      float face=pier ? 1.-smoothstep(3.61,3.89,P.y) : 1.-smoothstep(3.59,3.79,P.y);
      if(P.x>=11. && P.x<=19.9) face*=1.-smoothstep(1.68,1.83,P.y);
      vec2 grainUV=flank?vec2(-P.z,P.y):P.xy;
      if(pier)grainUV.x+=.237*P.z;
      vec2 grain=grainUV*vec2(.94,pier?.079:.219);
      float fibre=texture2D(map,grain).b-.53;
      float run=pier ? .84*fibre+.53*(streak-.53)+.34*dust :
                        .59*fibre+.26*(streak-.53)+.51*dust+.37*broad;
      float worn=clamp(1.+1.25*run+.38*dust+.71*fine,.4,1.57);
      float broken=.57*broad+.46*run+.34*dust+.19*fine;
      float h=P.y+.64*broken+.071*sin(grainUV.x*2.48+1.92*broad);
      float mark=pier?1.69:1.56;
      float sprayLine=1.-smoothstep(mark-.09,mark+.79,h+.61*run);
      float chalk=1.-smoothstep(.013,.18,abs(h-mark));
      float lowWater=1.-smoothstep(.48,1.69,h);
      float swash=1.-smoothstep(-.04,.18,P.y-quayLevel+.12*dust);
      float green=lowWater*smoothstep(-.13,.19,.87*run+.91*broad+.27*dust-.37*fine);

      // Wick slightly past the highest tide inside a crack. The exposed
      // stone face dries before the shelter of a joint or a bolt hole.
      float groove=smoothstep(-.17,.25,-run-.67*dust+fine*.24);
      vec2 trace=wetTrace(P-vec3(0.,.006+.033*groove,0.),false);
      float soak=smoothstep(.013,.40,trace.x*(.69+.94*groove));
      float skin=1.-smoothstep(.12,4.2+11.2*groove,trace.y);
      float pulse=fract(3.83*P.y+.381*trace.y+2.37*run+.585*dust);
      float bead=(1.-smoothstep(.025,.16,abs(pulse-.47)))*groove*groove*skin;
      float shelf=clamp(.13+.72*soak+.51*swash+.24*skin,0.,1.);
      // Discrete shell apertures merge to an irregular pale line once
      // the projected width is less than a pixel.
      vec2 field=mat2(15.2,11.5,-12.9,17.3)*grainUV
        + vec2(1.06*run+.85*broad,1.1*dust+.59*broken);
      vec3 seed=fract(floor(field).xyx*vec3(.1031,.11369,.13787));
      seed+=dot(seed,seed.yzx+19.19);
      vec3 pick=fract((seed.xxy+seed.yzz)*seed.zyx);
      vec2 u=fract(field)-.5+(.5-pick.xy)*.55;
      float d=dot(u,u)*(.57+1.73*pick.z);
      float ridge=smoothstep(.001,.036,d)*(1.-smoothstep(.063,.18,d));
      float lip=clamp(.62+u.y*1.78-u.x*1.67,0.,1.)*ridge;
      float far=smoothstep(7.2,21.,length(cameraPosition-P));
      float bed=smoothstep(-.89,-.24,h)*(1.-smoothstep(.94,1.59,h));
      float reef=bed*smoothstep(-.03,.24,broken+.72*fine+.46*run);
      float shells=reef*mix(.045+lip,.135,far)*(.64+.53*smoothstep(-.09,.18,fine-.37*dust));
      vec3 patina=vec3(.025,.033,.013)*green*worn+vec3(.206,.195,.152)*shells;
      patina+=vec3(.12,.114,.106)*chalk*clamp(.42+1.62*dust+1.83*fine,.02,1.);
      float lapse=smoothstep(-.13,.19,run+.52*dust);
      float lightwell=.42+.58*smoothstep(-.57,.31,N.x+N.z+.19*N.y);
      float drip=0.;
      if(grille) {
        float heel=1.-smoothstep(.71,.94,P.y+.11*run);
        patina=vec3(.084,.038,.012)*(.11+.86*lapse+.52*heel);
        worn*=.82+.31*heel;
      } else if(pier) {
        // One sawn knot at a different height and side on each pile.
        // Fibres bend round the harder timber and the heart stays dark.
        float spacing=P.x<2. ? 1.612 : P.x<20. ? 1.6525 : 1.46125;
        float origin=P.x<2. ? -6.74 : P.x<20. ? 3.19 : 23.49;
        float centre=origin+floor(.5+(P.x-origin)/spacing)*spacing;
        float phase=fract(centre*512.2637);
        vec2 turn=vec2(P.x-centre+.18*(phase-.5),P.y-.71-2.56*phase);
        turn.x+=turn.y*.15+.016*run;
        turn*=vec2(18.4,9.15);
        float radius=dot(turn,turn);
        float heart=1.-smoothstep(.016,.49,radius);
        float include=1.-smoothstep(.23,1.46,radius);
        float loop=.5+.5*cos(8.*radius-8.*run);
        float wood=1.+(include*(.19+.24*loop)-heart*1.09)*(1.-far);
        worn*=mix(wood,1.,hardware);
        float iron=1.-smoothstep(.02,.32,abs(P.y-1.44)+.12*run);
        patina+=vec3(.058,.053,.044)*lapse*(.12+.84*worn)*(1.-.66*sprayLine)*(1.-.87*heart);
        patina+=iron*vec3(.093,.036,.005)*smoothstep(-.15,.21,run);
        patina=mix(patina,vec3(.062,.034,.02)*(.13+.86*worn),hardware*.74);
      } else {
        patina+=vec3(.03,.033,.048)*worn*(.34+.72*lapse);
        if(!flank && P.y<.706){
          // The tide reaches four scuppers. Water caught behind their
          // sills trickles over the stones after the arched mouths clear.
          float port=P.x<7.5?2.68:P.x<16.6?12.33:P.x<25.7?20.95:30.6;
          float x=P.x-port;
          if(abs(x)<.58) {
            float fall=max(0.,.673-P.y);
            float outlet=wetTrace(vec3(port,.673,P.z),false).y;
            float arrival=outlet-.39*sqrt(fall)-.14*fall;
            float distance=x-.056*sign(sin(port*1.43))-.04*run-.016*sin(9.1*fall+port);
            float extent=smoothstep(-.003,.089,fall+max(0.,P.z+63.861));
            float feather=1.-smoothstep(.057,.319+.13*fall,abs(distance)+.14*broken);
            float stain=extent*feather;
            patina+=stain*vec3(.066,.031,.014)*(.38+.76*lapse);
            worn*=1.-.52*stain;
            float charge=smoothstep(0.,.23,arrival)*(1.-smoothstep(.41,9.,arrival));
            float rivulet=1.-smoothstep(.002,.016+.025*charge,abs(distance));
            float fork=distance+.011+.069*sqrt(fall)+.038*dust+.027*sin(11.*fall+1.97*port);
            float split=smoothstep(.035,.21,fall)*smoothstep(.37,.91,charge);
            rivulet+=.54*split*(1.-smoothstep(.001,.007+.016*charge,abs(fork)));
            float glint=fract(1.7*fall-1.58*arrival+.15*run+.24*broken);
            float ripple=1.-smoothstep(.03,.21,abs(glint-.49));
            float hanging=fract(.74*sqrt(fall)-1.27*arrival+.18);
            float drop=1.-smoothstep(.003,.022,abs(hanging-.39));
            drip=extent*rivulet*charge*(.24+.47*ripple+.14*worn+.64*drop);
            float splash=1.-smoothstep(.017,.11,abs(P.y-quayLevel)+.041*dust);
            drip+=splash*stain*charge*(.12+.23*ripple);
          }
        }
      }
      float wet=clamp(.12*sprayLine+.17*(1.-lapse)+.67*soak+.14*skin+.42*swash,0.,1.);
      vec3 fade=vec3(1.)-wet*vec3(.64,.56,.45)-vec3(.19,.14,.36)*green;
      vec3 washTint=fade*(pier?.95*worn:.42+.69*worn);
      vec3 incident=reflectedLight.indirectDiffuse+reflectedLight.directDiffuse;
      vec3 diff=incident*(washTint-1.)+patina*(.66+.16*N.y+.11*N.x)*(.94-.39*wet);
      float fringe=1.-smoothstep(.009,.069,abs(P.y-quayLevel+.039*dust-.047));
      diff+=vec3(.052,.068,.083)*fringe*smoothstep(-.13,.28,dust+.63*fine);
      float gleam=smoothstep(.26,.87,N.x+.22*N.y+.44*dust);
      diff+=vec3(.032,.039,.055)*(.38+.62*worn)*(.16+.87*lowWater)*(1.-wet)*lightwell;
      reflectedLight.indirectDiffuse+=face*diff;
      film=mix(film,shelf,face);
      vec3 facing=flank?vec3(sign(P.x),0.,0.):vec3(0.,0.,1.);
      vec3 normalFilm=pier?N:normalize(mix(N,facing,.52*smoothstep(.29,.89,dot(N,facing))));
      vec3 ray=reflect(-eye,normalFilm);
      float skim=1.-smoothstep(.0,.37,abs(ray.y-.085));
      float glancing=1.-clamp(dot(eye,normalFilm),0.,1.);
      float glaze=(.2+.71*groove)*(.22+.67*skim+.32*gleam);
      float breakUp=(.56+.44*worn)*(.21+.54*skin+.32*swash);
      vec3 horizon=mix(vec3(.028,.043,.088),vec3(.098,.12,.169),skim);
      vec3 wetGlint=horizon*glaze*breakUp*(skin+.52*soak+.77*swash);
      wetGlint+=glancing*glancing*skin*vec3(.043,.064,.115)*(.54+.47*worn);
      wetGlint+=vec3(.15,.22,.31)*(.11*bead*(1.-far)+drip);
      totalEmissiveRadiance+=face*wetGlint*lightwell;
    }
`
