import * as THREE from "three";
import { makeRhythm } from "./rhythm.js";
import { body, POINTS, SOLID } from "./bodies.js";

/* One mind of light: broken rings around a core of circuits. Gold while he listens and speaks, blue while he thinks.
   Called, he builds himself out of a point; dismissed, he folds back into it. */
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), TAU = Math.PI * 2;
const add = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
function geo(pos, extra) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); for (const [k, a, n] of extra) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }

function voice(uni) {
  const g = new THREE.Group(), spin = [], rings = [];
  // Broken bands. Each piece has its own reach, so the ring looks cut from light.
  const band = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: `attribute float glow,ang; uniform float level,time,react,bars[32]; varying float b,a; varying vec2 u; void main(){ float q=abs(mod(ang*10.2,62.)-31.); int i=int(q); float v=mix(bars[i],bars[min(31,i+1)],fract(q)); v*=v*react; b=glow*(1.+v*.55); a=ang; u=uv; vec3 p=position*(1.+level*.03+level*.01*sin(ang*24.+time*6.)+v*(.012+.1*uv.y)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 warm,hot; uniform float time,wake,level,hear; varying float b,a; varying vec2 u; void main(){ float cut=step(.1,fract(a*14.))*.75+.25; float sweep=pow(.5+.5*sin(a-time*1.6),14.); float x=b*cut*(.16+.85*wake+.9*level)+sweep*(.12+.4*wake+hear*.5)*b; gl_FragColor=vec4(mix(warm,hot,clamp(x*.8,0.,.85)),x); }` });
  const ring = (r, w, parts, tilt, speed, glow) => {
    const pos = [], gl = [], an = [], uv = [], hold = new THREE.Group(); let a = rnd(TAU);
    for (let i = 0; i < parts; i++) { const len = (TAU / parts) * rnd(0.95, 0.35), n = Math.ceil(len * 26), q = glow * rnd(1.15, 0.5), ww = w * rnd(1.2, 0.5);
      for (let k = 0; k < n; k++) { const s = a + (len * k) / n, e = a + (len * (k + 1)) / n, P = (t, rr) => [Math.cos(t) * rr, Math.sin(t) * rr, 0]; for (const [t, rr] of [[s, r], [e, r], [s, r + ww], [e, r], [e, r + ww], [s, r + ww]]) { pos.push(...P(t, rr)); gl.push(q); an.push(t); uv.push(0, rr === r ? 0 : Math.max(0.1, Math.min(1, w * 9))); } }
      a += TAU / parts; }
    hold.add(new THREE.Mesh(geo(pos, [["glow", gl, 1], ["ang", an, 1], ["uv", uv, 2]]), band)); hold.rotation.set(...tilt); hold.userData.late = spin.length * 0.07; hold.userData.tilt = tilt; hold.userData.swing = 0; g.add(hold); rings.push(hold); spin.push([hold.children[0], speed]);
  };
  ring(0.9, 0.13, 7, [0.12, 0.3, 0], 0.16, 1); ring(0.83, 0.025, 12, [0.12, 0.3, 0], -0.3, 0.9);
  ring(0.99, 0.012, 5, [0.2, -0.35, 0], 0.22, 0.9); ring(0.8, 0.05, 9, [1.25, 0.2, 0], -0.24, 0.7); ring(0.86, 0.03, 8, [0.2, 1.2, 0], 0.2, 0.7);
  ring(0.7, 0.02, 10, [0.9, 0.8, 0], 0.42, 0.8); ring(0.62, 0.035, 6, [-0.7, 0.7, 0], -0.5, 0.7); ring(1.12, 0.008, 3, [0.05, 0.1, 0], -0.1, 0.8);
  ring(1.2, 0.035, 44, [0.04, 0.06, 0], 0.05, 0.45); ring(1.32, 0.006, 4, [0.02, -0.08, 0], 0.13, 0.7); ring(1.05, 0.02, 5, [1.1, -0.5, 0], 0.3, 0.55);
  // The core: circuits that only turn at right angles, packed into a block, wrapped in curved threads.
  const pos = [], k = [], seed = [], push = (a, b, s, i) => { pos.push(...a, ...b); k.push(i, i + 0.12); seed.push(s, s); };
  for (let i = 0; i < 170; i++) { let p = [rnd(0.42, -0.42), rnd(0.34, -0.34), rnd(0.36, -0.36)]; const s = Math.random(); for (let j = 0; j < 8; j++) { const q = [...p], ax = (Math.random() * 3) | 0; q[ax] += rnd(0.2, -0.2); if (Math.abs(q[ax]) > [0.46, 0.38, 0.4][ax]) q[ax] = p[ax] * 0.8; push(p, q, s, j / 8); p = q; } }
  for (let i = 0; i < 46; i++) { const ax = new THREE.Vector3().randomDirection(), v = new THREE.Vector3().randomDirection().cross(ax).normalize().multiplyScalar(rnd(0.84, 0.55)), s = Math.random(), len = rnd(2.4, 0.6); let p = v.toArray(); for (let j = 1; j <= 24; j++) { const q = v.clone().applyAxisAngle(ax, (len * j) / 24).toArray(); push(p, q, s, j / 24); p = q; } }
  const core = new THREE.LineSegments(geo(pos, [["k", k, 1], ["seed", seed, 1]]), new THREE.ShaderMaterial({ ...add, uniforms: uni,
    vertexShader: `attribute float k,seed; uniform float time,wake,level,hear,hit[6]; varying float b; void main(){ float run=fract(time*(.25+seed*.5)+seed*13.); b=(.06+.34*wake)*(.4+seed)+exp(-pow((k-run*1.3+.1)*6.,2.))*(.08+.45*wake+1.3*level+.4*hear); int me=int(seed*5.99); b+=hit[me]*(.2+.5*seed); vec3 p=position*(1.+level*.16*sin(seed*40.+time*9.)+hit[0]*.16+hit[me]*.13); p.x+=(seed-.5)*hit[2]*.3; p.z+=(fract(seed*7.)-.5)*hit[4]*.4; p.y*=1.+hit[1]*.2; p.y+=sign(p.y)*level*.17*(1.-min(1.,abs(p.x)*1.7)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 warm,hot; varying float b; void main(){ gl_FragColor=vec4(mix(warm,hot,clamp(b*.6,0.,.9)),b); }` }));
  g.add(core); spin.push([core, 0.09]);
  const dp = [], ds = []; for (let i = 0; i < 700; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(rnd(1.2, 0.35)); dp.push(v.x, v.y, v.z); ds.push(i % 40 ? Math.random() * 0.4 : 1); }
  g.add(new THREE.Points(geo(dp, [["seed", ds, 1]]), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: `attribute float seed; uniform float time,wake,level,px,hit[6]; varying float b; void main(){ vec4 v=modelViewMatrix*vec4(position*(1.+level*.12*seed+hit[4]*.16+hit[0]*.08),1.); b=(1.+hit[5]*2.4*step(.12,seed))*(.2+.6*wake+level)*(.5+.5*sin(time*2.+position.y*40.))*(.4+seed); gl_PointSize=min(90.,px*(1.+hit[5]*.9)*(1.5+seed*(seed>.9?14.:4.))*(7./max(.5,-v.z))); gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform vec3 warm,hot; varying float b; void main(){ float c=pow(max(0.,1.-length(gl_PointCoord-.5)*2.),2.4); gl_FragColor=vec4(mix(warm,vec3(1.),c*.6),c*b); }` })));
  /* His mouth: a ring of bars that follow the sound of his voice, and a wave through the middle. */
  const bp = [], bi = [], bk = [], N = 72; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, m = Math.abs(((i / N) * 2 + 0.5) % 2 - 1), w = 0.022, q = [[-w, 0], [w, 0], [-w, 1], [w, 0], [w, 1], [-w, 1]]; for (const [x, k] of q) { bp.push(Math.cos(a) * 0.56 - Math.sin(a) * x, Math.sin(a) * 0.56 + Math.cos(a) * x, 0); bi.push(Math.min(31, Math.floor(m * 31))); bk.push(k); } }
  const mouth = new THREE.Mesh(geo(bp, [["band", bi, 1], ["k", bk, 1]]), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: "attribute float band,k; uniform float bars[32]; uniform float level; varying float b,o; void main(){ float v=bars[int(band)]; o=k; b=smoothstep(.02,.25,level+v*.5)*(.25+v*.6); vec3 p=position*(1.+k*(.03+v*.36)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }",
    fragmentShader: "uniform vec3 warm,hot; varying float b,o; void main(){ gl_FragColor=vec4(mix(hot,warm,o),b*(1.-o*.55)); }" }));
  const wp = [], wk = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 120; i++) for (const e of [0, 1]) { wp.push(((i + e) / 120) * 1.04 - 0.52, 0, 0); wk.push(j); }
  const wave = new THREE.LineSegments(geo(wp, [["row", wk, 1]]), new THREE.ShaderMaterial({ ...add, uniforms: uni,
    vertexShader: "attribute float row; uniform float bars[32]; uniform float time,level; varying float b; void main(){ float x=position.x/.52, e=pow(1.-x*x,1.5), v=bars[int(abs(x)*20.)]; float y=e*(sin(x*9.+time*11.+row*2.1)*.6+sin(x*17.-time*8.+row)*.4)*(level*.34+v*.12); b=e*smoothstep(.02,.2,level)*(1.-row*.25); gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,y,.47,1.); }",
    fragmentShader: "uniform vec3 hot; varying float b; void main(){ gl_FragColor=vec4(hot,b); }" })); wave.frustumCulled = mouth.frustumCulled = false;
  g.add(mouth, wave);
  /* Another body, for people who want one: a globe of thin circles instead of the block of circuits. */
  const gp = [], gk = []; for (let i = 0; i < 22; i++) { const lat = i < 11, t = lat ? (i / 10 - 0.5) * 2.7 : ((i - 11) / 11) * Math.PI; for (let j = 0; j < 64; j++) for (const e of [0, 1]) { const a = ((j + e) / 64) * TAU; if (lat) { const c = Math.cos(t) * 0.47; gp.push(Math.cos(a) * c, Math.sin(t) * 0.47, Math.sin(a) * c); } else gp.push(Math.cos(a) * Math.cos(t) * 0.47, Math.sin(a) * 0.47, Math.cos(a) * Math.sin(t) * 0.47); gk.push((j + e) / 64 + i * 0.13); } }
  const globe = new THREE.LineSegments(geo(gp, [["k", gk, 1]]), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: "attribute float k; uniform float time,wake,level,react,bars[32]; varying float b; void main(){ float v=bars[int(abs(mod(k*21.,62.)-31.))]*react; b=v*.5+.12+.3*wake+level*.5+pow(.5+.5*sin(k*6.283-time*3.),8.)*(.2+.6*wake); vec3 p=position*(1.+level*.12*sin(k*18.+time*7.)+v*.2); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }", fragmentShader: "uniform vec3 warm,hot; varying float b; void main(){ gl_FragColor=vec4(mix(warm,hot,b*.6),b); }" })); globe.visible = false; g.add(globe); spin.push([globe, 0.2]);
  /* His bodies of dust. `a` is where each point was, `b` where it goes, and `burst` throws all of them apart. */
  const zero = new Float32Array(POINTS * 3), was = body("rings"), to = body("rings"), fly = new Float32Array(POINTS * 4); for (let i = 0; i < POINTS; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(rnd(2.6, 0.7)); fly.set([v.x, v.y * 0.8, v.z, Math.random()], i * 4); }
  const cg = geo(zero, []); cg.setAttribute("a", new THREE.BufferAttribute(was, 4)); cg.setAttribute("b", new THREE.BufferAttribute(to, 4)); cg.setAttribute("fly", new THREE.BufferAttribute(fly, 4));
  const cloud = new THREE.Points(cg, new THREE.ShaderMaterial({ ...add, uniforms: uni,
    vertexShader: `attribute vec4 a,b,fly; uniform float time,wake,level,px,morph,burst,solid,show,react,hit[6],bars[32]; varying float v; void main(){ float m=smoothstep(0.,1.,clamp(morph*1.5-fly.w*.5,0.,1.)); float jaw=step(2.6,b.w)*step(.5,solid), k=b.w>2.05?b.w-2.:b.w; vec3 p=mix(a.xyz,b.xyz,m); p+=fly.xyz*sin(m*3.1416)*.16;
      p.y-=jaw*m*min(.11,level*.13); int i=int(fly.w*31.); p*=1.+(hit[0]*.07+bars[i]*react*.08)+level*.02*sin(fly.w*60.+time*8.); float e=1.-pow(1.-burst,2.4); vec3 s=fly.xyz*(1.+.12*sin(time*.6+fly.w*30.)); s.xz=mat2(cos(time*.12),-sin(time*.12),sin(time*.12),cos(time*.12))*s.xz; p=mix(p,s,e);
      vec4 q=modelViewMatrix*vec4(p,1.); float run=exp(-pow((fract(time*.22)*2.8-1.4-p.y)*7.,2.)); v=show*(.24+.85*wake+level*.6+run*.35*(1.-e))*(k*.8+.12)*(.72+.28*sin(time*3.+fly.w*50.))*(1.+hit[5]*.9*step(.6,fly.w)); v*=1.-.35*e;
      gl_PointSize=min(26.,px*(2.1+k*1.5+hit[4]*1.2)*(7./max(.5,-q.z))*length(modelMatrix[0].xyz)); gl_PointSize=max(1.8,gl_PointSize); gl_Position=projectionMatrix*q; }`,
    fragmentShader: "uniform vec3 warm,hot; varying float v; void main(){ float c=pow(max(0.,1.-length(gl_PointCoord-.5)*2.),1.5); gl_FragColor=vec4(mix(warm,hot,clamp(v*.75-.15,0.,.9)),c*v); }" })); cloud.frustumCulled = false; g.add(cloud);
  let now = "rings"; const become = (name) => { if (name === now) return; now = name; const b = cg.attributes.b, a = cg.attributes.a; a.array.set(b.array); b.array.set(body(name)); a.needsUpdate = b.needsUpdate = true; uni.morph.value = 0; };
  return { g, spin, rings, core, globe, mouth, wave, cloud, become };
}

