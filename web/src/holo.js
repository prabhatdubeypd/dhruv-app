import * as THREE from "three";

/* One mind of light: broken rings around a core of circuits. Gold while he listens and speaks, blue while he thinks.
   Called, he builds himself out of a point; dismissed, he folds back into it. */
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b), TAU = Math.PI * 2;
const add = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
function geo(pos, extra) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); for (const [k, a, n] of extra) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }

function voice(uni) {
  const g = new THREE.Group(), spin = [], rings = [];
  // Broken bands. Each piece has its own reach, so the ring looks cut from light.
  const band = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: `attribute float glow,ang; uniform float level,time; varying float b,a; varying vec2 u; void main(){ b=glow; a=ang; u=uv; vec3 p=position*(1.+level*.03+level*.01*sin(ang*24.+time*6.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 warm,hot; uniform float time,wake,level,hear; varying float b,a; varying vec2 u; void main(){ float cut=step(.1,fract(a*14.))*.75+.25; float sweep=pow(.5+.5*sin(a-time*1.6),14.); float x=b*cut*(.16+.85*wake+.9*level)+sweep*(.12+.4*wake+hear*.5)*b; gl_FragColor=vec4(mix(warm,hot,clamp(x*.8,0.,.85)),x); }` });
  const ring = (r, w, parts, tilt, speed, glow) => {
    const pos = [], gl = [], an = [], uv = [], hold = new THREE.Group(); let a = rnd(TAU);
    for (let i = 0; i < parts; i++) { const len = (TAU / parts) * rnd(0.95, 0.35), n = Math.ceil(len * 26), q = glow * rnd(1.15, 0.5), ww = w * rnd(1.2, 0.5);
      for (let k = 0; k < n; k++) { const s = a + (len * k) / n, e = a + (len * (k + 1)) / n, P = (t, rr) => [Math.cos(t) * rr, Math.sin(t) * rr, 0]; for (const [t, rr] of [[s, r], [e, r], [s, r + ww], [e, r], [e, r + ww], [s, r + ww]]) { pos.push(...P(t, rr)); gl.push(q); an.push(t); uv.push(0, 0); } }
      a += TAU / parts; }
    hold.add(new THREE.Mesh(geo(pos, [["glow", gl, 1], ["ang", an, 1], ["uv", uv, 2]]), band)); hold.rotation.set(...tilt); hold.userData.late = spin.length * 0.07; g.add(hold); rings.push(hold); spin.push([hold.children[0], speed]);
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
    vertexShader: `attribute float k,seed; uniform float time,wake,level,hear; varying float b; void main(){ float run=fract(time*(.25+seed*.5)+seed*13.); b=(.06+.34*wake)*(.4+seed)+exp(-pow((k-run*1.3+.1)*6.,2.))*(.08+.45*wake+1.3*level+.4*hear); vec3 p=position*(1.+level*.16*sin(seed*40.+time*9.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 warm,hot; varying float b; void main(){ gl_FragColor=vec4(mix(warm,hot,clamp(b*.6,0.,.9)),b); }` }));
  g.add(core); spin.push([core, 0.09]);
  const dp = [], ds = []; for (let i = 0; i < 700; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(rnd(1.2, 0.35)); dp.push(v.x, v.y, v.z); ds.push(i % 40 ? Math.random() * 0.4 : 1); }
  g.add(new THREE.Points(geo(dp, [["seed", ds, 1]]), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: `attribute float seed; uniform float time,wake,level,px; varying float b; void main(){ vec4 v=modelViewMatrix*vec4(position*(1.+level*.12*seed),1.); b=(.2+.6*wake+level)*(.5+.5*sin(time*2.+position.y*40.))*(.4+seed); gl_PointSize=px*(1.5+seed*(seed>.9?14.:4.))*(7./-v.z); gl_Position=projectionMatrix*v; }`, fragmentShader: `uniform vec3 warm,hot; varying float b; void main(){ float c=pow(max(0.,1.-length(gl_PointCoord-.5)*2.),2.4); gl_FragColor=vec4(mix(warm,vec3(1.),c*.6),c*b); }` })));
  return { g, spin, rings, core };
}

