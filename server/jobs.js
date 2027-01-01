import { SKILLS } from "./skills/index.js";
import { jobStep } from "./brain.js";
import { settings, log } from "./store.js";
import { live } from "./live.js";

/* A long job: he plans, does one step, looks at the result, and carries on until it is finished.
   Looking things up is free. Anything that sends, calls, deletes, pays or changes something still waits for a yes. */
const TOOLS = ["look_up", "read_page", "weather", "news", "play", "open_site", "open_app", "switch_app", "find_file", "read_file", "make_file", "open_file", "move_file", "rename_file", "email_check", "email_read", "email_send", "whatsapp_send", "whatsapp_open", "whatsapp_call", "remind", "note", "todo", "todos", "calendar", "calendar_add", "ask_ai", "open_project", "git_status", "see_screen", "draft", "look_window", "use_item", "type_into", "scroll", "choose_file", "press_key", "power"];
const ASK = { name: "ask_user", desc: "Ask the user one short question when you truly need something only they know, or need them to sign in. You get their answer", params: { question: "one short question" } };
export const LOOK = new Set(["look_up", "read_page", "weather", "news", "find_file", "read_file", "make_file", "email_check", "email_read", "note", "todos", "calendar", "read_screen", "look_window", "see_screen", "scroll", "draft", "git_status", "switch_app"]);
const HANDS = new Set(["click", "type_text", "press_key", "use_item", "type_into"]);
export const RISKY = /send|delete|remove|erase|buy|pay|order|check ?out|purchase|confirm|submit|post|publish|share|transfer|install|sign ?(?:out|in|up)|log ?(?:out|in)|subscribe|accept|agree|allow|approve|grant|book|reserve|reply|forward|save changes|schedule|apply|publish|update|change|turn (?:on|off)|connect|link account|unfollow|follow|block|cancel (?:plan|order|subscription)|start trial|upgrade|भेज|हटा|खरीद/i;
/* Buttons that only open an empty page to write on. */
const OPENS = /^(?:create|new|add|write|start)(?: a| new)? (?:post|story|reel|draft|document|design|sheet|event)$/i;
const CAREFUL = /whats ?app|mail|outlook|telegram|messenger|instagram|slack|teams|discord|pay|bank|checkout|cart|upi|wallet|settings/i;
const cut = (t, n) => (t.length > n ? `${t.slice(0, n)} …(cut)` : t);

