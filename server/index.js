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
import { learn, nameLike, plainCommand } from "./intents.js";
import { makeListener } from "./listen.js";
import { SKILLS } from "./skills/index.js";
import { rename } from "./name.js";
import { langOf, inHindi } from "./hindi.js";
import { due, greeting, callsYou } from "./skills/daily.js";
import { hear, hearHindi, hearQuick, named, speak, pieces, makeCutter, earsReady, voiceReady, warmEars, warmVoice } from "./speech.js";
import { localReady, onlineReady, warm, hearOnline, earsOnline, earsTired } from "./brain.js";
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
  let utter = 0, voice = Promise.resolve();
  const aloud = (text) => { const n = utter; voice = voice.then(async () => {
    if (!voiceReady()) return;
    for (let i = 0; L.holding && n === utter && i < 200; i++) await new Promise((r) => setTimeout(r, 60)); // You are still talking, so he waits.
    if (n !== utter) return; L.saying = text;
    for (const p of pieces(text)) { if (n !== utter) return; const a = await speak(p); if (n !== utter || ws.readyState !== 1) return; const h = Buffer.alloc(4); h.writeUInt32LE(a.rate); const pcm = Int16Array.from(a.samples, (x) => Math.max(-1, Math.min(1, x)) * 32767); ws.send(Buffer.concat([h, Buffer.from(pcm.buffer)])); }
    send({ type: "said" });
  }).catch((e) => console.error("voice:", e.message)); };
  const agent = makeAgent((m) => { if (m.type === "changed") return state(); send(m); if (m.type === "say") { L.stay(m.asking ? 60000 : 14000); if (!m.spoken) aloud(m.text); } if (m.type === "part") aloud(m.text); if (m.type === "quiet") utter++; });
  const hushVoice = () => { utter++; send({ type: "quiet" }); };
  const mine = (t) => (agent.lang === "hi" ? inHindi(t).text : t);
  const line = (t, more) => { t = mine(t); send({ type: "say", text: t, ...more }); aloud(t); };
  const hello = (heard = "") => { if (/[\p{L}]/u.test(heard)) agent.lang = langOf(heard, agent.lang); L.stay(); line(HELLO[Math.floor(Math.random() * HELLO.length)], { small: true }); };

  let teaching = 0;
  /** The user says his name a few times, and he keeps how it sounds to him. Only the spelling is kept, never the sound. */
  async function lesson(samples) {
    const n = nameLike((await hear(samples)).text); if (!n) return send({ type: "teach", left: teaching, note: "I didn't catch that. Say only my name." });
    setSetting("nameHeard", [...new Set([...settings().nameHeard, n])].slice(-24)); learn(settings().nameHeard); teaching--; send({ type: "teach", left: teaching }); if (!teaching) { state(); hello(); }
  }
  const callMe = async (name) => { const r = await SKILLS.get("my_name").run({ name }); state(); lists(); return r.say; };
  const L = makeListener({ send, agent, makeCutter: earsReady() ? makeCutter : null, hear, hearHindi, hearQuick, plain: plainCommand, named, hearOnline: async (s) => { if (!earsOnline()) return null; const r = await hearOnline(s), t = earsTired(); if (t) { send({ type: "error", text: t }); } return r; }, aloud: (t) => line(t), hushVoice, greet: hello, bye: () => line("Call me when you need me."), lesson, onName: async (n) => line(await callMe(n)), clapOn: () => settings().clap, whistleOn: () => settings().whistle });
  L.teaching = () => teaching > 0;
  const state = () => send({ type: "hello", ears: L.ready, you: callsYou(), voice: voiceReady(), local: localReady(), online: onlineReady(), settings: settings(), spent: spent(), secrets: secretList() });
  const lists = () => send({ type: "lists", spent: spent(), facts: all("SELECT id,text FROM fact ORDER BY id DESC LIMIT 200"), talk: all("SELECT id,at,who,text FROM talk ORDER BY id DESC LIMIT 120"), items: all("SELECT id,kind,text,due,repeat FROM item WHERE done=0 ORDER BY COALESCE(due,at)"), people: all("SELECT id,name,phone,email FROM contact ORDER BY name"), log: all("SELECT id,at,action,detail,result FROM log ORDER BY id DESC LIMIT 120") });
  const TABLE = { fact: "fact", talk: "talk", item: "item", person: "contact" };

  ws.on("message", async (d, binary) => {
    try {
      if (binary) {
        const b = Buffer.from(d); L.push(Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length >> 1), (x) => x / 32768));
        return;
      }
      const m = JSON.parse(d.toString());
      if (m.type === "text") { L.drop(); hushVoice(); L.stay(); await agent.handle(m.text); lists(); }
      else if (m.type === "answer") { hushVoice(); await agent.handle(m.yes ? "yes" : "no"); lists(); }
      else if (m.type === "stop") { L.hush(); }
      else if (m.type === "speaking") { L.speaking = !!m.on; }
      else if (m.type === "teach") { teaching = m.on ? 5 : 0; send({ type: "teach", left: teaching }); }
      else if (m.type === "forgetName") { setSetting("nameHeard", []); learn([]); state(); }
      else if (m.type === "wake") hello();
      else if (m.type === "mic" && !m.on) L.reset();
      else if (m.type === "callMe" && String(m.name || "").trim()) { const t = await callMe(String(m.name).trim().slice(0, 40)); if (m.say) line(t); }
      else if (m.type === "rename") { const n = rename(String(m.name || "")); state(); line(`Done. From now on, call me ${n}.`); }
      else if (m.type === "askName") { L.askName(); line("What should I call you?"); }
      else if (m.type === "lists") lists();
      else if (m.type === "erase" && TABLE[m.what]) { run(`DELETE FROM ${TABLE[m.what]} WHERE id=?`, +m.id); lists(); }
      else if (m.type === "edit" && m.what === "fact" && m.text?.trim()) { run("UPDATE fact SET text=? WHERE id=?", String(m.text).trim(), +m.id); lists(); }
      else if (m.type === "person") { run("INSERT INTO contact(name,phone,email) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET phone=excluded.phone,email=excluded.email", String(m.name).trim(), String(m.phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1"), String(m.email || "").trim()); lists(); }
      else if (m.type === "eraseTalk") { run("DELETE FROM talk"); lists(); }
      else if (m.type === "setting" && m.key !== "botName") { setSetting(m.key, m.value); state(); }
      else if (m.type === "secret") { await setSecret(m.name, m.value); state(); }
    } catch (e) { send({ type: "error", text: e.message }); }
  });
  const tick = setInterval(() => {
    L.tick();
    for (const r of due()) { const t = mine(r.kind === "timer" ? `Your ${r.text} is done.` : `Reminder: ${r.text}.`); send({ type: "say", text: t, bell: true }); aloud(t); }
  }, 1000);
  ws.on("close", () => { clearInterval(tick); L.drop(); agent.halt(); utter++; if (live === ws) live = null; });
  state(); lists();
  if (greet) { greet = false; setTimeout(() => { if (ws.readyState !== 1 || L.awake) return; const t = greeting(); L.stay(); send({ type: "say", text: t }); aloud(t); }, 1500); }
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
