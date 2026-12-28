import { SKILLS } from "./skills/index.js";
import { commands, rule, isYes, isNo, isStop, picked } from "./intents.js";
import { addTalk as save, recentTalk, recall, log, settings, setSetting, all, run } from "./store.js";
import { live, modeText } from "./live.js";
import { norm } from "./match.js";
import { think, honest, translate } from "./brain.js";
import { runJob, LOOK } from "./jobs.js";
import { langOf, inHindi } from "./hindi.js";
import { addressed, another, hmm } from "./manner.js";
import { refused } from "./apps.js";
import { stepWords } from "./jobs.js";
import { last, routine as findRoutine } from "./skills/extra.js";

/* What a guest may use: nothing that shows messages, files, plans or memory. */
const GUEST = /^(?:small_talk|OPEN|open_site|web_search|play|play_result|search_here|media|set_volume|get_volume|mute|set_brightness|time|world_clock|weather|news|sum|convert|chance|timer|stopwatch|cricket|word_of_day|relax|game|practice|look_up|look_change|dance|place|talk_style|subtitles|say_again|video|show_desktop|battery|lock_laptop|guest_mode|internet_check|hands|health)$/;
const ALWAYS = /^(?:game|practice|set_volume|mute|talk_style|subtitles|say_again|guest_mode|dance)$/, ANSWERS = /^(?:small_talk|sum|time|cricket|relax|look_change|shopping|correct|birthday_add|dates|date_add|idea|draft|video|habit|class_add|spend|spending|source|OPEN|web_search|remember|personality)$/;
const ABOUT = /\b(?:this|these|that|those|it|its|which|answer|one|here|ye|yeh|is|isme|iska|isko|inme)\b|ये|यह|इस|इन|कौन/i;
const SOURCE = { ask_screen: "the window you had open", circle: "the part of the screen you marked", look_up: "the web, just now", weather: "Open-Meteo, a weather service", news: "Google News", cricket: "Cricinfo", read_file: "your own file", read_page: "that web page", email_read: "your email", email_check: "your email", convert: "today's exchange rates", site_check: "the website itself", past_talk: "our old talks", what_you_know: "what you told me" };
/** One Dhruv. `send` tells the screen what is happening. */
export function makeAgent(send) {
  /** Hands over each sentence as soon as the laptop AI finishes it, so he starts talking early. */
  let mem = []; const addTalk = (who, text) => { save(who, text); mem = [...mem, { who, text }].slice(-12); };
  const aloud = (mine) => { let buf = "", any = false; return { onText: (t) => { if (mine !== turn) return; buf += t; let m; while ((m = buf.match(/^([\s\S]{12,}?[.!?।])\s+/))) { buf = buf.slice(m[0].length); const t = honest(m[1]); if (t) { any = true; send({ type: "part", text: t }); } } }, end: () => { const t = honest(buf); if (any && t) send({ type: "part", text: t }); return any; } }; };
  let lang = "en", pending = null, choice = null, stop = new AbortController(), turn = 0, thinking = 0;
  const say = (text, more = {}) => { addTalk("dhruv", text); last.text = text; send({ type: "say", text, ...more }); return text; };
  /** One of his own lines, said in the language he was spoken to. Private words are never sent out for translation. */
  async function tell(text, more = {}, priv = false) {
    const other = priv || more.failed ? null : another(text, lang); if (other) return say(addressed(other), more);
    if (lang === "hi") { const h = inHindi(text); text = h.whole || priv ? h.text : (await translate(text, stop.signal)) || h.text; }
    return say(priv || more.failed || !/[.।]$/.test(text) ? text : addressed(text, 0.25), more);
  }
  const drop = (v = false) => { const p = pending; pending = null; p?.done?.(v); send({ type: "ask", ask: null }); };

  async function act({ tool, args }, { byAI = false, tainted = false } = {}) {
    const s = SKILLS.get(tool);
    if (!s) return { say: "I can't do that yet." };
    if (tool === "do_job") { if (job) return { say: "I'm still busy with the last job. Say stop to end it." }; setTimeout(() => startJob(String(args.goal || "")), 0); return s.run(); }
    let a = Object.fromEntries(Object.entries(args || {}).filter(([k]) => k in s.params).map(([k, v]) => [k, typeof v === "boolean" ? v : String(v ?? "").slice(0, 4000)]));
    const missing = Object.keys(s.params).find((k) => k === "name" && !a[k] && !/empty/.test(s.params[k]));
    if (missing) return { say: "Which one?" };
    if (settings().guest && !GUEST.test(tool)) return { say: "Guest mode is on, so I keep that private.", hi: "गेस्ट मोड चालू है, इसलिए ये नहीं बता सकता।" };
    const off = refused(tool); if (off) return { say: `You switched off ${off.name} for me. You can switch it on in the dashboard.`, hi: `आपने मेरे लिए ${off.name} बंद किया है। डैशबोर्ड से चालू कर सकते हैं।` };
    const which = (e) => { if (e.many) choice = { tool, args: a, names: e.many, until: Date.now() + 60000 }; throw e; };
    if (s.prepare) a = await s.prepare(a).catch(which);
    // Risky things wait for a yes. So does anything an AI asks for after reading outside text.
    if (s.ask || (byAI && tainted)) return { ask: s.confirm ? s.confirm(a) : `${s.desc}: ${Object.values(a).join(", ")}?`, skill: s, args: a };
    return perform(s, a).catch(which);
  }
  async function perform(s, a) {
    if (s.light) send({ type: "light", what: s.light, on: true });
    const shown = Object.entries(a).filter(([, v]) => typeof v !== "object").map(([, v]) => v).join(", ");
    const back = await snapshot(s, a);
    try { const r = await s.run(a); back?.(r); live.source = SOURCE[s.name] || live.source; if (s.name === "OPEN") seeOpen(a.name); if (r.changed) send({ type: "changed" }); log(s.name, shown, r.say || "done"); return r; }
    catch (e) { log(s.name, shown, `failed: ${e.message}`); throw e; }
    finally { if (s.light) send({ type: "light", what: s.light, on: false }); }
  }
  let job = null;
  /** Runs in the background, so he can still be talked to meanwhile. */
  async function startJob(goal) {
    const me = new AbortController(), l = lang; job = me; send({ type: "job", on: true });
    const ask = async (q) => { while (pending && !me.signal.aborted) await new Promise((r) => setTimeout(r, 400)); if (me.signal.aborted) return false; return new Promise((done) => { const t = setTimeout(() => { if (pending?.done === end) drop(); }, 180000), end = (v) => { clearTimeout(t); done(v); }; lang = l; pending = { skill: { name: "job" }, args: {}, until: Date.now() + 180000, rest: [], done: end }; const x = l === "hi" ? inHindi(q).text : q; send({ type: "ask", ask: x }); say(x, { asking: true }); }); };
    /* A real question in the middle of a job. Whatever the user says next is the answer. */
    const question = async (q) => { while (pending && !me.signal.aborted) await new Promise((r) => setTimeout(r, 400)); if (me.signal.aborted) return ""; return new Promise((done) => { const t = setTimeout(() => { if (pending?.done === end) drop(""); }, 300000), end = (v) => { clearTimeout(t); done(typeof v === "string" ? v : ""); }; lang = l; pending = { skill: { name: "job" }, args: {}, until: Date.now() + 300000, rest: [], done: end, open: true }; say(q, { asking: true, bell: true }); }); };
    const list = [], onStep = (c, how) => { const text = stepWords(c); if (how === "now" || how === "ask") { if (list.at(-1)?.text === text) list.at(-1).how = how; else list.push({ text, how }); } else if (list.length) list.at(-1).how = how; send({ type: "card", card: { kind: "job", title: goal.slice(0, 120), items: list.slice(-9) } }); };
    try { const t = await runJob({ goal, lang: l, signal: me.signal, act, perform, ask, question, onStep }); if (t && !me.signal.aborted) say(t, { bell: true }); }
    catch (e) { if (!me.signal.aborted) { log("job", goal, `failed: ${e.message}`); await tell(`I couldn't finish that. ${e.message}.`, { failed: true }, true); } }
    finally { if (job === me) job = null; send({ type: "job", on: false }); }
  }
  /** Remembers how things were, so the last action can be taken back. */
  async function snapshot(s, a) {
    if (/^(?:undo|guest_mode|later|dictate)$/.test(s.name)) return null;
    if (/^set_(?:volume|brightness)$/.test(s.name)) { const v = s.name === "set_volume" ? parseInt((await SKILLS.get("get_volume").run({}).catch(() => ({}))).say?.match(/\d+/)?.[0], 10) : NaN; if (Number.isFinite(v)) return () => { live.did = { at: Date.now(), say: "the volume is as it was", back: () => s.run({ level: String(v) }) }; }; return null; }
    if (s.name === "close_app") return (r) => { if (r.ok !== false) live.did = { at: Date.now(), say: `${a.name} is open again`, back: () => SKILLS.get("OPEN").run({ name: a.name }) }; };
    const top = (t) => all(`SELECT MAX(id) AS m FROM ${t}`)[0].m || 0, was = { item: top("item"), thing: top("thing"), fact: top("fact") }, set = settings();
    return () => {
      const added = Object.entries(was).filter(([t, m]) => top(t) > m), now = settings(), moved = Object.keys(now).filter((k) => k !== "guest" && JSON.stringify(now[k]) !== JSON.stringify(set[k])); if (!added.length && !moved.length) return;
      live.did = { at: Date.now(), say: "I took back the last thing", back: async () => { for (const [t, m] of added) run(`DELETE FROM ${t} WHERE id>?`, m); for (const k of moved) setSetting(k, set[k]); } };
    };
  }
  /** A quiet look, a little later, at whether the app really came up. */
  function seeOpen(name) { if (process.env.DHRUV_QUIET || !live.look) return; live.look(name); }
  async function hold(r, rest = []) {
    pending = { skill: r.skill, args: r.args, until: Date.now() + 60000, rest };
    const h = lang === "hi" ? inHindi(r.ask) : null, ask = !h ? r.ask : h.whole || !/^(?:later|when_do|skill_make|close_all|new_project|build_project|tidy)$/.test(r.skill.name) ? h.text : (await translate(r.ask, stop.signal)) || h.text;
    send({ type: "ask", ask });
    say(ask, { asking: true });
  }
  async function steps(list, text, o = {}) {
    const said = [], hindi = []; let priv = false, again = null;
    for (let i = 0; i < list.length; i++) {
      const r = await act(list[i], o);
      if (r.ask) { if (said.length) await tell(said.join(" "), {}, priv); return hold(r, list.slice(i + 1)); }
      if (r.private) priv = true; if (r.tape) taping = true; if (r.again) { again = r.again; if (r.quietly) continue; } if (r.hi && r.say) hindi.push(r.hi);
      if (r.think) { said.push(await explain(text, r)); o = { ...o, tainted: true }; } else if (r.say) said.push(r.say);
    }
    const own = lang === "hi" && hindi.length === said.length && hindi.length ? hindi.join(" ") : "";
    if (said.length || !again) { if (own) say(priv ? own : addressed(own, 0.25)); else await tell(said.join(" ") || "Done.", {}, priv); }
    return again ? api.handle(again, true) : undefined;
  }
  async function explain(text, r) {
    const out = await think({ text: `${text}\nUse the data to answer in two or three short sentences.`, memory: { facts: [], old: [] }, recent: [], lang, data: r.data, private: r.private, signal: stop.signal });
    return out.say || "I couldn't make sense of it.";
  }

  let taping = false;
  const api = {
    get lang() { return lang; }, set lang(x) { lang = x; },
    get waiting() { return !!pending && pending.until > Date.now(); },
    get busy() { return !!job; },
    /** Only thinking so far. Nothing has been done yet, so it can still be dropped when more words arrive. */
    get thinking() { return thinking > 0 && thinking === turn; },
    forget() { stop.abort(); stop = new AbortController(); turn++; thinking = 0; },
    halt() { live.mode = null; if (live.dancing) { live.dancing = false; live.page({ type: "dance", on: false }); } job?.abort(); job = null; stop.abort(); stop = new AbortController(); turn++; drop(); send({ type: "quiet" }); },
    /** Something the user planned earlier. It was agreed then, so it isn't asked again. */
    async auto(text, agreed = false) {
      const list = commands(text) || findRoutine(text)?.[1].map(rule).filter(Boolean); if (!list) { if (agreed && !job && !settings().guest) startJob(text); return null; }
      const out = []; for (const c of list) { const s = SKILLS.get(c.tool); if (!s || refused(c.tool) || (s.ask && !agreed)) continue; if (settings().guest && !GUEST.test(c.tool)) continue; const a = Object.fromEntries(Object.entries(c.args || {}).filter(([k]) => k in s.params)), r = await perform(s, s.prepare ? await s.prepare(a) : a); out.push(lang === "hi" && r.hi ? r.hi : r.say); } return out.filter(Boolean).join(" ");
    },
    forgetTalk() { mem = []; },
    async handle(raw, hidden = false) {
      const text = String(raw).trim().slice(0, 2000), mine = ++turn;
      if (!text) return;
      try {
        if (!hidden) live.seen = Date.now(); if (pending && pending.until < Date.now()) drop();
        if (pending) {
          const p = pending;
          if (p.open) { if (!isStop(text)) { addTalk("you", text); pending = null; send({ type: "ask", ask: null }); return p.done(text); } return api.halt(); }
          if (p.done) { if (isYes(text)) { drop(true); return say(lang === "hi" ? "ठीक है।" : "Okay."); } drop(false); if (isNo(text)) return tell("Okay, I won't."); }
          else if (isYes(text)) { drop(); send({ type: "state", state: "thinking" }); const r = await perform(p.skill, p.args), out = () => (lang === "hi" && r.hi ? say(r.hi) : tell(r.say || "Done.", {}, r.private)); if (p.rest.length) { if (r.say) await out(); return await steps(p.rest, text); } return out(); }
          else drop();
          if (!p.done && isNo(text)) { log(p.skill.name, "", "you said no"); return tell("Okay, I won't."); }
        }
        lang = langOf(text, lang);
        const c = choice; choice = null; const who = c && c.until > Date.now() && !isNo(text) ? picked(text, c.names) : null;
        if (who) { addTalk("you", text); send({ type: "state", state: "thinking" }); return await steps([{ tool: c.tool, args: { ...c.args, to: who } }], text); }
        const guest = settings().guest, recent = settings().saveTalk && !guest ? recentTalk(8) : mem.slice(-8), memory = guest ? { facts: [], old: [] } : recall(text), playing = modeText();
        if (!hidden) addTalk("you", text);
        send({ type: "state", state: "thinking" });
        const routine = findRoutine(text);
        let cmd = hidden && playing ? null : routine ? routine[1].map(rule).filter(Boolean) : commands(text);
        if (cmd && playing && !routine && cmd.some((c) => (/telling a story/.test(playing) ? !ALWAYS.test(c.tool) : ANSWERS.test(c.tool)))) cmd = null; // In a game, "the moon" or "yes" is an answer.
        if (cmd?.[0].tool !== "correct") live.heard = text;
        if (cmd) return await steps(cmd, text);
        const own = !guest && !playing && Object.entries(settings().mySkills).find(([k]) => norm(k) === norm(text)); if (own) { if (job) return tell("I'm still busy with the last job. Say stop to end it."); startJob(own[1]); return tell("Working on it. I'll tell you when it's ready."); }
        // A question right after circling something is about that.
        if (live.piece && Date.now() - live.piece.at < 12e4 && !guest && !playing && ABOUT.test(text)) { live.again = true; try { return await steps([{ tool: "ask_screen", args: { question: text } }], text); } finally { live.again = false; } }
        const voice = aloud(mine);
        thinking = mine; const slow = setTimeout(() => { if (mine === turn) send({ type: "hmm", text: hmm(lang) }); }, 1500), r = await think({ text, lang, memory, recent, signal: stop.signal, allowTools: !playing && !guest, onText: voice.onText }).finally(() => { clearTimeout(slow); if (thinking === mine) thinking = 0; });
        if (mine !== turn) return;
        // "Find the weather and tell Rahul": looking it up is only the first half, so it becomes a job.
        if (r.calls?.length && r.calls.every((c) => LOOK.has(c.tool)) && text.split(/\s+/).length > 6 && /\b(?:and|then|aur|phir)\b|और|फिर/i.test(text)) r.calls = [{ tool: "do_job", args: { goal: text } }];
        if (r.calls?.length) return await steps(r.calls, text, { byAI: true });
        live.source = r.via === "online" ? "the smart brain, from what it already knows" : "the small brain on this laptop, so check anything important";
        return say(r.say || "I'm not sure.", { via: r.via, spoken: voice.end() });
      } catch (e) {
        if (mine !== turn) return;
        return tell(`${String(e.message || "Something went wrong").replace(/\.$/, "")}.`, { failed: true }, true);
      } finally { if (mine === turn) send({ type: "state", state: "idle" }); }
    },
  };
  return api;
}
