'use strict';
/* Draws a solved pose with one WebGL shader and no library. Body parts melt into each other, so it reads as a figure rather than sticks. */
const BODY_MAX = 44, GEAR_MAX = 34;
const FIG_VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FIG_FRAG = `precision highp float;
uniform vec2 R;uniform vec3 C,U,X,W;uniform float S;uniform int nb,ng;uniform vec4 A[${BODY_MAX}],B[${BODY_MAX}],F[${BODY_MAX}],M[${BODY_MAX}];uniform vec4 GA[${GEAR_MAX}],GB[${GEAR_MAX}],GC[${GEAR_MAX}];uniform vec3 bg;uniform float gx;
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cone(vec3 p,vec4 a,vec4 b){vec3 d=b.xyz-a.xyz,q=p-a.xyz;float h=clamp(dot(q,d)/max(dot(d,d),1e-6),0.,1.);return length(q-d*h)-mix(a.w,b.w,h);}
float body(vec3 p){float d=1e3;for(int i=0;i<${BODY_MAX};i++){if(i>=nb)break;d=smin(d,cone(p,A[i],B[i]),F[i].w);}return d;}
float one(vec3 p,vec4 a,vec4 b,vec4 c){
  if(c.x<.5)return cone(p,vec4(a.xyz,b.w),vec4(b.xyz,b.w));
  if(c.x<1.5){vec3 q=p-a.xyz;float y=dot(q,b.xyz);vec2 e=vec2(length(q-b.xyz*y)-b.w+.012,abs(y)-c.y+.008);return min(max(e.x,e.y),0.)+length(max(e,0.))-.01;}
  vec3 q=p-a.xyz;float s=sin(b.w),k=cos(b.w);q=vec3(q.x,k*q.y+s*q.z,-s*q.y+k*q.z);vec3 e=abs(q)-b.xyz+.02;return min(max(e.x,max(e.y,e.z)),0.)+length(max(e,0.))-.02;}
float gear(vec3 p){float d=1e3;for(int i=0;i<${GEAR_MAX};i++){if(i>=ng)break;d=min(d,one(p,GA[i],GB[i],GC[i]));}return d;}
float map(vec3 p){return min(body(p),gear(p));}
vec3 nor(vec3 p){vec2 e=vec2(.0018,-.0018);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
float shade(vec3 p,vec3 l){float r=1.,t=.03;for(int i=0;i<18;i++){float h=map(p+l*t);r=min(r,9.*h/t);t+=clamp(h,.025,.14);if(r<.02||t>1.6)break;}return clamp(r,0.,1.);}
vec3 bodyColor(vec3 p,vec3 n){
  // nearest parts vote on the colour, and each asks which side of itself this point is on
  float ws=0.,on=0.;
  for(int i=0;i<${BODY_MAX};i++){if(i>=nb)break;float d=cone(p,A[i],B[i]);float w=exp(-max(d,0.)*150.);
    vec3 ax=normalize(B[i].xyz-A[i].xyz+1e-5),q=p-A[i].xyz;q=q-ax*dot(q,ax);float s=dot(normalize(q+1e-6),F[i].xyz);
    float v=mix(M[i].y,M[i].x,smoothstep(-.12,.12,s));if(M[i].z>0.){float inner=-normalize(q+1e-6).x*M[i].w;v=max(v*(1.-smoothstep(.45,.75,inner)),M[i].z*smoothstep(.45,.75,inner));}
    ws+=w;on+=w*v;}
  on/=max(ws,1e-4);vec3 skin=vec3(.50,.52,.56),blue=vec3(.0,.36,1.);
  return mix(skin,mix(vec3(.24,.42,.66),blue,smoothstep(.45,.95,on)),smoothstep(.12,.42,on));}
void main(){
  vec2 u=(gl_FragCoord.xy-.5*R)/R.y*S;vec3 ro=C+X*u.x+U*u.y-W*4.,rd=W;float t=0.,h=1.;bool hit=false;
  for(int i=0;i<96;i++){h=map(ro+rd*t);if(h<.0012){hit=true;break;}t+=h*.95;if(t>8.)break;}
  float tf=(rd.y<-.001)?-ro.y/rd.y:1e3;vec3 col=bg,L=normalize(X*-.45+U*.8-W*.55);
  if(hit&&t<tf){vec3 p=ro+rd*t,n=nor(p);float b=body(p),g=gear(p);vec3 c;float gl=.12;
    if(b<g)c=bodyColor(p,n);else{float k=0.,m=1e3;for(int i=0;i<${GEAR_MAX};i++){if(i>=ng)break;float d=one(p,GA[i],GB[i],GC[i]);if(d<m){m=d;k=GC[i].z;}}c=k<.5?vec3(.42,.43,.46):k<1.5?vec3(.13,.135,.15):vec3(.075,.078,.088);gl=k<.5?.45:.14;}
    float df=max(dot(n,L),0.),sh=df>0.?shade(p+n*.006,L):0.,ao=clamp(.45+map(p+n*.06)/.06*.55,0.,1.),rim=pow(1.-max(dot(n,-rd),0.),3.);
    col=c*(vec3(1.,.98,.95)*df*(.25+.75*sh)*1.05+vec3(.5,.55,.64)*(.34+.22*n.y)*ao)+gl*pow(max(dot(n,normalize(L-rd)),0.),32.)*sh+vec3(.25,.42,.62)*rim*.3*ao;
    col=pow(col,vec3(.82));
  }else if(tf<1e2){vec3 p=ro+rd*tf;float d=map(p+vec3(0.,.02,0.)),s=mix(.45,1.,smoothstep(0.,.32,d))*mix(.72,1.,shade(p+vec3(0.,.01,0.),L));float f=smoothstep(1.5,.55,length((p-vec3(gx,0.,C.z)).xz));vec2 q=abs(gl_FragCoord.xy/R-.5);f*=smoothstep(.5,.36,max(q.x,q.y));col=mix(bg,(bg+.035)*s,f);}
  gl_FragColor=vec4(col,1.);}`;

