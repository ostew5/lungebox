'use strict';
/* How John and Jane are drawn. Each look is a few lines of GLSL that person.js runs in place of its usual colouring (see setPalette there).
   What a look can use: q, the colour to set. on: 1 on a muscle being shown, lv: how much, 0 to 1. n, n0: which way the surface and the bare shape face,
   v: to the eye, nv: how squarely it faces it, w: light falling on it, occ and shade: how deep in a crease, body: crease to belly, tone: tendon,
   f: glow at the edges, rf: what it would reflect, nh and sp: highlight, vR: the place on the resting body, so a pattern moves with it, vP: the place in the room,
   time: seconds, cell: the size of a printed dot. Every look must tell helping muscles from main ones at a glance: test/looks.py holds it to that. */
const NOISE = `float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return ns(p)*.54+ns(p*2.1)*.29+ns(p*4.3)*.17;}`;
/* key: the colours for the scale under the body, as each look really draws a muscle that's idle, then at 12, 25, 50, 75 and 100%. Measured and checked by test/looks.py. */
const LOOKS = {
  classic: {name: 'Classic', about: 'Soft grey and blue', key: '#69707f #41587f #405b88 #3e6baf #3c7bd4 #3a82e3'},
  pop: {name: 'Pop art', about: 'Printed dots and ink', key: '#fff2d6 #ff9eb2 #ff96ab #ff6e88 #ff4061 #ff294d', cut: '#fff2d6', halo: {size: 0.0065, colour: 'vec3(.03,.03,.10)', solid: true},
    // paper and one ink, in dots that grow with the shadow. Creases are drawn in, and the highlight is bare paper
    paint: `vec2 sc=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/cell;float dt=length(fract(sc)-.5),k=clamp(w*.8+.22*occ,0.,1.)*smoothstep(.1,.45,shade);
      vec3 pa=mix(vec3(1.,.95,.84),mix(vec3(1.,.62,.70),vec3(1.,.16,.30),lv),on),dk=mix(vec3(.16,.20,.50),mix(vec3(.70,.12,.42),vec3(.50,.0,.30),lv),on);
      float rr=.72*(1.-smoothstep(.12,.85,k)),so=.5/cell;q=mix(pa,dk,smoothstep(rr+so,rr-so,dt));q=mix(vec3(.05,.05,.14),q,smoothstep(.14,.24,shade));q=mix(q,vec3(1.),step(.972,nh)*step(.4,shade));`},
  lava: {name: 'Lava', about: 'Black rock, molten muscles', key: '#231e1e #352623 #3e2420 #d03107 #fea823 #fee48b', cut: '#5a1606', halo: {size: 0.022, colour: 'vec3(.30,.09,.02)*pow(edge,1.5)'}, tools: NOISE,
    // a crust that breaks up as a muscle works harder. Helping muscles only show the cracks
    paint: `float r=fb(vR*22.);vec3 rk=vec3(.10,.095,.10)*(.4+.9*r)*(.35+1.25*w+.3*occ)*(.4+.7*shade)+sp*.22+f*vec3(.35,.16,.08);
      float heat=0.;if(on>0.){float cr=abs(fb(vR*11.+vec3(3.,3.-time*.10,3.))-.48);heat=clamp(lv*.75+.25-cr*4.2*(1.15-lv*.75)+(.35-shade)*.35+lv*.12,0.,1.);}
      vec3 ma=mix(vec3(.25,.02,.0),vec3(1.,.22,.02),smoothstep(.05,.45,heat));ma=mix(ma,vec3(1.,.72,.15),smoothstep(.45,.8,heat));ma=mix(ma,vec3(1.,.97,.75),smoothstep(.8,1.,heat));
      q=mix(rk,mix(rk*1.2,ma,smoothstep(.02,.22,heat))*(.75+.35*nv)+f*vec3(1.,.35,.05)*.5,on);`},
  thermal: {name: 'Heat camera', about: 'Hotter means worked harder', key: '#530c8e #df1f72 #e3266d #fb7c25 #fdd74a #fdee7a', cut: '#2a0a52', halo: {size: 0.022, colour: 'vec3(.18,.05,.42)*pow(edge,1.5)'},
    paint: `float ht=.10+.20*nv*body+.08*w;ht=mix(ht,.40+.52*lv*(.35+.65*nv)*(.6+.4*body)+.10*body+.07*sin(vP.y*9.-time*1.6)*step(.001,time),on);ht+=(shade-.6)*.10;
      vec3 a=mix(vec3(.03,.02,.16),vec3(.32,.04,.55),smoothstep(.05,.30,ht));a=mix(a,vec3(.88,.12,.42),smoothstep(.30,.50,ht));a=mix(a,vec3(1.,.52,.08),smoothstep(.50,.68,ht));
      a=mix(a,vec3(1.,.92,.30),smoothstep(.68,.86,ht));a=mix(a,vec3(1.),smoothstep(.88,1.,ht));q=a*(.72+.4*shade)+f*vec3(.18,.10,.55);`},
  holo: {name: 'Hologram', about: 'An aqua scan, glowing orange', key: '#0d5372 #9b3514 #a23c15 #c65d1d #eb8627 #f69b2d', cut: '#0a3040', halo: {size: 0.028, colour: 'vec3(.06,.42,.54)*pow(edge,1.5)'},
    // height lines that bend with the muscles, and a brighter band that climbs the body
    paint: `float yy=(vP.y+(shade-.5)*.012)*72.,g=smoothstep(.45,.95,abs(fract(yy)-.5)*2.),fr=pow(1.-nv,2.),up=fract(time*.16)*2.6-.3,band=exp(-pow((vP.y-up)*14.,2.))*step(.001,time);
      q=vec3(.02,.17,.26)*(.25+1.1*body*w+.5*occ*g)+vec3(.15,.80,1.)*(fr*1.15+g*(.13+.5*band)*(.3+body)+sp*.25);q*=.30+.70*smoothstep(.12,.4,shade);
      vec3 hot=mix(vec3(.72,.20,.04),vec3(1.,.52,.08),lv),ho=hot*(.12+.95*body*(.35+.65*nv))+hot*g*(.22+.5*band)+vec3(1.,.85,.5)*(pow(nv,3.)*body*lv*.38+fr*.35);ho*=.35+.65*smoothstep(.12,.4,shade);q=mix(q,ho,on);`},
};
/* Lava flows, heat rolls and a band climbs the hologram. With time at 0 (still pictures, or reduced motion) none of it shows. */
/** The look you picked. One this version doesn't know, say from a newer backup, is drawn as Classic. */
const lookId = () => (Object.hasOwn(LOOKS, settings.look) ? settings.look : 'classic');
/** The scale under the body: a flat piece for idle, then rising with the look's own colours. */
const keyFill = id => { const [idle, ...c] = LOOKS[id].key.split(' '); return `linear-gradient(90deg,${idle} 0 6%,${c.map((x, i) => `${x} ${[12, 25, 50, 75, 100][i]}%`).join()})`; };
/** What person.js needs to draw in a look, over this background. */
const paletteFor = (LB, id, bg) => { const k = LOOKS[id]; return {...LB.PALETTES.app, bg, ...(k.cut ? {cut: k.cut} : {}), ...(k.paint ? {look: {id, paint: k.paint, tools: k.tools, halo: k.halo}} : {})}; };