export function makeFace(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50), room = new THREE.Group(); scene.add(room);
  const val = (value) => ({ value }), uni = { time: val(0), wake: val(0), think: val(0), level: val(0), hear: val(0), px: val(1), warm: val(new THREE.Color("#ffa412")), hot: val(new THREE.Color("#ffe9b0")),  };
  const gold = voice(uni); room.add(gold.g);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*v; }", fragmentShader: "uniform vec3 warm,hot; uniform float wake,level,think; varying vec2 u; void main(){ float d=length(u); gl_FragColor=vec4(warm,(exp(-d*d*4.5)*.3+exp(-d*d*40.)*.4)*(.12+.7*wake+level*.9+think*.3)*smoothstep(1.,.5,d)); }" })); glow.frustumCulled = false; gold.g.add(glow);
  // Projector light on the floor.
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), new THREE.ShaderMaterial({ ...add, uniforms: uni, vertexShader: "varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform vec3 warm,hot; uniform float time,wake,level; varying vec2 u; void main(){ float d=length(u), a=atan(u.y,u.x); float w=fwidth(d)*1.3, x=0.; for(int i=1;i<4;i++){ float q=float(i)*.27; x+=(1.-smoothstep(0.,w,abs(d-q)))*step(.25,fract(a*float(i)*1.1+time*.05*float(i))); } gl_FragColor=vec4(warm,(x*.35+exp(-d*d*5.)*.3)*smoothstep(1.,.6,d)*(.25+.6*wake+level*.5)); }" })); pad.rotation.x = -Math.PI / 2; pad.position.y = -1.36; room.add(pad);
  const GOLD = new THREE.Color("#ffa412"), GHOT = new THREE.Color("#ffe9b0"), BHOT = new THREE.Color("#d8f3ff"), BLUE = new THREE.Color("#22b4ff");

  const s = { shown: true, awake: false, mode: "idle", level: () => 0, look: [0, 0] };
  let win = window, id = 0, last = 0, dead = false, turn = 0, drag = null, here = 0, still = false;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fit = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, d = Math.min(win.devicePixelRatio || 1, 1.5), a = w / h;
    r.setPixelRatio(d); r.setSize(w, h, false); cam.aspect = a;
    cam.position.set(0, 0.3, Math.max(5.9, 1.5 / (Math.tan((cam.fov * Math.PI) / 360) * a))); cam.lookAt(0, -0.06, 0); cam.updateProjectionMatrix();
    uni.px.value = d * Math.min(1.25, h / 620); r.render(scene, cam);
  };
  let ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; };
  const go = (k, v, sp) => (uni[k].value += (v - uni[k].value) * sp);
  function frame(t) {
    if (dead) return;
    id = win.requestAnimationFrame(frame);
    if (still && !s.shown) { last = t; return; } // Folded away: no drawing, no work for the graphics chip.
    if (t - last < (s.awake ? 15 : 32)) return;
    const dt = Math.min(0.1, (t - last) / 1000) * (calm ? 0.25 : 1); last = t; uni.time.value += dt;
    const T = uni.time.value, lv = s.level(), thinking = s.mode === "thinking";
    go("level", lv, 0.4); go("wake", s.awake ? 1 : 0.22, 0.06); go("think", thinking ? 1 : 0, 0.14); go("hear", s.mode === "listening" ? 1 : 0, 0.08);
    const mix = thinking ? Math.min(1, uni.think.value * 1.6) : uni.think.value; uni.warm.value.lerpColors(GOLD, BLUE, mix); uni.hot.value.lerpColors(GHOT, BHOT, mix);
    here = calm ? +s.shown : Math.max(0, Math.min(1, here + dt * (s.shown ? 1.25 : -2.2))); still = here === 0;
    gold.rings.forEach((o) => { const k = ease((here - o.userData.late * 0.6) / 0.55); o.scale.setScalar(Math.max(0.001, k)); o.rotation.z = (1 - Math.min(1, k)) * 3.5; });
    gold.core.scale.setScalar(Math.max(0.001, ease(here / 0.4))); glow.scale.setScalar(Math.max(0.001, ease(here / 0.3))); pad.scale.setScalar(Math.max(0.001, ease((here - 0.1) / 0.5)));
    for (const [o, v] of gold.spin) o.rotation.z += dt * v * (1 + uni.level.value * 3 + uni.hear.value * 0.6 + uni.think.value * 4);
    gold.g.rotation.y = Math.sin(T * 0.25) * 0.35; if (!calm) gold.g.position.y = 0.05 + Math.sin(T * 0.7) * 0.03;
    room.rotation.y += (turn + (calm ? 0 : s.look[0] * 0.13) - room.rotation.y) * 0.06; room.rotation.x += ((calm ? 0 : s.look[1] * 0.06) - room.rotation.x) * 0.06;
    r.render(scene, cam);
  }
  id = win.requestAnimationFrame(frame);
  const look = (e) => { s.look = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; if (drag != null) { turn = Math.max(-0.9, Math.min(0.9, turn + (e.clientX - drag) * 0.004)); drag = e.clientX; } };
  const down = (e) => { drag = e.clientX; }, up = () => { drag = null; };
  addEventListener("pointermove", look, { passive: true }); canvas.addEventListener("pointerdown", down); addEventListener("pointerup", up);
  return { state: s, moveTo(w) { win.cancelAnimationFrame(id); win = w; ro.disconnect(); ro = new w.ResizeObserver(fit); ro.observe(canvas); fit(); id = win.requestAnimationFrame(frame); }, stop() { dead = true; win.cancelAnimationFrame(id); ro.disconnect(); removeEventListener("pointermove", look); removeEventListener("pointerup", up); r.dispose(); } };
}
