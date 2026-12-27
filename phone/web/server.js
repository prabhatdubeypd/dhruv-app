/* The laptop has a small server between his brain and his face. On the phone both live in one page, so this joins them directly. */
import { call, now, sleep, bytes, locked } from "./native.js";
import { all, run, settings, setSetting, spent } from "../../server/store.js";
import { setSecret, secretList } from "./secrets.js";
import { makeAgent } from "../../server/agent.js";
import { wake, called, commands, isStop, isSleep, isYes, isNo, unfinished, joined, trimmed, phantom } from "../../server/intents.js";
import { langOf, inHindi, forHindiVoice } from "../../server/hindi.js";
import { due } from "../../server/skills/daily.js";
import { onlineReady, hearOnline, earsOnline } from "../../server/brain.js";
import { LOCKED_OK } from "./skills.js";

const HELLO = ["I'm here.", "Yes?", "Listening.", "Go ahead."], TABLE = { fact: "fact", talk: "talk", item: "item", person: "contact" };

export const earsLang = (l) => { if (l) localStorage.setItem("ears", l); return localStorage.getItem("ears") || "en-IN"; };
/** Short pieces are ready sooner, so he starts talking sooner. */
export const pieces = (t) => (t.match(/[^.!?।]+(?:[.!?।]+(?=\s|$)|[.!?।](?=\S))*[.!?।]*\s*/g) || [t]).reduce((l, x) => { if (l.length && (l.at(-1) + x).length < 60) l[l.length - 1] += x; else l.push(x); return l; }, []).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));

