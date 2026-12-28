import { makeFace } from "../web/src/holo.js";
import { listenTo } from "../web/src/rhythm.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, phone = matchMedia("(max-width: 820px)");

/* ---- the orb: the same one the app uses. It drifts to its place for each part of the page. ---- */
const orb = $("#orb"); let face = null, loud = 0;
try { face = makeFace(orb); Object.assign(face.state, { shown: true, awake: true, level: () => loud }); } catch { document.body.classList.add("flat"); }
// where he stands: x and y from the middle of the screen, in parts of it, then size and strength
const SPOT = { hero: [0, -0.04, 1, 1], talk: [0.21, -0.05, 0.86, 1], side: [0.27, 0, 0.72, 0.8], off: [0, -0.02, 0.6, 0], end: [0.26, -0.04, 0.72, 0.85] };
const SMALL = { hero: [0, -0.07, 1, 1], talk: [0, 0.19, 0.72, 1], side: [0, 0, 1, 0.13], off: [0, 0, 0.8, 0], end: [0, 0, 1, 0.12] };
let now = [...SPOT.hero], goal = SPOT.hero;
const parts = $$("[data-orb]");
function place() { const mid = innerHeight * 0.55, p = parts.findLast((s) => s.getBoundingClientRect().top < mid) || parts[0]; goal = (phone.matches ? SMALL : SPOT)[p.dataset.orb]; if (face) face.state.shown = goal[3] > 0; }
addEventListener("scroll", place, { passive: true }); addEventListener("resize", place); place(); now = [...goal];

/* ---- the sky: stars leave trails around him, longer the further you go ---- */
const sky = $("#stars"), ctx = sky.getContext("2d"), stars = Array.from({ length: 150 }, () => ({ r: 0.2 + Math.random() ** 0.8 * 1.25, a: Math.random() * 6.283, w: Math.random() < 0.12 ? 1.6 : 0.8, b: 0.12 + Math.random() * 0.4, l: 0.5 + Math.random(), gold: Math.random() < 0.3 }));
let W = 0, H = 0, turn = 0, trail = 0, lastY = scrollY, rush = 0;
const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; sky.width = W * d; sky.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineCap = "round"; };
addEventListener("resize", fit); fit();
let before = performance.now(), slow = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden) { before = t; return; }
  const dt = Math.min(0.05, (t - before) / 1000); before = t;
  for (let i = 0; i < 4; i++) now[i] += (goal[i] - now[i]) * (calm ? 1 : 1 - Math.exp(-dt * 4.5));
  orb.style.transform = `translate(${now[0] * W}px, ${now[1] * H}px) scale(${now[2]})`; orb.style.opacity = now[3];
  rush += (Math.abs(scrollY - lastY) / Math.max(dt, 0.001) / 9000 - rush) * 0.08; const moved = scrollY - lastY; lastY = scrollY;
  const far = scrollY / Math.max(1, document.documentElement.scrollHeight - H); trail += ((0.05 + far * 1.5 + Math.min(0.5, rush)) - trail) * 0.06;
  turn += calm ? 0 : dt * 0.012 + moved * 0.00022;
  if (calm && slow++ % 6) return;
  const cx = W / 2 + now[0] * W, cy = H / 2 + now[1] * H, R = Math.max(W, H) * 0.72;
  ctx.clearRect(0, 0, W, H);
  for (const s of stars) { const a = s.a + turn * s.l; ctx.beginPath(); ctx.arc(cx, cy, s.r * R, a - trail * s.l, a); ctx.lineWidth = s.w; ctx.strokeStyle = s.gold ? `rgba(255,176,64,${s.b})` : `rgba(226,218,204,${s.b * 0.75})`; ctx.stroke(); }
}
requestAnimationFrame(frame);

/* ---- the full guide comes along with the installer ---- */
let given = 0;
$$("a.get").forEach((a) => a.addEventListener("click", () => {
  if (Date.now() - given < 60000) return; given = Date.now(); // Pressing twice gives one guide.
  const g = document.createElement("a"); g.href = "./Dhruv-Guide.pdf"; g.download = "Dhruv-Guide.pdf"; document.body.append(g); g.click(); g.remove();
}));

