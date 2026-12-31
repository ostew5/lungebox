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
  statue: {name: 'Marble and gold', about: 'A statue with gold muscles', key: '#b5b3b0 #744c29 #774e29 #8f622e #ab7b34 #b98736', cut: '#cfccc6', tools: NOISE,
    // the gold reflects a made-up studio: a bright sky and two lamps
    paint: `float vein=(1.-smoothstep(.0,.05,abs(fb(vR*5.+fb(vR*9.)*1.6)-.5)))*.45;vec3 mb=mix(vec3(.93,.92,.90),vec3(.50,.52,.57),vein);
      q=mb*(.20+.85*w+.22*occ*(n.y*.5+.5))*(.45+.6*shade)+sp*.35+f*.12;
      float e=.24+.70*smoothstep(-.25,.7,rf.y)+.9*smoothstep(.82,.9,dot(rf,normalize(vec3(-.55,.65,.55))))+.4*smoothstep(.8,.92,dot(rf,normalize(vec3(.8,.15,.5))));
      float go=fract(time*.14)*4.-1.;e+=.8*exp(-pow((vP.y+vP.x*.6-go)*11.,2.))*step(.001,time);
      vec3 gd=mix(vec3(.62,.40,.20),vec3(1.,.74,.28),lv);q=mix(q,gd*e*(.40+.70*shade)+gd*gd*.12+vec3(1.,.9,.6)*pow(max(e-.9,0.),1.5)*.5*lv,on);`},
};
/* Lava flows, heat rolls, a glint crosses the gold and a band climbs the hologram. With time at 0 (still pictures, or reduced motion) none of it shows. */
/** The look you picked. One this version doesn't know, say from a newer backup, is drawn as Classic. */
const lookId = () => (Object.hasOwn(LOOKS, settings.look) ? settings.look : 'classic');
/** The scale under the body: a flat piece for idle, then rising with the look's own colours. */
const keyFill = id => { const [idle, ...c] = LOOKS[id].key.split(' '); return `linear-gradient(90deg,${idle} 0 6%,${c.map((x, i) => `${x} ${[12, 25, 50, 75, 100][i]}%`).join()})`; };
/** What person.js needs to draw in a look, over this background. */
const paletteFor = (LB, id, bg) => { const k = LOOKS[id]; return {...LB.PALETTES.app, bg, ...(k.cut ? {cut: k.cut} : {}), ...(k.paint ? {look: {id, paint: k.paint, tools: k.tools, halo: k.halo}} : {})}; };