export function connect(send) {
  let awake = false, sleepAt = 0, saying = 0, thinking = false, half = null, owner = false, listening = false, queue = Promise.resolve();
  const stay = (ms = 14000) => { sleepAt = Date.now() + ms; if (!awake) { awake = true; now("awake", { on: true }); send({ type: "awake", on: true }); watch(); } };
  const rest = () => { if (awake) { awake = false; now("awake", { on: false }); send({ type: "awake", on: false }); } };
  async function watch() { while (awake) { await sleep(1000); if (Date.now() > sleepAt && !saying && !thinking && !listening && now("talking") !== true) rest(); } }
  function aloud(text) { for (const p of pieces(text)) { if (!saying++) send({ type: "speaking", on: true }); call("say", { text: /[\u0900-\u097f]/.test(p) ? forHindiVoice(p) : p }).catch(() => {}).finally(() => { if (!--saying) { send({ type: "speaking", on: false }); if (awake) stay(agent.waiting ? 60000 : 14000); ears(); } }); } }
  const agent = makeAgent((m) => {
    if (m.type === "changed") return state();
    if (m.type === "ask") call("touch", { on: !!m.ask }).catch(() => {});
    if (m.type === "state") thinking = m.state === "thinking";
    send(m);
    if (m.type === "say") { stay(m.asking ? 60000 : 14000); if (!m.spoken) aloud(m.text); }
    if (m.type === "part") aloud(m.text);
    if (m.type === "quiet") call("hush").catch(() => {});
  });
  const mine = (t) => (agent.lang === "hi" ? inHindi(t).text : t), tell = (t) => { stay(); send({ type: "say", text: t }); aloud(t); };
  const hello = (heard = "") => { if (/\p{L}/u.test(heard)) agent.lang = langOf(heard, agent.lang); tell(mine(HELLO[Math.floor(Math.random() * HELLO.length)])); };
  const handle = async (t) => { await agent.handle(t); alarm(); lists(); ears(); };
  const finish = async () => { const h = half; await sleep(4000); if (!h || half !== h) return; half = null; const t = trimmed(h.text); send({ type: "heard", text: t }); stay(); handle(t); };

  /** Words meant for him. */
  async function words(text) {
    if (isStop(text)) { half = null; agent.halt(); return stay(8000); }
    if ((text.match(/\p{L}/gu) || []).length < 3 && !agent.waiting) return;
    if (isSleep(text) && !agent.waiting) { agent.lang = langOf(text, agent.lang); tell(mine("Call me when you need me.")); return rest(); }
    if (agent.waiting && !isYes(text) && !isNo(text) && text.split(" ").length < 2) return;
    if (half) { text = joined(half.text, text); half = null; }
    if (unfinished(text) && !agent.waiting) { half = { text }; finish(); send({ type: "heard", text: `${text.replace(/[\s.]+$/, "")}…` }); return stay(); }
    send({ type: "heard", text }); stay();
    // On a locked phone, a voice he doesn't know gets only harmless things: no memory, no questions about the owner.
    if (locked() && !owner && !commands(text)?.every((c) => LOCKED_OK.has(c.tool))) return tell(mine("Unlock your phone first."));
    await handle(text);
  }
  /** Something the phone's own ears picked out: his name, or anything said while he is awake. */
  async function heard(m) {
    const was = awake; if (m.name || !was) owner = m.owner;
    if (!earsOnline()) { if (m.name && !was) hello(); return; } // Google's ears take over after his "Yes?".
    const b = bytes(m.pcm), f = Float32Array.from(new Int16Array(b.buffer), (x) => x / 32768), text = await hearOnline(f);
    if (text == null) { if (m.name && !was) hello(); return; }
    if (!text || /^[\s([♪*]/.test(text) || phantom(text)) return;
    const w = wake(text) || (m.name ? called(text) : null);
    if (!was && !w) return; // It only sounded like his name.
    if (w && !w.rest) return hello(text);
    await words(w ? w.rest : text);
  }
  /** Without the online ears, Google's speech typing listens, but only after he was called. */
  async function ears() {
    if (listening || !awake || saying || thinking || earsOnline() || now("mic") !== true) return; listening = true;
    try { const t = await call("listen", { lang: earsLang() }); listening = false; if (t == null) { send({ type: "error", text: "This phone has no speech typing. Add a Groq key in Settings, or type to me." }); return rest(); } if (!t) { if (agent.waiting && Date.now() < sleepAt) return ears(); return rest(); } const w = wake(t); if (w && !w.rest) return hello(t); await words(w ? w.rest : t); }
    finally { listening = false; } ears();
  }
  function alarm() { const n = all("SELECT MIN(due) AS at FROM item WHERE done=0 AND kind IN ('reminder','timer')")[0]; call("alarm", { at: n?.at || 0 }).catch(() => {}); }

  const state = () => send({ type: "hello", ears: true, voice: true, local: false, online: onlineReady(), settings: settings(), spent: spent(), secrets: secretList() });
  const lists = () => send({ type: "lists", spent: spent(), facts: all("SELECT id,text FROM fact ORDER BY id DESC LIMIT 200"), talk: all("SELECT id,at,who,text FROM talk ORDER BY id DESC LIMIT 120"), items: all("SELECT id,kind,text,due,repeat FROM item WHERE done=0 ORDER BY COALESCE(due,at)"), people: all("SELECT id,name,phone,email FROM contact ORDER BY name"), log: all("SELECT id,at,action,detail,result FROM log ORDER BY id DESC LIMIT 120") });
  window.__heard = (m) => { if (m.stop) { if (saying || thinking) { agent.halt(); stay(8000); } return; } queue = queue.then(() => heard(m)).catch((e) => console.error(`hearing: ${e.message}`)); };

  window.__due = () => { for (const r of due()) tell(mine(r.kind === "timer" ? `Your ${r.text} is done.` : `Reminder: ${r.text}.`)); alarm(); lists(); };
  state(); lists(); window.__due();

  return async (m) => {
    try {
      if (m.type === "text") { agent.lang = langOf(m.text, agent.lang); call("hush"); stay(); await handle(m.text); }
      else if (m.type === "answer") { call("hush"); await handle(m.yes ? "yes" : "no"); }
      else if (m.type === "stop") agent.halt();
      else if (m.type === "lists") lists();
      else if (m.type === "erase" && TABLE[m.what]) { run(`DELETE FROM ${TABLE[m.what]} WHERE id=?`, +m.id); alarm(); lists(); }
      else if (m.type === "edit" && m.what === "fact" && m.text?.trim()) { run("UPDATE fact SET text=? WHERE id=?", String(m.text).trim(), +m.id); lists(); }
      else if (m.type === "person") { run("INSERT INTO contact(name,phone,email) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET phone=excluded.phone,email=excluded.email", String(m.name).trim(), String(m.phone || "").replace(/\D/g, "").replace(/^(\d{10})$/, "91$1"), String(m.email || "").trim()); lists(); }
      else if (m.type === "eraseTalk") { run("DELETE FROM talk"); lists(); }
      else if (m.type === "setting") { setSetting(m.key, m.value); state(); }
      else if (m.type === "secret") { await setSecret(m.name, m.value); state(); }
    } catch (e) { send({ type: "error", text: e.message }); }
  };
}