/** `play`: he can be turned, zoomed and pulled apart with the mouse, touch or hands. */
export function makeFace(canvas, { play = false } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50), room = new THREE.Group(); scene.add(room);
  const val = (value) => ({ value }), uni = { time: val(0), wake: val(0), think: val(0), level: val(0), hear: val(0), px: val(1), clear: val(0), bars: val(new Array(32).fill(0)), hit: val(new Array(6).fill(0)), react: val(0), ripple: val([2, 2, 2]), morph: val(1), burst: val(0), solid: val(0), show: val(0), warm: val(new THREE.Color("#ffa412")), hot: val(new THREE.Color("#ffe9b0")),  };
  const gold = voice(uni); room.add(gold.g);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*v; }", fragmentShader: "uniform vec3 warm,hot; uniform float wake,level,think,clear,solid,burst,hit[6]; varying vec2 u; void main(){ float d=length(u); gl_FragColor=vec4(warm,(1.-.72*max(solid,burst))*(1.+hit[0]*.9)*(exp(-d*d*4.5)*.3+exp(-d*d*40.)*.4)*(.12+.7*wake+level*.9+think*.3)*smoothstep(1.,.5,d)*(1.-clear)); }" })); glow.frustumCulled = false; gold.g.add(glow);
  // Projector light on the floor.
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform vec3 warm,hot; uniform float time,wake,level,clear,ripple[3]; varying vec2 u; void main(){ float d=length(u), a=atan(u.y,u.x); float w=fwidth(d)*1.3, x=0.; for(int i=1;i<4;i++){ float q=float(i)*.27; x+=(1.-smoothstep(0.,w,abs(d-q)))*step(.25,fract(a*float(i)*1.1+time*.05*float(i))); } for(int i=0;i<3;i++) x+=exp(-pow((d-ripple[i])*22.,2.))*max(0.,1.-ripple[i])*2.4; gl_FragColor=vec4(warm,(x*.35+exp(-d*d*5.)*.3*(1.-clear))*smoothstep(1.,.6,d)*(.25+.6*wake+level*.5)); }" })); pad.rotation.x = -Math.PI / 2; pad.position.y = -1.36; room.add(pad);
  const GOLD = new THREE.Color("#ffa412"), GHOT = new THREE.Color("#ffe9b0"), BHOT = new THREE.Color("#d8f3ff"), BLUE = new THREE.Color("#22b4ff");
  const LOOKS = { gold: ["#ffa412", "#ffe9b0"], blue: ["#22b4ff", "#d8f3ff"], green: ["#27d977", "#d6ffe6"], red: ["#ff4a36", "#ffd9d0"], violet: ["#a45cff", "#ecdcff"], white: ["#dfe8ee", "#ffffff"] }; let worn = "";

  const s = { shown: true, awake: false, mode: "idle", level: () => 0, bars: null, sound: null, tune: null, motion: 0.55, color: "gold", shape: "rings", clear: false, tall: 0, dance: false, look: [0, 0] };
  /* Every sound moves its own part of him. The kick makes him jump and sends a ripple over the floor, bass sways and stretches him, drums tip him,
     singing leans him, claps and strings make him nod, cymbals make him shiver, and each ring follows its own slice of the sound. */
  const mine = makeRhythm(), theirs = makeRhythm(), NONE = makeRhythm(), d = { on: 0, side: 1, hits: 0, at: 0, kick: 0, spin: 0, spun: 0, x: 0, lean: 0, nod: 0, nodV: 0, tip: 0, tipV: 0, shake: 0, pull: 0, tall: 0, wave: 0, ring: 0 }; let R = NONE, heed = 0;
  function hearing(dt, talking) {
    const src = talking ? s.sound?.() : s.tune?.(); R = src ? (talking ? mine : theirs).feed(src.f, src.hz, dt) : NONE;
    const want = !src || calm ? 0 : (talking ? 0.6 : s.dance ? 1 : 0.7) * (s.dance ? 1 : Math.min(1.15, 0.3 + s.motion * 0.7)); heed += (want - heed) * Math.min(1, dt * (want > heed ? 10 : 5)); uni.react.value = heed;
    for (let i = 0; i < 6; i++) uni.hit.value[i] = R.hit[i] * heed; const w = uni.ripple.value; for (let i = 0; i < 3; i++) w[i] = Math.min(2, w[i] + dt * 1.5); if (heed > 0.3 && !talking && R.struck & 1) { w[d.ring] = 0.1; d.ring = (d.ring + 1) % 3; }
  }
  function groove(t, dt) {
    d.on += ((s.dance && !calm ? 1 : 0) - d.on) * Math.min(1, dt * 4); const S = R.struck, big = heed * (0.75 + Math.min(0.5, R.energy * 0.6));
    // Small answers to single sounds: these work while he speaks too.
    if (S & 4) d.tipV += d.side * 2.6 * R.hit[2] * big; if (S & 16) d.nodV += 2.4 * R.hit[4] * big; if (S & 32) d.shake = -Math.sign(d.shake || 1) * R.hit[5] * 0.045 * big; else d.shake *= Math.exp(-dt * 14);
    d.nodV += (-d.nod * 170 - d.nodV * 15) * dt; d.nod += d.nodV * dt; d.tipV += (-d.tip * 130 - d.tipV * 13) * dt; d.tip += d.tipV * dt; d.tall += (R.env[1] * big - d.tall) * Math.min(1, dt * 14); d.wave += ((R.env[3] - 0.35) * big - d.wave) * Math.min(1, dt * 7);
    if (d.on < 0.004) { d.spin = d.spun = d.x = d.lean = d.kick = 0; return; }
    // The steps: on every kick. A song without one is danced on its drums, and silence on his own slow count.
    const since = t - d.at, silent = R.loud < 0.1, step = silent ? since > 640 : (S & 1 && since > 140) || (since > 420 && S & 6) || since > 1400;
    if (step) { d.at = t; d.hits++; d.side = -d.side; d.kick = silent ? 0.45 : Math.max(0.35, R.hit[0], R.hit[1] * 0.8) * (0.8 + R.energy * 0.4); if ((d.hits >> 3) % 4 === 1) d.spin += Math.PI / 2; }
    d.kick *= Math.exp(-dt * 6); const move = (d.hits >> 3) % 4, k = Math.min(1, dt * 11); d.spun += (d.spin - d.spun) * k;
    d.x += (d.side * (move === 1 ? 0.06 : move === 3 ? 0.28 : 0.18) - d.x) * k; d.lean += (-d.side * (move === 3 ? 0.28 : move === 0 ? 0.16 : 0.08) - d.lean) * k; d.pull = move === 2 ? d.kick * 0.75 : 0;
  }
  let calmBody = 0, win = window, id = 0, last = 0, dead = false, turn = 0, tilt = 0, spinX = 0, spinY = 0, size = 1, want = 1, base = 1, wide = 1, high = 1, px = 0, py = 0, toX = 0, toY = 0, hand = 0, pull = 0, apart = 0, drag = null, fingers = new Map(), gap = 0, here = 0, still = false;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* Where he stands, in screen points from the middle. The picture is shifted, not the model, so he keeps his shape at the edges. */
  const view = () => { if (px || py) cam.setViewOffset(wide, high, -px, -py, wide, high); else cam.clearViewOffset(); }, keepIn = () => { const mx = wide * 0.5 + 40 * size, my = high * 0.5 + 40 * size; toX = Math.max(-mx, Math.min(mx, toX)); toY = Math.max(-my, Math.min(my, toY)); };
  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, d = Math.min(win.devicePixelRatio || 1, 1.5, Math.max(0.8, Math.sqrt(2.3e6 / (w * h)))), a = w / h; wide = w; high = h; base = s.tall ? Math.min(1, s.tall / h) : 1;
    r.setPixelRatio(d); r.setSize(w, h, false); cam.aspect = a;
    cam.position.set(0, 0.3, Math.max(5.9, 1.5 / (Math.tan((cam.fov * Math.PI) / 360) * a))); cam.lookAt(0, -0.06, 0); cam.updateProjectionMatrix();
    uni.px.value = d * Math.min(1.25, (s.tall || h) / 620); view(); r.render(scene, cam);
  };
  let ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; };
  const go = (k, v, sp) => (uni[k].value += (v - uni[k].value) * sp);
  function frame(t) {
    if (dead) return;
    id = win.requestAnimationFrame(frame);
    if (still && !s.shown) { last = t; return; } // Folded away: no drawing, no work for the graphics chip.
    if (t - last < (s.awake ? 15 : 32)) return;
    const dt = Math.min(0.1, (t - last) / 1000) * (calm ? 0.25 : 1); last = t; const mo = s.dance ? Math.max(0.8, s.motion) : s.motion; uni.time.value += dt * mo;
    const T = uni.time.value, voiceNow = s.level(), talking = voiceNow > 0 || (heed > 0.05 && R === mine && !s.tune); hearing(dt, talking); const lv = Math.max(voiceNow, (R === theirs ? R.loud * 0.28 + R.hit[0] * 0.25 + R.env[3] * 0.12 : 0) * heed), thinking = s.mode === "thinking";
    go("level", lv, 0.4); go("wake", s.awake ? 1 : 0.22, 0.06); go("think", thinking ? 1 : 0, 0.14); go("hear", s.mode === "listening" ? 1 : 0, 0.08);
    if (worn !== s.color + s.shape) { worn = s.color + s.shape; const l = LOOKS[s.color] || LOOKS.gold, b = s.color === "blue" ? LOOKS.gold : LOOKS.blue; GOLD.set(l[0]); GHOT.set(l[1]); BLUE.set(b[0]); BHOT.set(b[1]); gold.become(s.shape in SOLID ? s.shape : "rings"); }
    /* Bodies of dust and the body of rings change places. In a burst only the dust is there. */
    { const body = s.shape in SOLID, want = s.dust ? 1 : 0, sp = Math.min(1, dt * (want ? 5 : 2.6)); uni.burst.value += (want - uni.burst.value) * sp; if (uni.burst.value < 0.002 && !want) uni.burst.value = 0; uni.morph.value = Math.min(1, uni.morph.value + dt * 0.95); uni.solid.value += ((body ? 1 : 0) - uni.solid.value) * Math.min(1, dt * 4); uni.show.value = Math.max(uni.solid.value, Math.min(1, uni.burst.value * 6)) * Math.min(1, here * 2);
      calmBody = Math.max(uni.solid.value, Math.min(1, uni.burst.value * 2.2)); const whole = calmBody < 0.97; gold.cloud.visible = uni.show.value > 0.01; gold.globe.visible = s.shape === "globe" && whole; gold.core.visible = s.shape !== "globe" && whole; gold.mouth.visible = gold.wave.visible = whole; gold.rings.forEach((o, i) => { o.visible = body ? (i === 8 || i === 9 ? s.shape !== "armour" : whole) : whole && (s.shape !== "light" || i % 3 === 0); }); }
    uni.clear.value = s.clear ? 1 : Math.max(0, Math.min(0.93, (size * base - 1.4) / 3)); // Close up, the glow would only be fog.
    const real = R !== NONE ? R.bars : voiceNow > 0 && s.bars?.(); for (let i = 0; i < 32; i++) { const v = real ? real[i] : voiceNow * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + T * (5 + (i % 5))))) * (1 - i / 44); uni.bars.value[i] = R !== NONE ? v : uni.bars.value[i] + (v - uni.bars.value[i]) * (v > uni.bars.value[i] ? 0.55 : 0.2); }
    const mix = thinking ? Math.min(1, uni.think.value * 1.6) : uni.think.value; uni.warm.value.lerpColors(GOLD, BLUE, mix); uni.hot.value.lerpColors(GHOT, BHOT, mix);
    here = calm ? +s.shown : Math.max(0, Math.min(1, here + dt * (s.shown ? 1.25 : -2.2))); still = here === 0;
    gold.rings.forEach((o, i) => { const n = i % 6, slice = (R.bars[(i * 3) % 32] + R.bars[(i * 3 + 1) % 32]) * 0.5 * heed, u = o.userData; if (R.struck & (1 << n)) u.swing = (i % 2 ? 1 : -1) * R.hit[n] * heed * 0.32; else u.swing *= Math.exp(-dt * 7); o.rotation.x = u.tilt[0] + u.swing; o.rotation.y = u.tilt[1] - u.swing * 0.7; o.children[0].rotation.z += Math.abs(u.swing) * dt * 5 * (i % 2 ? 1 : -1); const k = ease((here - o.userData.late * 0.6) / 0.55); o.scale.setScalar(Math.max(0.001, k) * (1 + slice * 0.085) * (1 + pull * (0.1 + (o.userData.late / 0.07) * 0.055))); o.position.z = pull * ((o.userData.late / 0.07) % 2 ? 1 : -1) * 0.1 * (o.userData.late / 0.07) * 0.35; o.rotation.z = (1 - Math.min(1, k)) * 3.5; });
    gold.core.scale.setScalar(Math.max(0.001, ease(here / 0.4)) * (1 + pull * 0.45) * (1 - calmBody * 0.98)); gold.mouth.scale.setScalar(1 - calmBody * 0.98); gold.globe.scale.copy(gold.core.scale); glow.scale.setScalar(Math.max(0.001, ease(here / 0.3))); pad.scale.setScalar(Math.max(0.001, ease((here - 0.1) / 0.5)));
    for (const [o, v] of gold.spin) o.rotation.z += dt * mo * v * (1 + uni.level.value * 1.6 + uni.hear.value * 0.4 + uni.think.value * 1.8);
    gold.g.rotation.y = Math.sin(T * 0.25) * 0.35; if (!calm) gold.g.position.y = 0.05 + Math.sin(T * 0.7) * 0.03;
    groove(t, dt); gold.g.position.x = d.x * d.on; gold.g.rotation.z = d.lean * d.on + d.tip * 0.16 + d.shake + d.wave * 0.1; gold.g.rotation.x = d.nod * 0.2; gold.g.rotation.y += d.spun * d.on; gold.g.position.y += (d.kick * 0.17 - 0.04) * d.on; gold.g.scale.setScalar(1 + d.kick * 0.09 * d.on); gold.g.scale.y *= 1 + d.tall * 0.055; gold.g.scale.x *= 1 - d.tall * 0.02; if (d.pull) pull += (d.pull - pull) * 0.3 * d.on;
    size += (want - size) * 0.16; pull += (apart - pull) * 0.09; if (Math.abs(toX - px) + Math.abs(toY - py) > 0.05) { px += (toX - px) * 0.16; py += (toY - py) * 0.16; view(); } room.scale.setScalar(size * base); if (drag == null) { turn += spinX; tilt += spinY; spinX *= 0.95; spinY *= 0.92; } tilt = Math.max(-1.3, Math.min(1.3, tilt));
    room.rotation.y += (turn + (calm ? 0 : s.look[0] * 0.13) - room.rotation.y) * (play ? 0.2 : 0.06); room.rotation.x += (tilt + (calm ? 0 : s.look[1] * 0.06) - room.rotation.x) * (play ? 0.2 : 0.06);
    r.render(scene, cam);
  }
  id = win.requestAnimationFrame(frame);
  const look = (e) => { s.look = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; 
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (play && fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) { zoomTo(want * (d / gap), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } gap = d; return; }
    if (drag == null) return; if (!play) { turn = Math.max(-0.9, Math.min(0.9, turn + (e.clientX - drag[0]) * 0.004)); drag = [e.clientX, e.clientY]; return; }
    if (hand === 0) { const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; toX += dx; toY += dy; px += dx; py += dy; keepIn(); view(); if (!calm) d.tipV -= dx * 0.02; drag = [e.clientX, e.clientY]; return; } // Held with the left button he comes along. With the right one he turns.
    spinX = (e.clientX - drag[0]) * 0.008; spinY = (e.clientY - drag[1]) * 0.006; turn += spinX; tilt += spinY; drag = [e.clientX, e.clientY]; };
  const zoomTo = (v, x, y) => { const to = Math.max(0.12, Math.min(14, v)), k = to / want; want = to; if (x != null) { const b = canvas.getBoundingClientRect(), cx = x - b.x - b.width / 2, cy = y - b.y - b.height / 2; toX = cx + (toX - cx) * k; toY = cy + (toY - cy) * k; } if (want <= 1.05) keepIn(); s.moved?.(); }, wheel = (e) => { e.preventDefault(); zoomTo(want * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY); }, open = () => { apart = apart > 0.5 ? 0 : 1; };
  const noMenu = (e) => e.preventDefault(); if (play) { canvas.addEventListener("contextmenu", noMenu); canvas.addEventListener("wheel", wheel, { passive: false }); canvas.addEventListener("dblclick", open); }
  const down = (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); drag = [e.clientX, e.clientY]; hand = play && e.button !== 2 && !e.shiftKey ? 0 : 2; spinX = spinY = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ } }, up = (e) => { fingers.delete(e.pointerId); gap = 0; if (!fingers.size) { if (drag) s.moved?.(); drag = null; } };
  addEventListener("pointermove", look, { passive: true }); canvas.addEventListener("pointerdown", down); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  return { state: s, get zoom() { return want; }, get held() { return drag != null; }, zoomTo, pullApart(v) { apart = v; }, turnBy(x, y) { spinX = x * 0.35; spinY = y * 0.35; turn += x; tilt += y; }, /** Where he is on the screen, and how far his body reaches. */ get spot() { return { x: wide / 2 + px, y: high / 2 + py, r: (high * 0.36) * base * size }; }, get place() { return { x: toX / wide, y: toY / high, size: want }; },
    goTo(p, now) { if (p.x != null) { toX = p.x * wide; toY = p.y * high; } if (p.size) want = Math.max(0.12, Math.min(14, p.size)); if (now) { px = toX; py = toY; size = want; view(); } }, slide(x, y) { toX += x * wide; toY += y * high; keepIn(); }, fit,
    reset() { want = 1; apart = turn = tilt = spinX = spinY = toX = toY = 0; }, moveTo(w) { win.cancelAnimationFrame(id); win = w; ro.disconnect(); ro = new w.ResizeObserver(fit); ro.observe(canvas); fit(); id = win.requestAnimationFrame(frame); }, stop() { dead = true; win.cancelAnimationFrame(id); ro.disconnect(); removeEventListener("pointermove", look); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); r.dispose(); } };
}