/* ---- talk to him ---- */
const SAY = {
  call: { reply: "Call Mummy now?", ask: ["yes", "Calling Mummy.", "no", "Okay, I won’t."] },
  late: { reply: "राहुल को “मैं लेट हूँ” भेजूँ?", ask: ["sent", "भेज दिया।", "nahi", "ठीक है, नहीं करूँगा।"], hi: 1 },
  song: { reply: "Playing Kesariya." }, water: { reply: "ठीक है, 20 मिनट बाद याद दिला दूँगा।", hi: 1 }, who: { reply: "मैं ध्रुव हूँ, इस लैपटॉप पर आपका साथी।", hi: 1 },
};
const what = $(".what"), yn = $(".yn"); let audio = null, probe = null, clip = null, open = null, turnNo = 0;
const mode = (m) => { if (face) face.state.mode = m; document.body.dataset.mode = m; };
const tell = (text, hi) => { what.lang = hi ? "hi" : "en"; what.textContent = text; what.classList.remove("in"); void what.offsetWidth; what.classList.add("in"); };
function voice(name, mine) {
  clip?.pause(); clip = new Audio(`./voice/${name}.mp3`);
  try { audio ||= new AudioContext(); audio.resume(); probe = audio.createAnalyser(); probe.fftSize = 512; const own = audio.createAnalyser(); probe.connect(own); if (face) face.state.sound = listenTo(own); audio.createMediaElementSource(clip).connect(probe).connect(audio.destination); } catch { probe = null; }
  const data = new Uint8Array(512); let on = true;
  const hear = () => { if (!on || mine !== turnNo) { if (mine === turnNo) loud = 0; return; } if (probe) { probe.getByteTimeDomainData(data); let m = 0; for (const x of data) m = Math.max(m, Math.abs(x - 128)); loud += (Math.min(0.75, m / 95) - loud) * 0.4; } requestAnimationFrame(hear); };
  clip.onended = clip.onerror = () => { on = false; }; clip.play().then(hear, () => { on = false; });
}
async function answer(text, name, hi, wait = 750) {
  const mine = ++turnNo; clip?.pause(); loud = 0; if (phone.matches) $(".reply").scrollIntoView({ block: "end", behavior: calm ? "auto" : "smooth" }); yn.hidden = true; mode("thinking"); tell("…");
  await new Promise((r) => setTimeout(r, wait)); if (mine !== turnNo) return false;
  mode("idle"); tell(text, hi); voice(name, mine); return true;
}
$$("[data-say]").forEach((b) => b.addEventListener("click", async () => {
  const s = SAY[b.dataset.say]; $$("[data-say]").forEach((x) => x.setAttribute("aria-pressed", x === b)); open = null;
  if (await answer(s.reply, b.dataset.say, s.hi) && s.ask) { open = s; $("[data-yes]").textContent = s.hi ? "हाँ" : "Yes"; $("[data-no]").textContent = s.hi ? "नहीं" : "No"; yn.hidden = false; }
}));
$("[data-yes]").addEventListener("click", () => { if (open) answer(open.ask[1], open.ask[0], open.hi, 350); });
$("[data-no]").addEventListener("click", () => { if (open) answer(open.ask[3], open.ask[2], open.hi, 200); });

/* The size and version come from the newest release, so the page never says something old. */
fetch("https://api.github.com/repos/prabhatdubeypd/dhruv-app/releases/latest").then((r) => (r.ok ? r.json() : null)).then((r) => {
  const a = r?.assets?.find((x) => x.name === "Dhruv-Setup.exe"); if (a) $$(".size").forEach((e) => { e.textContent = `Free. Version ${r.tag_name.replace(/^v/, "")}, ${Math.round(a.size / 1e6)} MB.`; });
}).catch(() => {});