/** One canvas, reused for every picture. draw(spec, t, {view, bg}) paints it. */
function studio(canvas) {
  const gl = canvas.getContext('webgl', {antialias: false, preserveDrawingBuffer: true}); if (!gl) return null;
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, make(gl.VERTEX_SHADER, FIG_VERT)); gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FIG_FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = {}, u = n => (at[n] = at[n] || gl.getUniformLocation(pr, n));
  const frames = new Map(); // how far to zoom, the same for every moment of one exercise
  const eye = ([az, el]) => { const a = az * Math.PI / 180, e = el * Math.PI / 180, W = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], X = [Math.cos(a), 0, -Math.sin(a)]; return {W, X, U: [X[1] * W[2] - X[2] * W[1], X[2] * W[0] - X[0] * W[2], X[0] * W[1] - X[1] * W[0]]}; };
  function fit(spec, cam, key, ratio) {
    if (frames.has(key)) return frames.get(key);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z0 = 9, z1 = -9;
    const see = (p, r) => { const x = VEC.dot(p, cam.X), y = VEC.dot(p, cam.U); x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); };
    for (const t of [0, 0.5, 1]) { const J = solvePose(spec, t); for (const b of bodyShapes(J)) { see(b.a, b.ra); see(b.b, b.rb); } for (const g of gearShapes(spec, J)) if (g.t === 'disc' && g.r > 0.05) see(g.a, Math.min(g.r, 0.2)); }
    see([0, 0, (z0 + z1) / 2], 0.02);
    const f = {S: Math.max(y1 - y0, (x1 - x0) / ratio) * 1.12, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2}; frames.set(key, f); return f;
  }
  return {gl, draw(spec, t, {view, bg = [0.11, 0.11, 0.118]} = {}) {
    const v = view || MOVES[spec.movement].view, cam = eye(v), J = solvePose(spec, t), b = bodyShapes(J), g = gearShapes(spec, J).slice(0, GEAR_MAX), w = canvas.width, h = canvas.height, f = fit(spec, cam, JSON.stringify([spec, v, w / h]), w / h);
    // the point in the middle of the picture
    const C = VEC.add(VEC.add(VEC.mul(cam.X, f.x), cam.U, f.y), cam.W, VEC.dot([0, 0.8, f.z], cam.W)), of = m => (spec.main.includes(m) ? 1 : spec.helping.includes(m) ? 0.4 : 0), flat = l => new Float32Array(l.flat());
    gl.viewport(0, 0, w, h); gl.uniform2f(u('R'), w, h); gl.uniform1f(u('S'), f.S); for (const k of ['W', 'X', 'U']) gl.uniform3fv(u(k), cam[k]); gl.uniform3fv(u('C'), C); gl.uniform3fv(u('bg'), bg); gl.uniform1f(u('gx'), C[0]);
    gl.uniform1i(u('nb'), b.length); gl.uniform1i(u('ng'), g.length);
    gl.uniform4fv(u('A'), flat(b.map(q => [...q.a, q.ra]))); gl.uniform4fv(u('B'), flat(b.map(q => [...q.b, q.rb])));
    gl.uniform4fv(u('F'), flat(b.map(q => [...VEC.norm(q.front), q.soft]))); gl.uniform4fv(u('M'), flat(b.map(q => [of(q.m[0]), of(q.m[1]), of(q.m[2]), Math.sign(q.a[0]) || 1])));
    if (g.length) { gl.uniform4fv(u('GA'), flat(g.map(q => [...q.a, 0]))); gl.uniform4fv(u('GB'), flat(g.map(q => [...q.b, q.r]))); gl.uniform4fv(u('GC'), flat(g.map(q => [q.t === 'rod' ? 0 : q.t === 'disc' ? 1 : 2, q.w || 0, q.c, 0]))); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }};
}