/* ---------- what ranks are made of ----------
   Ranks have a figure of their own, for the Rank view and the moment a new one lands, whichever look you picked: a bare graphite cast, with each muscle in
   the material of its rank. Everywhere else the figure shows other things (sets, last trained), so it keeps your look and its colours.
   Here a level isn't an amount. It holds the rank and the step (rankLevel in ui-muscles.js), and a pulse is heat: red, then white hot. */
const RANK_CAST = {id: 'ranks', tools: `${NOISE}
vec3 h3(vec3 p){return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453);}
/** The nearest of a scatter of points: which one, and how close the next is. One flat face of a cut stone each. */
vec4 cut3(vec3 x){vec3 i=floor(x),f=fract(x),b=vec3(0.);float d=9.,e=9.;for(int a=0;a<27;a++){float k=float(a);vec3 g=vec3(mod(k,3.),mod(floor(k/3.),3.),floor(k/9.))-1.;vec3 o=h3(i+g),r=g+o-f;float l=dot(r,r);if(l<d){e=d;d=l;b=o;}else if(l<e)e=l;}return vec4(b,sqrt(e)-sqrt(d));}
/** A made-up studio to reflect: bright above, dark at the horizon, two lamps. */
float room(vec3 r,float s){return .16+.62*smoothstep(-.2-s,.65+s,r.y)+1.1*smoothstep(.86-s*.5,.93,dot(r,normalize(vec3(-.55,.65,.55))))+.55*smoothstep(.84-s*.5,.94,dot(r,normalize(vec3(.85,.1,.5))))+.25*smoothstep(-.5,-.95,r.y);}`,
  paint: `vec4 lc=texture2D(lev,vU);float cov=smoothstep(.35,.65,lc.b),raw=lc.r/max(lc.b,.001),code=clamp(raw,0.,.999)*6.,rank=floor(code),fine=fract(code);
    float grain=ns(vR*230.),deep=smoothstep(.1,.5,shade);
    vec3 base=vec3(.115,.12,.135)*(.45+1.1*w+.55*occ*(n.y*.5+.5))*(.35+.75*shade)*(.92+.16*grain)+sp*.10+f*vec3(.15,.17,.21);q=base;
    if(cov>0.){vec3 mt=base;float ao=.22+.88*deep*(.45+.55*shade),go=fract(time*.11)*4.6-1.2,sweep=exp(-pow((vP.y+vP.x*.6-go)*9.,2.))*step(.001,time),gl=mix(.75,1.08,fine);
      if(raw>.987){ // never trained (NOT_CAST): only drawn so far. Thin lines round an empty shape
        float at=vR.y*40.+.35*sin(vR.x*9.),ln=abs(fract(at)-.5)*2.,ed=.10;ln=smoothstep(1.-ed-.12,1.-ed+.02,ln);mt=vec3(.018,.021,.028)+vec3(.40,.45,.54)*ln*(.45+.55*w)+vec3(.55,.62,.74)*pow(f,1.6)*.75;ao=1.;gl=1.;sweep=0.;}
      else if(rank<.5){ // iron: rough from the mould, rust where it has sat
        float r=fb(vR*46.),ru=smoothstep(.50,.66,fb(vR*13.+4.));vec3 c=mix(vec3(.20,.20,.215),vec3(.36,.17,.085),ru*(.85-.5*fine));mt=c*(.40+1.55*w+.35*occ)*(.62+.75*r)+vec3(.55)*pow(nh,14.)*(1.-ru)*(.16+.2*fine)+f*.10;}
      else if(rank<1.5){ // bronze: a red brown, dark and satin, so it can't be taken for gold
        float e=room(rf,.4);mt=mix(vec3(.20,.085,.06),vec3(.60,.28,.18),smoothstep(.1,1.2,e))*(.42+.8*e)+vec3(1.,.64,.50)*pow(max(e-.95,0.),1.4)*.5;}
      else if(rank<2.5){ // silver: satin, brushed along the body
        float br=ns(vR*vec3(420.,26.,420.))-.5,e=room(normalize(rf+vec3(0.,br*.22,0.)),.28);mt=mix(vec3(.23,.25,.29),vec3(.86,.89,.94),smoothstep(.08,1.15,e))*(.45+.62*e)+br*.05;}
      else if(rank<3.5){ // gold: bright and yellow
        float e=room(rf,.08);mt=mix(vec3(.46,.25,.02),vec3(1.,.79,.24),smoothstep(.05,.95,e))*(.36+.88*e)+vec3(1.,.88,.55)*pow(max(e-.92,0.),1.4)*.75+vec3(.10,.05,.0);}
      else if(rank<4.5){ // platinum: a black and white mirror, colder than silver
        float e=room(rf,.0),z=smoothstep(-.10,-.02,rf.y)*(1.-smoothstep(.0,.42,rf.y));e=mix(e,.05,z*.9);mt=mix(vec3(.035,.045,.07),vec3(.90,.97,1.),smoothstep(.12,.95,e))*(.5+.65*e)+vec3(.75,.90,1.)*pow(max(e-.85,0.),1.2)*.8+f*vec3(.35,.5,.65);}
      else{ // diamond: cut faces that each catch the light, and split it
        vec4 k=cut3(vR*30.);vec3 nf=normalize(n0*.72+(k.xyz-.5)*1.25),r2=reflect(-v,nf);float e=room(r2,.05),tw=pow(max(dot(nf,normalize(L+v+vec3(.25*sin(time*.9),.0,.0))),0.),22.),fa=dot(nf,v);
        vec3 fire=.5+.5*cos(6.2832*(fa*2.2+k.x*.6+time*.05+vec3(0.,.33,.67)));mt=mix(vec3(.10,.24,.38),vec3(.80,.94,1.),smoothstep(.15,1.1,e))*(.45+.6*e)+fire*vec3(.42,.40,.52)*(.18+.5*pow(1.-fa*fa,2.))+vec3(1.)*tw*1.5+(1.-smoothstep(.0,.06,k.w))*vec3(.32,.42,.5)+f*vec3(.35,.6,.85);ao=.45+.6*deep;}
      mt=mt*ao*gl+mt*sweep*(rank<.5?.25:.75);
      // where two materials meet, the level passes through every one in between: a dark seam hides that
      vec2 px=vec2(1.2/512.,0.);vec4 s1=texture2D(lev,vU+px),s2=texture2D(lev,vU-px),s3=texture2D(lev,vU+px.yx),s4=texture2D(lev,vU-px.yx);
      vec4 sr=vec4(s1.r,s2.r,s3.r,s4.r)/max(vec4(s1.b,s2.b,s3.b,s4.b),.001);sr=mix(vec4(raw),sr,step(.35,vec4(s1.b,s2.b,s3.b,s4.b)));sr=abs(sr-raw);
      mt=mix(mt,vec3(.02,.022,.028),smoothstep(.015,.05,max(max(sr.x,sr.y),max(sr.z,sr.w))));q=mix(base,mt,cov);
      float ho=pulse*lc.g/max(lc.b,.001);vec3 fc=mix(vec3(.55,.03,.0),vec3(1.,.30,.02),smoothstep(.05,.4,ho));fc=mix(fc,vec3(1.,.75,.25),smoothstep(.35,.7,ho));fc=mix(fc,vec3(1.,.98,.92),smoothstep(.65,.95,ho));
      q=mix(q,fc*(.55+.6*body)+f*vec3(.6,.2,.05)*ho,cov*smoothstep(.0,.35,ho));}
    lp.g=0.;`};
/** The rank figure. Its glow round the edges is a cool, faint one, so a dark base still stands out from black. */
const rankPalette = (LB, bg) => ({...LB.PALETTES.app, bg, cut: '#1b1d22', look: {...RANK_CAST, halo: {size: 0.012, colour: 'vec3(.10,.12,.16)*pow(edge,1.5)'}}});
