import { createServer } from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, normalize, extname } from "node:path";
import { spawn } from "node:child_process";
import { WebSocketServer } from "ws";
import { DATA, all, run, settings, setSetting, spent } from "./store.js";
import { setSecret, secretList } from "./secrets.js";
import { makeAgent } from "./agent.js";
import { wake, called, maybeHindi, learn, nameLike, commands, isStop, isSleep, isYes, isNo, unfinished, joined, trimmed, phantom } from "./intents.js";
import { langOf, inHindi } from "./hindi.js";
import { due, greeting } from "./skills/daily.js";
import { phoneReset } from "./skills/phone.js";
import { hear, hearHindi, named, speak, pieces, makeCutter, earsReady, voiceReady, warmEars, warmVoice } from "./speech.js";
import { localReady, onlineReady, warm, hearOnline, earsOnline } from "./brain.js";
import { psStop } from "./ps.js";

const PORT = +(process.env.DHRUV_PORT || 4777), DIST = fileURLToPath(new URL("../dist", import.meta.url));
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]), ORIGINS = new Set([...HOSTS].map((h) => `http://${h}`));
const KEY = randomBytes(24).toString("hex");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const CSP = `default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws://localhost:${PORT} ws://127.0.0.1:${PORT}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;

/* Only this laptop can reach him, and only his own page can talk to him: other websites don't know the key and fail the address check. */
const server = createServer(async (req, res) => {
  if (!HOSTS.has(req.headers.host) || req.method !== "GET") { res.writeHead(403); return res.end(); }
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^[\\/]+/, "") || "index.html";
  const f = join(DIST, path);
  if (!f.startsWith(DIST) || !existsSync(f)) { res.writeHead(404); return res.end("Not found"); }
  let body = await fs.readFile(f);
  const head = { "content-type": TYPES[extname(f)] || "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "cross-origin-resource-policy": "same-origin" };
  if (path === "index.html") body = body.toString().replace("__KEY__", KEY);
  res.writeHead(200, head); res.end(body);
});
const good = (k) => { const a = Buffer.from(String(k || "")), b = Buffer.from(KEY); return a.length === b.length && timingSafeEqual(a, b); };
const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });
server.on("upgrade", (req, sock, head) => {
  const u = new URL(req.url, "http://x");
  if (!HOSTS.has(req.headers.host) || !ORIGINS.has(req.headers.origin) || !good(u.searchParams.get("key"))) return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws));
});

const HELLO = ["I'm here.", "Yes?", "Listening.", "Go ahead."];
learn(settings().nameHeard);
let live = null, greet = !!process.env.DHRUV_GREET;
wss.on("connection", (ws) => {
  if (live) { live.send(JSON.stringify({ type: "moved" })); live.close(); }
  live = ws;
  const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  let awake = false, sleepAt = 0, speaking = false, utter = 0, early = false, cutter = earsReady() ? makeCutter(() => { if (!awake && !early && !speaking && !teaching) { early = true; send({ type: "awake", on: true }); } }) : null;
  const stay = (ms = 14000) => { if (!awake && !early) send({ type: "awake", on: true }); early = false; awake = true; sleepAt = Date.now() + ms; };
  const rest = () => { if (awake || early) send({ type: "awake", on: false }); awake = early = false; };
  let voice = Promise.resolve();
  const aloud = (text) => { const n = utter; voice = voice.then(async () => {
    if (!voiceReady()) return;
    for (const p of pieces(text)) { if (n !== utter) return; const a = await speak(p); if (n !== utter || ws.readyState !== 1) return; const h = Buffer.alloc(4); h.writeUInt32LE(a.rate); const pcm = Int16Array.from(a.samples, (x) => Math.max(-1, Math.min(1, x)) * 32767); ws.send(Buffer.concat([h, Buffer.from(pcm.buffer)])); }
    send({ type: "said" });
  }).catch((e) => console.error("voice:", e.message)); };
  const agent = makeAgent((m) => { if (m.type === "changed") return state(); send(m); if (m.type === "say") { stay(m.asking ? 60000 : 14000); if (!m.spoken) aloud(m.text); } if (m.type === "part") aloud(m.text); if (m.type === "quiet") utter++; });
  const hush = () => { agent.halt(); };
  const mine = (t) => (agent.lang === "hi" ? inHindi(t).text : t);
  const hello = (heard = "") => { if (/[\p{L}]/u.test(heard)) agent.lang = langOf(heard, agent.lang); stay(); const t = mine(HELLO[Math.floor(Math.random() * HELLO.length)]); send({ type: "say", text: t, small: true }); aloud(t); };

  let teaching = 0;
  /** The user says his name a few times, and he keeps how it sounds to him. Only the spelling is kept, never the sound. */
  async function lesson(samples) {
    const n = nameLike((await hear(samples)).text); if (!n) return send({ type: "teach", left: teaching, note: "I didn't catch that. Say only my name." });
    setSetting("nameHeard", [...new Set([...settings().nameHeard, n])].slice(-24)); learn(settings().nameHeard); teaching--; send({ type: "teach", left: teaching }); if (!teaching) { state(); hello(); }
  }
  let half = null; // The start of a sentence he paused in.
  const finish = () => { if (!half) return; if (cutter?.talking || waiting) { half.timer = setTimeout(finish, 700); return; } const t = trimmed(half.text); half = null; send({ type: "heard", text: t }); stay(); agent.handle(t); };
  async function heard(samples) {
    if (samples.length < 16000 * 0.25) return;
    if (teaching) return lesson(samples);
    const wasAwake = awake, wasSpeaking = speaking;
    // Awake, the exact ears listen, if the user turned them on. Asleep, only this laptop does.
    const byName = !wasAwake && !wasSpeaking && named(samples); // His name was heard as a sound.
    if (byName && samples.length < 20000) return hello(); // Only his name: answer at once.
    const exact = (wasAwake || byName) && !wasSpeaking ? await hearOnline(samples) : null;
    let { text, lang } = exact != null ? { text: exact, lang: "" } : await hear(samples);
    if (!text || /^[\s([♪*]/.test(text) || phantom(text)) return;
    if (isStop(text)) { if (half) { clearTimeout(half.timer); half = null; } if (wasSpeaking || wasAwake) { hush(); stay(8000); } return; }
    if (wasSpeaking) return; // His own voice can reach the microphone. Only "stop" counts while he talks.
    let w = wake(text) || (byName ? called(text) : null);
    if (!w && !wasAwake && lang === "en" && maybeHindi(text)) { const h = await hearHindi(samples), x = h && wake(h); if (x) { w = x; text = h; lang = "hi"; } }
    if (!wasAwake) {
      if (!w) return; // Not for him: the words are dropped here, never saved or sent.
      stay();
      if (!w.rest) return hello(lang === "hi" ? text : "");
      const better = exact ?? (await hearOnline(samples)); // He was called with a request: hear the request exactly.
      text = (better && (wake(better)?.rest || better)) || w.rest; if (better) lang = "";
    } else if (w) { if (!w.rest) return hello(lang === "hi" ? text : ""); text = w.rest; }
    // A clear command is done at once. Anything longer in English is heard again, carefully.
    if (lang === "en" && !agent.waiting && !commands(text) && !isSleep(text)) { const again = (await hear(samples, true)).text; text = wake(again)?.rest || again || text; }
    if ((text.match(/\p{L}/gu) || []).length < 3 && !agent.waiting) return;
    if (isSleep(text) && !agent.waiting) { agent.lang = langOf(text, agent.lang); const bye = mine("Call me when you need me."); send({ type: "say", text: bye }); aloud(bye); return rest(); }
    if (agent.waiting && !isYes(text) && !isNo(text) && text.split(" ").length < 2) return;
    if (half) { clearTimeout(half.timer); text = joined(half.text, text); half = null; }
    if (unfinished(text) && !agent.waiting) { half = { text, timer: setTimeout(finish, 4000) }; send({ type: "heard", text: `${text.replace(/[\s.]+$/, "")}…` }); return stay(); }
    send({ type: "heard", text }); stay();
    await agent.handle(text);
  }
  let queue = Promise.resolve(), waiting = 0;
  const state = () => send({ type: "hello", ears: !!cutter, voice: voiceReady(), local: localReady(), online: onlineReady(), settings: settings(), spent: spent(), secrets: secretList() });
  const lists = () => send({ type: "lists", spent: spent(), facts: all("SELECT id,text FROM fact ORDER BY id DESC LIMIT 200"), talk: all("SELECT id,at,who,text FROM talk ORDER BY id DESC LIMIT 120"), items: all("SELECT id,kind,text,due,repeat FROM item WHERE done=0 ORDER BY COALESCE(due,at)"), people: all("SELECT id,name,phone,email FROM contact ORDER BY name"), log: all("SELECT id,at,action,detail,result FROM log ORDER BY id DESC LIMIT 120") });
  const TABLE = { fact: "fact", talk: "talk", item: "item", person: "contact" };

  ws.on("message", async (d, binary) => {
    try {
      if (binary) {
        if (!cutter) return;
        const b = Buffer.from(d), f = Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length >> 1), (x) => x / 32768);
        for (const s of cutter.push(f)) { if (waiting > 2) continue; waiting++; queue = queue.then(() => heard(s)).catch((e) => console.error("hearing:", e.message)).then(() => { if (early && !awake) rest(); }).finally(() => { waiting--; }); }
        return;
      }
      const m = JSON.parse(d.toString());
      if (m.type === "text") { hushVoice(); stay(); await agent.handle(m.text); lists(); }
      else if (m.type === "answer") { hushVoice(); await agent.handle(m.yes ? "yes" : "no"); lists(); }
      else if (m.type === "stop") { hush(); }
      else if (m.type === "speaking") { speaking = !!m.on; if (!speaking && awake) stay(agent.waiting ? 60000 : 14000); }
      else if (m.type === "teach") { teaching = m.on ? 5 : 0; send({ type: "teach", left: teaching }); }
      else if (m.type === "forgetName") { setSetting("nameHeard", []); learn([]); state(); }
      else if (m.type === "wake") hello();
      else if (m.type === "mic" && !m.on) cutter?.reset();
      else if (m.type === "lists") lists();
      else if (m.type === "erase" && TABLE[m.what]) { run(`DELETE FROM ${TABLE[m.what]} WHERE id=?`, +m.id); lists(); }
      else if (m.type === "edit" && m.what === "fact" && m.text?.trim()) { run("UPDATE fact SET text=? WHERE id=?", String(m.text).trim(), +m.id); lists(); }
      else if (m.type === "person") { run("INSERT INTO contact(name,phone,email) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET phone=excluded.phone,email=excluded.email", String(m.name).trim(), String(m.phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1"), String(m.email || "").trim()); lists(); }
      else if (m.type === "eraseTalk") { run("DELETE FROM talk"); lists(); }
      else if (m.type === "setting") { setSetting(m.key, m.value); state(); }
      else if (m.type === "secret") { await setSecret(m.name, m.value); if (m.name === "phonePin") phoneReset(); state(); }
    } catch (e) { send({ type: "error", text: e.message }); }
  });
  const hushVoice = () => { utter++; send({ type: "quiet" }); };
  const tick = setInterval(() => {
    if (awake && Date.now() > sleepAt && !speaking && !cutter?.talking) rest();
    for (const r of due()) { const t = mine(r.kind === "timer" ? `Your ${r.text} is done.` : `Reminder: ${r.text}.`); send({ type: "say", text: t, bell: true }); aloud(t); }
  }, 1000);
  ws.on("close", () => { clearInterval(tick); if (half) clearTimeout(half.timer); half = null; agent.halt(); utter++; if (live === ws) live = null; });
  state(); lists();
  if (greet) { greet = false; setTimeout(() => { if (ws.readyState !== 1 || awake) return; const t = greeting(); stay(); send({ type: "say", text: t }); aloud(t); }, 1500); }
});

/* When his window has been closed for a minute he stops too, so nothing is left running. */
let alone = Date.now();
if (!process.argv.includes("--no-window")) setInterval(() => { if (live) alone = Date.now(); else if (Date.now() - alone > 60000) { psStop(); process.exit(0); } }, 5000);

/* Started by the background app: when that ends, so does he. */
if (process.argv.includes("--with-parent")) { process.stdin.resume(); process.stdin.on("end", () => { psStop(); process.exit(0); }); }

function openWindow() {
  const pf = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA], want = settings().browser || "chrome";
  const list = [["brave", "BraveSoftware/Brave-Browser/Application/brave.exe"], ["chrome", "Google/Chrome/Application/chrome.exe"], ["edge", "Microsoft/Edge/Application/msedge.exe"]].sort((a, b) => (b[0] === want) - (a[0] === want));
  for (const [, p] of list) for (const r of pf) if (r && existsSync(join(r, p))) return spawn(join(r, p), [`--app=http://localhost:${PORT}/`, "--autoplay-policy=no-user-gesture-required"], { detached: true, stdio: "ignore" }).unref();
  spawn("explorer.exe", [`http://localhost:${PORT}/`], { detached: true, stdio: "ignore" }).unref();
}
server.on("error", (e) => { if (e.code === "EADDRINUSE") { console.log("Dhruv is already running. Opening his window."); if (!process.argv.includes("--no-window")) openWindow(); setTimeout(() => process.exit(0), 500); } else throw e; });
server.listen(PORT, "127.0.0.1", async () => {
  console.log(`Dhruv is awake at http://localhost:${PORT}`);
  writeFileSync(join(DATA, "running.txt"), String(process.pid));
  if (!process.argv.includes("--no-window")) openWindow();
  // The ones he needs first. The spare ears load when they are needed.
  await Promise.allSettled([earsReady() && warmEars(false), voiceReady() && warmVoice().then(async () => { for (const t of HELLO) await speak(t); for (const t of HELLO) await speak(inHindi(t).text); })]);
  console.log("Listening.");
  if (!earsOnline() && earsReady()) await warmEars();
  if (!onlineReady()) await Promise.resolve(warm()).catch((e) => console.error("laptop AI:", e.message));
  console.log("Ready.");
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { psStop(); process.exit(0); });
