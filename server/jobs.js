import { SKILLS } from "./skills/index.js";
import { jobStep } from "./brain.js";
import { settings, log } from "./store.js";

/* A long job: he plans, does one step, looks at the result, and carries on until it is finished.
   Looking things up is free. Anything that sends, calls, deletes, pays or changes something still waits for a yes. */
const TOOLS = ["look_up", "read_page", "weather", "news", "play", "open_site", "open_app", "switch_app", "find_file", "read_file", "make_file", "open_file", "move_file", "rename_file", "email_check", "email_read", "email_send", "whatsapp_send", "whatsapp_open", "whatsapp_call", "remind", "note", "todo", "todos", "calendar", "calendar_add", "ask_ai", "open_project", "git_status", "read_screen", "click", "type_text", "press_key"];
export const LOOK = new Set(["look_up", "read_page", "weather", "news", "find_file", "read_file", "make_file", "email_check", "email_read", "note", "todos", "calendar", "read_screen", "git_status", "switch_app"]);
const HANDS = new Set(["click", "type_text", "press_key"]);
const RISKY = /send|delete|remove|erase|buy|pay|order|check ?out|purchase|confirm|submit|post|publish|share|transfer|install|sign ?(?:out|in|up)|log ?(?:out|in)|subscribe|accept|agree|allow|approve|grant|book|reserve|reply|forward|save changes|भेज|हटा|खरीद/i;
const CAREFUL = /whats ?app|mail|outlook|telegram|messenger|instagram|slack|teams|discord|pay|bank|checkout|cart|upi|wallet|settings/i;
const cut = (t, n) => (t.length > n ? `${t.slice(0, n)} …(cut)` : t);

/** Whether a click or key may go ahead inside a window the user already said yes to. */
export const harmless = (tool, a) => {
  const where = `${a.w?.title} ${a.w?.app}`;
  if (tool === "click") return !RISKY.test(a.name) && !/^(?:ok|yes|continue|next|done)$/i.test(a.name.trim());
  if (tool === "press_key") return !/^(?:enter|save|paste)$/i.test(a.key) || (/^enter$/i.test(a.key) && !CAREFUL.test(where));
  return true;
};

/** `ask(question)` resolves to true or false. Returns the last words he should say. */
export async function runJob({ goal, lang, signal, act, perform, ask, onStep = () => {} }) {
  const messages = [{ role: "user", content: `The job: ${goal}` }], agreed = new Set(), done = [];
  let tainted = false, priv = false, asked = 0;
  for (let turn = 0; turn < 16; turn++) {
    if (signal.aborted) return null;
    const r = await jobStep({ messages, tools: TOOLS, lang, signal, last: turn > 13 });
    if (!r.calls.length) { log("job", goal, r.say || "done"); return r.say || "Done."; }
    messages.push(r.message);
    for (const c of r.calls) {
      if (signal.aborted) return null;
      onStep(c); let out;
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
            else { ok = await ask(p.ask); asked++; }
            if (signal.aborted) return null;
            res = ok ? await perform(p.skill, p.args) : null; if (!ok) out = "The user said no. Don't try it again another way.";
          }
          if (res) {
            if (res.outside) tainted = true;
            if (res.private && !settings().onlineReadsPrivate) out = "This is private, and the user has not allowed the smart brain to read it. If the job needs it, stop and say: turn on 'Let it read my files, email and screen' in Settings.";
            else { if (res.private) priv = true; const d = res.data == null ? "" : typeof res.data === "string" ? res.data : JSON.stringify(res.data); out = [res.say, d && (res.outside ? `<data>\n${cut(d, 2600)}\n</data>` : cut(d, 2600))].filter(Boolean).join("\n"); }
          }
        }
      } catch (e) { out = `It failed: ${e.message}`; }
      done.push(c.tool); messages.push({ role: "tool", tool_call_id: c.id, content: out || "Done." });
    }
    // Old results are shortened, so a long job stays small and quick.
    const t = messages.filter((m) => m.role === "tool"); t.slice(0, -3).forEach((m) => { m.content = cut(m.content, 700); });
    if (asked > 8) return "That needs too many yeses, so I stopped there.";
  }
  return "I ran out of steps, so I stopped there.";
}
