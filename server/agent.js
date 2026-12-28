import { SKILLS } from "./skills/index.js";
import { commands, rule, isYes, isNo, picked } from "./intents.js";
import { addTalk, recentTalk, recall, log, settings } from "./store.js";
import { think, honest, translate } from "./brain.js";
import { runJob, LOOK } from "./jobs.js";
import { langOf, inHindi } from "./hindi.js";

/** One Dhruv. `send` tells the screen what is happening. */
export function makeAgent(send) {
  /** Hands over each sentence as soon as the laptop AI finishes it, so he starts talking early. */
  const aloud = (mine) => { let buf = "", any = false; return { onText: (t) => { if (mine !== turn) return; buf += t; let m; while ((m = buf.match(/^([\s\S]{12,}?[.!?।])\s+/))) { buf = buf.slice(m[0].length); const t = honest(m[1]); if (t) { any = true; send({ type: "part", text: t }); } } }, end: () => { const t = honest(buf); if (any && t) send({ type: "part", text: t }); return any; } }; };
  let lang = "en", pending = null, choice = null, stop = new AbortController(), turn = 0, thinking = 0;
  const say = (text, more = {}) => { addTalk("dhruv", text); send({ type: "say", text, ...more }); return text; };
  /** One of his own lines, said in the language he was spoken to. Private words are never sent out for translation. */
  async function tell(text, more = {}, priv = false) {
    if (lang === "hi") { const h = inHindi(text); text = h.whole || priv ? h.text : (await translate(text, stop.signal)) || h.text; }
    return say(text, more);
  }
  const drop = (v = false) => { const p = pending; pending = null; p?.done?.(v); send({ type: "ask", ask: null }); };

  async function act({ tool, args }, { byAI = false, tainted = false } = {}) {
    const s = SKILLS.get(tool);
    if (!s) return { say: "I can't do that yet." };
    if (tool === "do_job") { if (job) return { say: "I'm still busy with the last job. Say stop to end it." }; setTimeout(() => startJob(String(args.goal || "")), 0); return s.run(); }
    let a = Object.fromEntries(Object.entries(args || {}).filter(([k]) => k in s.params).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v ?? "").slice(0, 4000)]));
    const missing = Object.keys(s.params).find((k) => k === "name" && !a[k]);
    if (missing) return { say: "Which one?" };
    const which = (e) => { if (e.many) choice = { tool, args: a, names: e.many, until: Date.now() + 60000 }; throw e; };
    if (s.prepare) a = await s.prepare(a).catch(which);
    // Risky things wait for a yes. So does anything an AI asks for after reading outside text.
    if (s.ask || (byAI && tainted)) return { ask: s.confirm ? s.confirm(a) : `${s.desc}: ${Object.values(a).join(", ")}?`, skill: s, args: a };
    return perform(s, a).catch(which);
  }
  async function perform(s, a) {
    if (s.light) send({ type: "light", what: s.light, on: true });
    const shown = Object.entries(a).filter(([, v]) => typeof v !== "object").map(([, v]) => v).join(", ");
    try { const r = await s.run(a); if (r.changed) send({ type: "changed" }); log(s.name, shown, r.say || "done"); return r; }
    catch (e) { log(s.name, shown, `failed: ${e.message}`); throw e; }
    finally { if (s.light) send({ type: "light", what: s.light, on: false }); }
  }
  let job = null;
  /** Runs in the background, so he can still be talked to meanwhile. */
  async function startJob(goal) {
    const me = new AbortController(), l = lang; job = me; send({ type: "job", on: true });
    const ask = async (q) => { while (pending && !me.signal.aborted) await new Promise((r) => setTimeout(r, 400)); if (me.signal.aborted) return false; return new Promise((done) => { const t = setTimeout(() => { if (pending?.done === end) drop(); }, 180000), end = (v) => { clearTimeout(t); done(v); }; lang = l; pending = { skill: { name: "job" }, args: {}, until: Date.now() + 180000, rest: [], done: end }; const x = l === "hi" ? inHindi(q).text : q; send({ type: "ask", ask: x }); say(x, { asking: true }); }); };
    try { const t = await runJob({ goal, lang: l, signal: me.signal, act, perform, ask }); if (t && !me.signal.aborted) say(t, { bell: true }); }
    catch (e) { if (!me.signal.aborted) { log("job", goal, `failed: ${e.message}`); await tell(`I couldn't finish that. ${e.message}.`, { failed: true }, true); } }
    finally { if (job === me) job = null; send({ type: "job", on: false }); }
  }
  async function hold(r, rest = []) {
    pending = { skill: r.skill, args: r.args, until: Date.now() + 60000, rest };
    const ask = lang === "hi" ? inHindi(r.ask).text : r.ask;
    send({ type: "ask", ask });
    say(ask, { asking: true });
  }
  async function steps(list, text, o = {}) {
    const said = []; let priv = false;
    for (let i = 0; i < list.length; i++) {
      const r = await act(list[i], o);
      if (r.ask) { if (said.length) await tell(said.join(" "), {}, priv); return hold(r, list.slice(i + 1)); }
      if (r.private) priv = true;
      if (r.think) { said.push(await explain(text, r)); o = { ...o, tainted: true }; } else if (r.say) said.push(r.say);
    }
    return tell(said.join(" ") || "Done.", {}, priv);
  }
  async function explain(text, r) {
    const out = await think({ text: `${text}\nUse the data to answer in two or three short sentences.`, memory: { facts: [], old: [] }, recent: [], lang, data: r.data, private: r.private, signal: stop.signal });
    return out.say || "I couldn't make sense of it.";
  }

  return {
    get lang() { return lang; }, set lang(x) { lang = x; },
    get waiting() { return !!pending && pending.until > Date.now(); },
    get busy() { return !!job; },
    /** Only thinking so far. Nothing has been done yet, so it can still be dropped when more words arrive. */
    get thinking() { return thinking > 0 && thinking === turn; },
    forget() { stop.abort(); stop = new AbortController(); turn++; thinking = 0; },
    halt() { job?.abort(); job = null; stop.abort(); stop = new AbortController(); turn++; drop(); send({ type: "quiet" }); },
    async handle(raw) {
      const text = String(raw).trim().slice(0, 2000), mine = ++turn;
      if (!text) return;
      try {
        if (pending && pending.until < Date.now()) drop();
        if (pending) {
          const p = pending;
          if (p.done) { if (isYes(text)) { drop(true); return say(lang === "hi" ? "ठीक है।" : "Okay."); } drop(false); if (isNo(text)) return tell("Okay, I won't."); }
          else if (isYes(text)) { drop(); send({ type: "state", state: "thinking" }); const r = await perform(p.skill, p.args); if (p.rest.length) { if (r.say) await tell(r.say, {}, r.private); return await steps(p.rest, text); } return tell(r.say || "Done.", {}, r.private); }
          else drop();
          if (!p.done && isNo(text)) { log(p.skill.name, "", "you said no"); return tell("Okay, I won't."); }
        }
        lang = langOf(text, lang);
        const c = choice; choice = null; const who = c && c.until > Date.now() && !isNo(text) ? picked(text, c.names) : null;
        if (who) { addTalk("you", text); send({ type: "state", state: "thinking" }); return await steps([{ tool: c.tool, args: { ...c.args, to: who } }], text); }
        const recent = recentTalk(8), memory = recall(text);
        addTalk("you", text);
        send({ type: "state", state: "thinking" });
        const routine = Object.entries(settings().routines).find(([k]) => k.toLowerCase() === text.toLowerCase().replace(/[.!]$/, "").replace(/^(start|begin) /, ""));
        const cmd = routine ? routine[1].map(rule).filter(Boolean) : commands(text);
        if (cmd) return await steps(cmd, text);
        const live = aloud(mine);
        thinking = mine; const r = await think({ text, lang, memory, recent, signal: stop.signal, allowTools: true, onText: live.onText }).finally(() => { if (thinking === mine) thinking = 0; });
        if (mine !== turn) return;
        // "Find the weather and tell Rahul": looking it up is only the first half, so it becomes a job.
        if (r.calls?.length && r.calls.every((c) => LOOK.has(c.tool)) && text.split(/\s+/).length > 6 && /\b(?:and|then|aur|phir)\b|और|फिर/i.test(text)) r.calls = [{ tool: "do_job", args: { goal: text } }];
        if (r.calls?.length) return await steps(r.calls, text, { byAI: true });
        return say(r.say || "I'm not sure.", { via: r.via, spoken: live.end() });
      } catch (e) {
        if (mine !== turn) return;
        return tell(`${String(e.message || "Something went wrong").replace(/\.$/, "")}.`, { failed: true }, true);
      } finally { if (mine === turn) send({ type: "state", state: "idle" }); }
    },
  };
}