/** The figure for an exercise, moving. Drag to turn it. */
function Figure({spec, name}) {
  const at = useRef(null), calm = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches).current, [play, setPlay] = useState(!calm), [broken, setBroken] = useState(false), s = useRef({view: null, clock: 0, scale: 1, slow: 0}).current;
  s.play = play; s.spec = spec;
  useEffect(() => {
    const cv = at.current; let pen = null, id = 0, last = 0, from = null, shown = '', dead = false;
    try { pen = studio(cv); } catch (e) { /* shown as a missing picture below */ }
    if (!pen) { setBroken(true); return; }
    // Two seconds each way, with a short hold at both ends.
    const ease = c => { const u = (c % 4.4) / 2.2, h = u < 1 ? u : 2 - u, x = Math.min(1, Math.max(0, (h - 0.08) / 0.84)); return x * x * (3 - 2 * x); };
    const frame = t => {
      if (dead) return; id = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (document.hidden) return;
      if (s.play) { s.clock += dt; s.slow = dt > 0.036 ? s.slow + 1 : Math.max(0, s.slow - 0.5); if (s.slow > 14 && s.scale > 0.4) { s.scale *= 0.8; s.slow = 0; } } // drawn smaller on a phone that can't keep up
      const d = Math.min(2, devicePixelRatio || 1) * s.scale, w = Math.max(160, Math.round(Math.min(900, cv.clientWidth * d))), h = Math.round(w * cv.clientHeight / (cv.clientWidth || 1)) || w, now = JSON.stringify([s.clock, s.view, w, h, s.spec]);
      if (now === shown) return; shown = now;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      pen.draw(s.spec, ease(s.clock), {view: s.view || undefined});
    };
    const turn = (x, y) => { const v = s.view || MOVES[s.spec.movement].view; s.view = [v[0] - x, Math.max(-5, Math.min(60, v[1] + y))]; };
    cv.onpointerdown = e => { from = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { if (!from) return; turn((e.clientX - from[0]) * 0.5, (e.clientY - from[1]) * 0.25); from = [e.clientX, e.clientY]; };
    cv.onpointerup = cv.onpointercancel = () => { from = null; };
    cv.onkeydown = e => { const k = {ArrowLeft: 15, ArrowRight: -15}[e.key]; if (k) { e.preventDefault(); turn(-k, 0); } };
    if (calm) s.clock = 2;
    id = requestAnimationFrame(frame);
    return () => { dead = true; cancelAnimationFrame(id); const x = pen.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); };
  }, []);
  if (broken) return null;
  return html`<div class="figure"><canvas ref=${at} tabindex="0" role="img" aria-label=${`A figure doing ${name}. Drag to turn it.`}/><button class="round" aria-label=${play ? 'Pause' : 'Play'} onClick=${() => setPlay(!play)}><${Icon} n=${play ? 'pause' : 'play'} s=${20}/></button></div>`;
}

/* Small still pictures. One hidden canvas draws each once, a frame apart, and the result is kept flat. */
const stills = new Map(), stillQueue = []; let stillPen, stillBusy = false;
function drawStills() {
  const job = stillQueue.shift(); if (!job) { stillBusy = false; return; } stillBusy = true;
  if (!stills.has(job.key)) { const c = document.createElement('canvas'); c.width = c.height = 144; stillPen.draw(job.spec, 0.92); c.getContext('2d').drawImage(stillPen.gl.canvas, 0, 0); stills.set(job.key, c); }
  job.done(stills.get(job.key)); requestAnimationFrame(drawStills);
}
function Still({spec}) {
  const at = useRef(null), key = JSON.stringify(spec);
  useEffect(() => {
    if (stillPen === undefined) { const c = document.createElement('canvas'); c.width = c.height = 144; try { stillPen = studio(c); } catch (e) { stillPen = null; } }
    if (!stillPen) return;
    const el = at.current, eye = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; eye.disconnect(); stillQueue.push({key, spec, done: c => el.getContext('2d').drawImage(c, 0, 0)}); if (!stillBusy) drawStills(); }, {rootMargin: '200px'});
    eye.observe(el); return () => eye.disconnect();
  }, [key]);
  return html`<canvas class="still" width="144" height="144" ref=${at} aria-hidden="true"/>`;
}