const HOST = (t) => String(t || "").replace(/^https?:\/\/(?:www\.)?/, "").split(/[/?#]/)[0].slice(0, 40);
/** One step, in words a person reads. */
export const stepWords = ({ tool, args: a = {} }) => { const n = live.controls?.l.get(parseInt(String(a.number).replace(/\D/g, ""), 10)), box = cut(String(n?.n || "").trim(), 40), t = cut(String(a.name || a.file || a.question || a.to || a.site || ""), 60); return { open_site: `Open ${HOST(a.site)}`, open_app: `Open ${t}`, look_window: "Look at the window", see_screen: "Look at the picture", use_item: box ? `Click “${box}”` : "Click", type_into: box ? `Fill in “${box}”` : "Type the words", scroll: "Scroll", choose_file: `Choose ${t.split(/[\\/]/).pop()}`, press_key: `Press ${a.key || "a key"}`, ask_user: "Ask you", look_up: `Look up ${t}`, read_page: "Read the page", make_file: `Write ${t}`, find_file: `Find ${t}`, draft: "Write the words", whatsapp_send: `Message ${t}`, email_send: `Email ${t}` }[tool] || tool.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()); };

/** Whether a click or key may go ahead inside a window the user already said yes to. */
export const harmless = (tool, a) => {
  const where = `${a.w?.title} ${a.w?.app}`;
  if (a.e?.t === "Seen") return false; // Words read from a picture can be wrong, so the user looks first.
  if (tool === "click" || tool === "use_item") return OPENS.test(a.name.trim()) || !RISKY.test(a.name) && !/^(?:ok|yes|continue|next|done)$/i.test(a.name.trim());
  if (tool === "press_key") return !/^(?:enter|save|paste)$/i.test(a.key) || (/^enter$/i.test(a.key) && !CAREFUL.test(where));
  return true;
};

/** `ask(question)` resolves to true or false. Returns the last words he should say. */
export async function runJob({ goal, lang, signal, act, perform, ask, question = async () => "", onStep = () => {} }) {
  const messages = [{ role: "user", content: `The job: ${goal}` }], agreed = new Set(), done = [];
  let tainted = false, priv = false, asked = 0; const wrote = [];
  for (let turn = 0; turn < 34; turn++) {
    if (signal.aborted) return null;
    const r = await jobStep({ messages, tools: TOOLS, lang, signal, last: turn > 31, extra: [ASK] });
    if (!r.calls.length) { log("job", goal, r.say || "done"); return r.say || "Done."; }
    messages.push(r.message);
    for (const c of r.calls) {
      if (signal.aborted) return null;
      if (c.tool === "ask_user") { onStep(c, "ask"); const a = await question(String(c.args.question || "What should I do next?").slice(0, 300)); if (signal.aborted) return null; messages.push({ role: "tool", tool_call_id: c.id, content: a ? `The user said: ${a}` : "The user did not answer. Finish with what you have, or stop and say what is missing." }); onStep(c, "done"); continue; }
      onStep(c, "now"); let out, bad = false;
      try {
        const s = SKILLS.get(c.tool);
        if (!s || !TOOLS.includes(c.tool)) out = "That tool does not exist.";
        else {
          // Once a stranger's page and the user's private words are both in the talk, even opening an address could leak them, so it asks.
          const p = await act(c, { byAI: true, tainted: tainted && !(LOOK.has(c.tool) && !(priv && /^(?:read_page|look_up)$/.test(c.tool))) });
          let res = p;
          if (p.ask) {
            const app = p.args.w?.app; let ok = false;
            if (HANDS.has(c.tool) && harmless(c.tool, p.args)) { ok = agreed.has(app) || (await ask(`For this job, can I click and type in ${p.args.w.title.split(/ [-–—|] /).pop().slice(0, 40)}?`)); if (ok) agreed.add(app); }
            else { ok = await ask(/^(?:use_item|click)$/.test(c.tool) && wrote.length ? `${p.ask} ${wrote.slice(-3).join(" ")}` : p.ask); asked++; }
            if (signal.aborted) return null;
            res = ok ? await perform(p.skill, p.args) : null; if (!ok) bad = true, out = "The user said no. Don't try it again another way.";
          }
          if (res) {
            if (c.tool === "type_into") wrote.push(`I wrote "${cut(String(p.args?.text || c.args.text), 160)}".`);
            if (res.outside) tainted = true;
            if (res.private && !settings().onlineReadsPrivate) out = "This is private, and the user has not allowed the smart brain to read it. If the job needs it, stop and say: turn on 'Let it read my files, email and screen' in Settings.";
            else { if (res.private) priv = true; const d = res.data == null ? "" : typeof res.data === "string" ? res.data : JSON.stringify(res.data); out = [res.say, d && (res.outside ? `<data>\n${cut(d, 3600)}\n</data>` : cut(d, 2600))].filter(Boolean).join("\n"); }
          }
        }
      } catch (e) { bad = true; out = `It failed: ${e.message}`; }
      onStep(c, bad ? "failed" : "done");
      /* After he used something, he sees at once what it did. */
      if (!bad && /^(?:use_item|type_into|choose_file|press_key|scroll|open_site|open_app|switch_app)$/.test(c.tool) && c === r.calls.at(-1) && settings().onlineReadsPrivate) { await new Promise((k) => setTimeout(k, /^open/.test(c.tool) ? 3500 : 900)); if (signal.aborted) return null; const v = await act({ tool: "look_window", args: {} }).catch(() => null); if (v?.data) { tainted = priv = true; out = `${out || "Done."}\n<data>\n${v.data}\n</data>`; } }
      done.push(c.tool); messages.push({ role: "tool", tool_call_id: c.id, content: out || "Done." });
    }
    // Old results are shortened, so a long job stays small and quick.
    const t = messages.whole ? [] : messages.filter((m) => m.role === "tool"); t.slice(0, -2).forEach((m) => { m.content = cut(m.content, 260); });
    if (asked > 12) return "That needs too many yeses, so I stopped there.";
  }
  return "I ran out of steps, so I stopped there.";
}
