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
import { addressed, another, titles } from "./manner.js";
import { last } from "./skills/extra.js";
import { makeListener } from "./listen.js";
import { SKILLS } from "./skills/index.js";
import { refused } from "./apps.js";
import { rename } from "./name.js";
import { langOf, inHindi } from "./hindi.js";
import { due, greeting, callsYou } from "./skills/daily.js";
import { soundIs, hear, hearHindi, hearQuick, named, speak, pieces, makeCutter, earsReady, voiceReady, warmEars, warmVoice, enough } from "./speech.js";
import { localReady, onlineReady, warm, hearOnline, earsOnline, earsTired } from "./brain.js";
import { psStop } from "./ps.js";
import { live as now, modeText } from "./live.js";
import { tick as watch, clipTick, happened } from "./always.js";
import { status, health } from "./health.js";
import { hasPart, getPart } from "./parts.js";
import { isMe, known, learnVoice, forgetVoice, print } from "./voiceprint.js";
import { fixed, sensible, learnFix, difference } from "./skills/mind.js";
import { quietNow, typeOut } from "./skills/desk.js";
import { windows, appList } from "./skills/laptop.js";
import { myFolder } from "./skills/life.js";
import { phantom } from "./intents.js";
import { score } from "./match.js";
import { compose } from "./brain.js";
import { MODELS } from "./paths.js";
import { ps } from "./ps.js";
import { version, check } from "./update.js";
import { board, unsaved, openPoint } from "./board.js";
import { forgetCalendar } from "./agenda.js";
import { brainName, ollamaModels } from "./brain.js";
import { keepKey, moveOld } from "./thinkers.js";
import { takePiece } from "./skills/reach.js";
import * as backup from "./backup.js";

const PORT = +(process.env.DHRUV_PORT || 4777), DIST = fileURLToPath(new URL("../dist", import.meta.url));
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]), ORIGINS = new Set([...HOSTS].map((h) => `http://${h}`));
const KEY = randomBytes(24).toString("hex");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
const CSP = `default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws://localhost:${PORT} ws://127.0.0.1:${PORT}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`;

/* Only this laptop can reach him, and only his own page can talk to him: other websites don't know the key and fail the address check. */
const server = createServer(async (req, res) => {
  if (!HOSTS.has(req.headers.host) || req.method !== "GET") { res.writeHead(403); return res.end(); }
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^[\\/]+/, "") || "index.html";
  if (path === "line") { res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" }); return res.end(String(wss.clients.size)); } // How many pages are connected. His app asks, to notice a window that did not wake up.
  const part = /^hands[\\/]([\w.]+)$/.exec(path)?.[1], f = part ? join(MODELS, "hands", part) : join(DIST, path); // Hand control is a part that is only here once it was turned on.
  if (!(part || f.startsWith(DIST)) || !existsSync(f)) { res.writeHead(404); return res.end("Not found"); }
  let body = await fs.readFile(f);
  const head = { "content-type": TYPES[extname(f)] || "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "cross-origin-resource-policy": "same-origin" };
  if (path === "index.html") body = body.toString().replace("__KEY__", KEY);
  res.writeHead(200, head); res.end(body);
});
const good = (k) => { const a = Buffer.from(String(k || "")), b = Buffer.from(KEY); return a.length === b.length && timingSafeEqual(a, b); };
const wss = new WebSocketServer({ noServer: true, maxPayload: 24 << 20 });
server.on("upgrade", (req, sock, head) => {
  const u = new URL(req.url, "http://x");
  if (!HOSTS.has(req.headers.host) || !ORIGINS.has(req.headers.origin) || !good(u.searchParams.get("key"))) return sock.destroy();
  wss.handleUpgrade(req, sock, head, (ws) => wss.emit("connection", ws, req));
});

/** Hand signs that do something on the laptop. */
const SIGNS = { up: ["set_volume", { level: "+6" }, "Louder"], down: ["set_volume", { level: "-6" }, "Quieter"], next: ["media", { action: "next" }, "Next"], previous: ["media", { action: "previous" }, "Previous"], photo: ["screenshot", {}, ""], dance: ["dance"], pause: ["media", { action: "pause" }, "Play or pause"], screens: ["my_screens", {}, ""] };
/* Getting ready for later steps aside while he has something to say, or his first words would come late. */
let talking = 0, talked = 0; const calm = async () => { while (talking || Date.now() - talked < 1200) await new Promise((r) => setTimeout(r, 150)); };
const HELLO = ["I'm here.", "Yes?", "Listening.", "Go ahead."];
learn(settings().nameHeard);
let live = null, greet = !!process.env.DHRUV_GREET, greetReady = Promise.resolve();
wss.on("connection", (ws, req) => {
  const from = /Electron/.test(req?.headers["user-agent"] || "") ? "his app" : "a browser page", stamp = () => new Date().toLocaleString("en-IN"); if (live) console.log(`${stamp()} ${from} took over the window's line`);
  ws.on("error", (e) => console.error("line:", e.message)); ws.on("close", (code) => console.log(`${stamp()} the line to ${from} closed (${code})`));
  if (live) { live.send(JSON.stringify({ type: "moved" })); live.close(); }
  live = ws;
  const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  let utter = 0, voice = Promise.resolve();
  /* Every sentence he is saying, with when it will have been heard, so "go on" can pick up where he was cut off. */
  let plays = [], heardBy = 0;
  const cut = () => { const t = plays.filter((x) => x.end > Date.now()).map((x) => x.p).join(" "); plays = []; heardBy = 0; if (t.length > 25) last.unsaid = t; utter++; };
  const aloud = (text, whole = false) => { const n = utter, mine = pieces(text, whole).map((p) => ({ p, end: Infinity })); plays = [...plays.filter((x) => x.end > Date.now()), ...mine]; if (text.length > 30) last.unsaid = ""; talking++; voice = voice.then(async () => {
    if (!voiceReady()) return;
    for (let i = 0; L.holding && n === utter && i < 200; i++) await new Promise((r) => setTimeout(r, 60)); // You are still talking, so he waits.
    if (n !== utter) return; L.saying = text;
    /* Only in his first minute, while the laptop is still starting: a voice can take longer to make than to hear. Then he waits a little before he starts, instead of stopping between the words. */
    const go = (a, x, soft) => { const h = Buffer.alloc(4); h.writeUInt32LE(a.rate); send({ type: "piece", text: x.p }); const pcm = Int16Array.from(a.samples, (v) => Math.max(-1, Math.min(1, v * soft)) * 32767); ws.send(Buffer.concat([h, Buffer.from(pcm.buffer)])); x.end = heardBy = Math.max(heardBy, Date.now()) + (a.samples.length / a.rate) * 1000; };
    let held = [], work = 0, sound = 0;
    for (const [i, x] of mine.entries()) { if (n !== utter) return; const q = quietly(); if (q === "silent") { send({ type: "quietly" }); break; } const t = Date.now(), a = await speak(x.p, i === 0 || held.length > 0); if (n !== utter || ws.readyState !== 1) return; work += Date.now() - t; const long = a.samples.length / a.rate; sound += long; held.push([a, x, q === "soft" ? 0.4 : 1]);
      const ready = Math.max(0, heardBy - Date.now()) / 1000 + held.reduce((s, [b]) => s + b.samples.length / b.rate, 0); if (process.uptime() < 90 && held.length < 3 && !enough(ready, work / 1000 / Math.max(0.2, sound), mine[i + 1]?.p)) continue; for (const h of held) go(...h); held = []; }
    send({ type: "said" });
  }).catch((e) => console.error("voice:", e.message)).finally(() => { talking--; talked = Date.now(); }); };
  const quietly = () => (quietNow() ? settings().quietHow : "");
  const agent = makeAgent((m) => { if (m.type === "hmm") return aloud(m.text); if (m.type === "changed") return state(); if (m.type === "say" && now.tape && !m.bell) send({ type: "tape", on: now.tape.kind }); send(m); if (m.type === "say") { L.stay(m.asking ? 60000 : 14000); if (!m.spoken) aloud(m.text); } if (m.type === "part") aloud(m.text); if (m.type === "quiet") cut(); });
  const hushVoice = () => { cut(); send({ type: "quiet" }); };
  const mine = (t) => (agent.lang === "hi" ? inHindi(t).text : t);
  const line = (t, { often = 0, ...more } = {}) => { t = another(t, agent.lang) || mine(t); if (often) t = addressed(t, often); send({ type: "say", text: t, ...more }); aloud(t); };
  const hello = (heard = "") => { if (/[\p{L}]/u.test(heard)) agent.lang = langOf(heard, agent.lang); L.stay(); line(HELLO[Math.floor(Math.random() * HELLO.length)], { small: true, often: 0.6 }); };

  let teaching = 0;
  /** The user says his name a few times, and he keeps how it sounds to him. Only the spelling is kept, never the sound. */
  async function lesson(samples) {
    if (now.enrol) { // Learning whose voice it is.
      if (samples.length < 16000 * 1.2) return send({ type: "teach", left: 4 - now.enrol.length, voice: true, note: "A little longer, please. A whole sentence." });
      const p = print(samples); if (p) now.enrol.push(p); send({ type: "teach", left: 4 - now.enrol.length, voice: true });
      if (now.enrol.length >= 4) { learnVoice(now.enrol); now.enrol = null; setSetting("onlyMe", true); state(); line("I know your voice now. I'll only answer you. You can turn that off in Settings."); } return;
    }
    const n = nameLike((await hear(samples)).text); if (!n || !likeName(n)) return send({ type: "teach", left: teaching, note: n ? `That sounded like “${n}”. Say only my name, clearly.` : "I didn't catch that. Say only my name." });
    setSetting("nameHeard", [...new Set([...settings().nameHeard, n])].slice(-24)); learn(settings().nameHeard); teaching--; send({ type: "teach", left: teaching }); if (!teaching) { state(); hello(); }
  }
  /** Typing for the user, or writing down a meeting. Every word goes there until they say stop. */
  const END = /^\W*(?:(?:ok(?:ay)?|dhruv|please)[, ]+)*(?:stop|end|finish|close|band karo)\W+(?:the |my )?(?:dictation|typing|writing|notes|meeting(?: notes)?|listening)\W*$|^\W*(?:dictation|notes|meeting notes|typing)\W+(?:stop|over|end|band(?: karo)?)\W*$|(?:स्टॉप|बंद).*(?:डिक्टेशन|नोट्स)|(?:डिक्टेशन|नोट्स|लिखना).*(?:बंद|स्टॉप|ख़त्म|खत्म)/i;
  async function endTape() {
    const t = now.tape; now.tape = null; send({ type: "tape", on: "" }); L.stay(); if (!t) return;
    if (t.kind === "type") return line("Okay, I've stopped typing.");
    if (!t.lines.length) return line("I heard nothing to write down.");
    line("Done. I'm putting the notes in order."); const said = t.lines.map((x) => `${new Date(x.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}  ${x.text}`).join("\r\n");
    const sum = await compose(`These are the words of a meeting or class, written down by a machine, so some are wrong. Give: a two sentence summary, the main points, and who has to do what, only if it was said.\n${said.slice(0, 14000)}`, { priv: true }).catch(() => ""), name = `${(t.title || "Notes").replace(/[<>:"/\\|?*]/g, "").slice(0, 40)} ${new Date(t.at).toISOString().slice(0, 10)} ${Date.now() % 1000}.txt`, f = join(await myFolder("Meeting notes"), name);
    await fs.writeFile(f, `\ufeff${[t.title || "Notes", "", ...(sum ? ["SUMMARY", sum.replace(/\r?\n/g, "\r\n"), ""] : []), "EVERYTHING SAID", said].join("\r\n")}`); if (!process.env.DHRUV_QUIET) await ps("Invoke-Item -LiteralPath $a.f", { f }); line(sum ? "Your notes are open, with a summary at the top." : "Your notes are open. A summary needs the smart brain, with your yes to read private things in Settings.");
  }
  const onTape = async (samples) => {
    const t = now.tape, x = t.kind === "type" && earsOnline() ? await hearOnline(samples) : null, text = String(x?.text || (await hear(samples, true)).text || "").trim(); if (!text || phantom(text)) return;
    if (END.test(text)) return endTape(); send({ type: "heard", text });
    if (t.kind === "notes") { t.lines.push({ at: Date.now(), text }); return; }
    const r = await typeOut(`${fixed(text)} `); if (r === "me") send({ type: "error", text: "Click where you want the words, then speak." }); if (r === "secret") { now.tape = null; send({ type: "tape", on: "" }); line("That's a password box, so I stopped typing."); }
  };
  const callMe = async (name) => { const r = await SKILLS.get("call_me").run({ names: name }); state(); lists(); return r.say; };
  const L = makeListener({ send, agent, makeCutter: earsReady() ? makeCutter : null, hear, hearHindi, hearQuick, plain: plainCommand, named, hearOnline: async (s) => { if (!earsOnline()) return null; const r = await hearOnline(s), t = earsTired(); if (t) { send({ type: "error", text: t }); } return r; }, aloud: (t) => line(t), hushVoice, greet: hello, bye: () => line("Call me when you need me.", { often: 0.4 }), lesson, onName: async (n) => line(await callMe(n)), clapOn: () => settings().clap, whistleOn: () => settings().whistle, soundIs, why: (w) => console.log(`${new Date().toLocaleString("en-IN")} opened by ${w}`), tape: () => now.tape, onTape, isMe, moving: () => now.dancing, fix: (t) => sensible(fixed(t)) });
  L.teaching = () => teaching > 0 || !!now.enrol;
  const state = () => send({ type: "hello", ears: L.ready, you: settings().callMe || callsYou(), voice: voiceReady(), local: localReady(), online: onlineReady(), brain: brainName(), ollama, settings: settings(), spent: spent(), secrets: secretList(), handsReady: hasPart("hands"), knowsVoice: !!known(), version, update: now.update });
  setTimeout(() => board().catch(() => {}), 15000); // Looks through the folders early, so the dashboard opens at once.
  let ollama = []; ollamaModels().then((l) => { if (l.length) { ollama = l; state(); } });
  const guest = () => settings().guest;
  const lists = () => (guest() ? send({ type: "lists", spent: spent(), facts: [], talk: [], items: [], people: [], things: [], log: [], guest: true }) : send({ type: "lists", spent: spent(), facts: all("SELECT id,text FROM fact ORDER BY id DESC LIMIT 200"), talk: all("SELECT id,at,who,text FROM talk ORDER BY id DESC LIMIT 120"), items: all("SELECT id,kind,text,due,repeat FROM item WHERE done=0 ORDER BY COALESCE(due,at)"), people: all("SELECT id,name,phone,email FROM contact ORDER BY name"), things: all("SELECT id,at,kind,name,data FROM thing WHERE kind<>'stamp' ORDER BY id DESC LIMIT 600"), log: all("SELECT id,at,action,detail,result FROM log ORDER BY id DESC LIMIT 120") }));
  const TABLE = { thing: "thing", fact: "fact", talk: "talk", item: "item", person: "contact" };

  ws.on("message", async (d, binary) => {
    try {
      if (binary) {
        const b = Buffer.from(d), f = Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length >> 1), (x) => x / 32768); let top = 0; for (const x of f) top = Math.max(top, Math.abs(x)); status.mic = true; status.micAt = Date.now(); status.loud = Math.max(top, status.loud * 0.99); L.push(f);
        return;
      }
      const m = JSON.parse(d.toString());
      if (guest() && (/^(?:erase|edit|person|eraseTalk|secret|callMe|rename|teach|backup|restore|fix)$/.test(m.type) || (m.type === "setting" && m.key !== "guest"))) return send({ type: "error", text: "Guest mode is on. Turn it off first." });
      if (m.type === "stay") L.stay();
      else if (m.type === "camera") { const why = String(m.why || "").slice(0, 200); if (why !== now.camera) { now.camera = why; console.log(`${new Date().toLocaleString("en-IN")} ${why ? `the camera did not open. ${why}` : "the camera is open for hand signs"}`); } }
      else if (m.type === "board") { const show = (b) => send({ type: "board", ...b }); show(await board(() => board().then(show, () => {}))); unsaved().then((l) => send({ type: "unsaved", list: l }), () => {}); }
      else if (m.type === "openPoint") send({ type: "error", text: await openPoint(String(m.id)) });
      else if (m.type === "circled") {
        L.stay(60000); send({ type: "light", what: "screen", on: true }); const p = await takePiece(m.area).finally(() => { send({ type: "light", what: "screen", on: false }); send({ type: "captured" }); }); if (!p) { line("That part was too small. Draw a bigger circle."); }
        else if (m.question) await agent.handle(String(m.question)); else { L.stay(30000); line("Got it. What do you want to know?"); } }
      else if (m.type === "plugged") await happened("earphones", jobs.doText);
      else if (m.type === "health") send({ type: "health", list: await health() });
      else if (m.type === "danceOff") { if (now.dancing) { now.dancing = false; send({ type: "dance", on: false }); } } // The music ended.
      else if (m.type === "tapeOff") { await Promise.race([L.idle(), new Promise((r) => setTimeout(r, 20000))]); await endTape(); } // What was just said is written down first.
      else if (m.type === "forgetVoice") { forgetVoice(); setSetting("onlyMe", false); state(); }
      else if (m.type === "learnVoice") { if (!hasPart("me")) { send({ type: "error", text: "Getting the part that knows voices. 28 MB, once." }); await getPart("me"); } now.enrol = []; send({ type: "teach", left: 4, voice: true }); }
      else if (m.type === "backup") { const f = await backup.save(m.password); send({ type: "error", text: "Saved in Documents, Dhruv, Backups. Keep the password safe: nobody can open it without that." }); await ps("Start-Process explorer.exe ('/select,\"' + $a.f + '\"')", { f }); }
      else if (m.type === "restore") { backup.restore(String(m.file || ""), m.password); learn(settings().nameHeard); state(); lists(); send({ type: "error", text: "Your memory is back." }); }
      else if (m.type === "update") { await check(true); state(); }
      else if (m.type === "fix") { const d = difference(String(m.was), String(m.now)); if (d) learnFix(...d); L.drop(); hushVoice(); L.stay(); state(); await agent.handle(String(m.now)); lists(); }
      else if (m.type === "setting" && m.key === "guest" && m.value === false) { line((await SKILLS.get("guest_mode").run({ on: "false" })).say); agent.forgetTalk(); state(); lists(); }
      else if (m.type === "text") { L.drop(); hushVoice(); L.stay(); await agent.handle(m.text); lists(); }
      else if (m.type === "answer") { hushVoice(); await agent.handle(m.yes ? "yes" : "no"); lists(); }
      else if (m.type === "stop") { L.hush(); }
      else if (m.type === "speaking") { L.speaking = !!m.on; }
      else if (m.type === "teach") { teaching = m.on ? 5 : 0; send({ type: "teach", left: teaching }); }
      else if (m.type === "forgetName") { setSetting("nameHeard", []); learn([]); state(); }
      else if (m.type === "wake") { if (m.by === "hand") { if (L.awake) return; console.log(`${new Date().toLocaleString("en-IN")} opened by a hand sign`); } hello(); }
      else if (m.type === "rest") { if (now.dancing) await SKILLS.get("dance").run({ on: "false" }); L.away(); }
      else if (m.type === "mySign") { const s = settings().mySigns.find((x) => x.name === m.name && !x.as); if (!s || guest()) return; L.stay(); await agent.handle(s.name); lists(); } // As if the user had said it, so what asks for a yes still asks.
      else if (m.type === "sign") { const s = SIGNS[m.what]; if (!s || refused(s[0]) || (guest() && s[0] === "screenshot")) return; L.stay(); const r = await SKILLS.get(s[0]).run(s[0] === "dance" ? { on: String(!now.dancing) } : s[1]); send({ type: "error", text: s[2] || r.say || "" }); }
      else if (m.type === "mic" && !m.on) L.reset();
      else if (m.type === "callMe" && !String(m.name || "").trim()) { setSetting("callMe", ""); state(); }
      else if (m.type === "callMe") { const t = await callMe(String(m.name).trim().slice(0, 80)); if (m.say) line(t); }
      else if (m.type === "rename") { const n = rename(String(m.name || "")); state(); line(`Done. From now on, call me ${n}.`); }
      else if (m.type === "askName") { L.askName(); line("What should I call you?"); }
      else if (m.type === "lists") lists();
      else if (m.type === "erase" && TABLE[m.what]) { run(`DELETE FROM ${TABLE[m.what]} WHERE id=?`, +m.id); lists(); }
      else if (m.type === "edit" && m.what === "fact" && m.text?.trim()) { run("UPDATE fact SET text=? WHERE id=?", String(m.text).trim(), +m.id); lists(); }
      else if (m.type === "person") { run("INSERT INTO contact(name,phone,email) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET phone=excluded.phone,email=excluded.email", String(m.name).trim(), String(m.phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1"), String(m.email || "").trim()); lists(); }
      else if (m.type === "eraseTalk") { run("DELETE FROM talk"); lists(); }
      else if (m.type === "setting" && m.key !== "botName") { setSetting(m.key, m.value); state(); if (m.key === "guest") { agent.forgetTalk(); lists(); } if (m.key === "speaker" || m.key === "pace") { hushVoice(); line("This is how I sound now."); } if (/^hand(?:Signs|Wake)$/.test(m.key) && m.value && !hasPart("hands")) { send({ type: "error", text: "Getting the part that sees hands. 20 MB, once." }); await getPart("hands"); state(); send({ type: "error", text: "" }); } }
      else if (m.type === "secret") { const k = await keepKey(m.name, String(m.value || "")); if (k) k.ok ? line(k.text) : send({ type: "error", text: k.text }); if (m.name === "calendarUrl") forgetCalendar(); state(); }
    } catch (e) { send({ type: "error", text: e.message }); }
  });
  /* Things he says without being asked. When nobody has talked to him for a while, he also keeps them for "what did I miss". */
  now.page = send; now.notify = (en, hi) => { const t = agent.lang === "hi" && hi ? hi : mine(en); if (Date.now() - now.seen > 6 * 6e4) now.missed = [...now.missed, t].slice(-20); send({ type: "say", text: t, bell: true }); aloud(t); };
  now.look = async (name) => { const was = await windows().catch(() => null); if (!was) return; setTimeout(async () => { const l = await windows().catch(() => null); if (!l || l.length !== was.length || l[0]?.id !== was[0]?.id || l.some((w) => score(name, w.title) > 0.6 || score(name, w.app) > 0.6 || w.title.toLowerCase().includes(name.toLowerCase()))) return; now.notify(`I don't see ${name} yet. It may still be starting, or say open ${name} once more.`); }, 9000); };
  let watching = false; const jobs = { notify: (...a) => now.notify(...a), doText: (t) => agent.auto(t).then((r) => r && r !== "Done." && now.notify(r)), doLater: async (t) => { try { const r = await agent.auto(t, true); now.notify(r ? `As planned: ${r}` : `Starting what you planned: ${t}.`); } catch (e) { now.notify(`I couldn't do what you planned, ${t}. ${e.message}.`); } } };
  const back = setInterval(async () => { if (watching) return; watching = true; try { await clipTick(); await watch(jobs); } catch (e) { console.error("watching:", e.message); } finally { watching = false; } }, 15000);
  let silent = 0, warned = false; const ear = setInterval(() => { const on = Date.now() - status.micAt < 4000; if (!on) { status.mic = status.mic === null ? null : false; silent = 0; return; } silent = status.loud < 0.0001 ? silent + 5 : 0; if (!silent) warned = false; if (silent === 60) send({ type: "nextMic" }); if (silent >= 180 && !warned) { // Even a quiet room makes a little sound. None at all means a dead microphone.
    warned = true; send({ type: "error", text: "Your microphone is on, but only silence comes in. Try earphones, or choose another one in Windows sound settings." }); } }, 5000);
  const tick = setInterval(() => {
    L.tick();
    for (const r of due()) { const t = mine(r.kind === "timer" ? `Your ${r.text} is done.` : `Reminder: ${r.text}.`); send({ type: "say", text: t, bell: true }); aloud(t); }
  }, 1000);
  ws.on("close", () => { clearInterval(tick); clearInterval(back); clearInterval(ear); now.enrol = null; now.dancing = false; if (now.tape) endTape().catch(() => {}); L.drop(); agent.halt(); utter++; if (live === ws) live = null; });
  state(); lists();
  if (greet) { greet = false; setTimeout(() => happened("morning", jobs.doText).catch(() => {}), 12000); setTimeout(async () => { await greetReady; if (ws.readyState !== 1 || L.awake) return; const t = greeting(); L.stay(); send({ type: "say", text: t }); aloud(t, true); }, 1500); }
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
moveOld();
server.listen(PORT, "127.0.0.1", async () => {
  console.log(`Dhruv is awake at http://localhost:${PORT}`);
  writeFileSync(join(DATA, "running.txt"), String(process.pid));
  if (!process.argv.includes("--no-window")) openWindow();
  // The ones he needs first. The spare ears load when they are needed.
  /* The greeting is made first and whole, before the other things that keep a starting laptop busy. */
  if (greet && voiceReady()) { greetReady = (async () => { for (const p of pieces(greeting(), true)) await speak(p); })().catch(() => {}); await greetReady; }
  await Promise.allSettled([earsReady() && warmEars(false), voiceReady() && warmVoice().then(async () => { for (const t of HELLO) { await calm(); await speak(t, false); } for (const t of HELLO) { await calm(); await speak(inHindi(t).text, false); } })]);
  console.log("Listening.");
  if (voiceReady()) for (const n of titles().slice(0, 2)) for (const t of HELLO) { await calm(); await speak(`${t.slice(0, -1)}, ${/^(?:sir|madam|boss)$/i.test(n) ? n.toLowerCase() : n}${t.at(-1)}`, false).catch(() => {}); }
  if (!earsOnline() && earsReady()) { await calm(); await warmEars(); }
  if (!onlineReady()) await Promise.resolve(warm()).catch((e) => console.error("laptop AI:", e.message));
  appList().catch(() => {}); console.log("Ready.");
});
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { psStop(); process.exit(0); });
