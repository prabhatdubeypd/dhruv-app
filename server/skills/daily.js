import { titles } from "../manner.js";
import { all, run, get, addFact, forget, settings, setSetting, recall, log } from "../store.js";
import { weather, news } from "./web.js";
import { best } from "../match.js";
import { live, L } from "../live.js";
import { agenda } from "../agenda.js";

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, half: 0.5, a: 1, an: 1, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, panch: 5, pach: 5, das: 10, pandrah: 15, bees: 20, tees: 30 };
const n = (x) => (x == null ? NaN : NUM[x.toLowerCase()] ?? parseFloat(x));
/** Turns "in 5 minutes", "at 6:30 pm" or "tomorrow at 9" into a time. */
export function when(t, now = new Date()) {
  const s = ` ${t.toLowerCase().replace(/([ap])\.\s?m\.?/g, "$1m")} `;
  let m = s.match(/(\d+(?:\.\d+)?|half|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|ek|do|teen|char|pa+nch|das|pandrah|bees|tees)\s*(?:an\s+)?(second|sec|minute|minut|minat|min|hour|ghante|ghanta|day|din)s?\b/);
  if (m && /\b(in|after|for|baad|bad|timer|mein|men|me)\b/.test(s)) return new Date(+now + n(m[1]) * { s: 1e3, m: 6e4, h: 36e5, g: 36e5, d: 864e5 }[m[2][0]]);
  m = s.match(/(?:\bat|\bby|@|\bfor|baje|\bkal|\btomorrow|\btoday)?\s(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|baje|o'?clock)?\b/);
  if (!m || (!m[3] && !m[2] && !/\b(at|by|for|kal|tomorrow)\s+\d/.test(s))) return null;
  let h = +m[1]; const min = +(m[2] || 0);
  if (h > 23 || min > 59) return null;
  const night = /\b(evening|night|afternoon|shaam|sham|raat|rat|dopahar)\b/.test(s), morning = /\b(morning|subah)\b/.test(s);
  if ((m[3] === "pm" || night) && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  const d = new Date(now); d.setHours(h, min, 0, 0);
  if (/\b(tomorrow|kal)\b/.test(s)) d.setDate(d.getDate() + 1);
  else if (d <= now) { if (m[3] !== "am" && m[3] !== "pm" && !night && !morning && h < 12 && +d + 432e5 > +now) d.setTime(+d + 432e5); else d.setDate(d.getDate() + 1); }
  return d;
}
export const clock = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
export const sayWhen = (d) => { const x = new Date(d), t = new Date(), k = (y) => y.toDateString(); const m = new Date(t); m.setDate(m.getDate() + 1); return `${k(x) === k(t) ? "today" : k(x) === k(m) ? "tomorrow" : x.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} at ${clock(x)}`; };
const list = (kind) => all("SELECT * FROM item WHERE kind=? AND done=0 ORDER BY COALESCE(due,at)", kind);
const JOKES = ["I told my laptop I needed a break. It said it would go to sleep.", "Why was the computer cold? It left its Windows open.", "I would tell you a joke about Wi-Fi, but you might not get it.", "My favourite exercise is jumping to conclusions. It needs no internet."];
let joke = Math.floor(Math.random() * JOKES.length);
export const callsYou = () => all("SELECT text FROM fact WHERE text LIKE 'My name is %' ORDER BY id DESC LIMIT 1")[0]?.text.slice(11) || "";
const TALKS = {
  me: () => (callsYou() ? `You are ${callsYou()}.` : "You haven't told me your name yet. Say my name is, and then your name."),
  you: () => `I'm ${settings().botName}, your assistant on this laptop.`, maker: () => "Prabhat Creatives made me.",
  can: () => "I can open apps, message and call on WhatsApp, play music, set reminders, find files and look after this laptop. Just ask.",
  hello: () => "Hello. What can I do for you?", how: () => "All good here. What can I do for you?", thanks: () => "Any time.", night: () => "Good night. Sleep well.",
  joke: () => JOKES[joke++ % JOKES.length],
};
const add = (kind, text, due = null, repeat = null) => run("INSERT INTO item(at,kind,text,due,repeat) VALUES(?,?,?,?,?)", Date.now(), kind, text, due, repeat);

export function due(now = Date.now()) {
  const r = all("SELECT * FROM item WHERE done=0 AND kind IN ('reminder','timer') AND due<=?", now);
  for (const i of r) {
    if (i.repeat) { const x = new Date(i.due); while (+x <= now) { if (i.repeat === "monthly") x.setMonth(x.getMonth() + 1); else x.setDate(x.getDate() + (i.repeat === "weekly" ? 7 : 1)); } const d = +x; run("UPDATE item SET due=? WHERE id=?", d, i.id); } else run("UPDATE item SET done=1 WHERE id=?", i.id);
    log("reminder", i.text, "said");
  }
  return r;
}
/** What he says when the laptop starts. */
export function greeting(now = new Date()) {
  const h = now.getHours(), who = titles()[0] || callsYou().split(" ")[0], to = who ? `, ${who}` : "";
  const hi = h >= 5 && h < 12 ? `Good morning${to}.` : h >= 12 && h < 17 ? `Good afternoon${to}.` : h >= 17 && h < 21 ? `Good evening${to}.` : `Hello${to}. It's late tonight.`;
  const end = new Date(now); end.setHours(23, 59, 59); const n = all("SELECT id FROM item WHERE done=0 AND due BETWEEN ? AND ?", now.getTime(), end.getTime()).length;
  return `${hi} ${n ? `You have ${n} ${n === 1 ? "thing" : "things"} planned today.` : "I'm ready when you are."}`;
}

export default [
  { name: "remind", desc: "Set a reminder or alarm", params: { text: "what to remind", when: "like 'in 10 minutes', 'tomorrow at 9 am'", daily: "true if every day" }, run: async ({ text, when: w, daily }) => { const d = when(w || text); if (!d) return { say: "When should I remind you?" }; add("reminder", text, +d, String(daily) === "true" ? "daily" : null); return { say: `Okay. I'll remind you ${String(daily) === "true" ? "every day at " + clock(d) : sayWhen(d)}: ${text}.` }; } },
  { name: "timer", desc: "Start a timer", params: { length: "like '5 minutes'" }, run: async ({ length }) => { const d = when(`in ${length}`); if (!d) return { say: "For how long?" }; add("timer", `${length} timer`, +d); return { say: `${length} timer, starting now.` }; } },
  { name: "reminders", desc: "List reminders", params: {}, run: async () => { const l = [...list("reminder"), ...list("timer")]; return { say: l.length ? l.slice(0, 5).map((i) => `${i.text}, ${sayWhen(i.due)}`).join(". ") + "." : "You have no reminders." }; } },
  { name: "cancel_reminder", desc: "Cancel a reminder or timer", params: { text: "which one, or all" }, run: async ({ text }) => { const l = [...list("reminder"), ...list("timer")]; const x = /^all|sab/i.test(text) ? l : [best(text, l, (i) => i.text, 0.5)].filter(Boolean); x.forEach((i) => run("UPDATE item SET done=1 WHERE id=?", i.id)); return { say: x.length ? "Cancelled." : "I can't find that reminder." }; } },
  { name: "note", desc: "Write a note", params: { text: "note" }, run: async ({ text }) => { add("note", text); return { say: "Noted." }; } },
  { name: "notes", desc: "Read the notes", params: {}, run: async () => { const l = list("note").slice(-5); return { say: l.length ? l.map((i) => i.text).join(". ") + "." : "You have no notes." }; } },
  { name: "todo", desc: "Add to the to-do list", params: { text: "task" }, run: async ({ text }) => { add("todo", text); return { say: `Added ${text}.` }; } },
  { name: "todos", desc: "Read the to-do list", params: {}, run: async () => { const l = list("todo"); return { say: l.length ? `You have ${l.length} to do. ${l.slice(0, 6).map((i) => i.text).join(". ")}.` : "Your list is empty." }; } },
  { name: "todo_done", desc: "Tick a task off", params: { text: "task" }, run: async ({ text }) => { const i = best(text, list("todo"), (x) => x.text, 0.5); if (!i) return { say: "I can't find that task." }; run("UPDATE item SET done=1 WHERE id=?", i.id); return { say: `Done: ${i.text}.` }; } },
  { name: "calendar_add", desc: "Add an event to Dhruv's calendar", ask: true, params: { text: "event", when: "time" }, confirm: (a) => { const d = when(a.when || a.text); return d ? `Add ${a.text}, ${sayWhen(d)}?` : `Add ${a.text}? I didn't catch the time.`; }, run: async ({ text, when: w }) => { const d = when(w || text); if (!d) return { say: "I need a time for that." }; add("event", text, +d); add("reminder", text, +d - 6e5); return { say: "It's in your calendar. I'll tell you ten minutes before." }; } },
  { name: "calendar", tags: "calendar plan schedule meeting free busy kal aaj", desc: "Read what is on the user's calendar on a day, or what comes next", params: { day: "today, tomorrow, a weekday, a date, this week, or empty for what comes next" }, run: async ({ day = "" }) => {
    const { dateOf, dayName } = await import("./life.js"), d0 = new Date(); d0.setHours(0, 0, 0, 0); const add = (n) => { const x = new Date(d0); x.setDate(x.getDate() + n); return x; }, week = /week|hafte|हफ़?्ते/i.test(day), next = !day.trim(), near = /tomorrow|\bkal\b|कल/i.test(day) ? add(1) : /today|\ba+j\b|आज/i.test(day) ? d0 : null, on = week || next ? null : near || dateOf(day) || d0;
    const from = on ? +on : Date.now(), to = on ? +new Date(new Date(on).setDate(on.getDate() + 1)) : +add(next ? 30 : 7), l = (await agenda(from, to)).slice(0, next ? 5 : 12), name = !on ? (week ? "this week" : "") : +on === +d0 ? "today" : +on === +add(1) ? "tomorrow" : `on ${dayName(on)}`;
    if (!l.length) return { say: next || week ? "Nothing is planned." : `Nothing is planned ${name}.`, private: true };
    live.page({ type: "card", card: { kind: "day", title: on ? dayName(on) : week ? "This week" : "Coming up", items: l.map((e) => ({ text: e.text, at: e.at, end: e.end, day: e.day, where: e.where })) } });
    const at = (e) => (e.day ? (on ? "all day" : sayWhen(e.at).replace(/ at .*/, "")) : on ? `at ${clock(e.at)}` : sayWhen(e.at));
    return { say: `${on ? `You have ${l.length === 1 ? "one thing" : `${l.length} things`} ${name}.\n` : ""}${l.map((e) => `${e.text}, ${at(e)}`).join(".\n")}.`, private: true }; } },
  { name: "morning", desc: "Summary of the day", params: {}, run: async () => {
    const day = new Date(); day.setHours(24, 0, 0, 0);
    const w = settings().city ? await weather().catch(() => "") : "", h = await news().catch(() => []);
    const e = all("SELECT * FROM item WHERE done=0 AND kind IN ('event','reminder') AND due<? ORDER BY due", +day), t = list("todo"), hr = new Date().getHours();
    return { say: [`Good ${hr < 12 ? "morning" : hr < 17 ? "afternoon" : "evening"}. It's ${clock(Date.now())}.`, w, e.length ? `Today: ${e.map((i) => `${i.text} at ${clock(i.due)}`).join(", ")}.` : "Nothing is planned today.", t.length ? `${t.length} on your to-do list, first is ${t[0].text}.` : "", h.length ? `In the news: ${h.slice(0, 2).join(". ")}.` : ""].filter(Boolean).join(" ") }; } },
  { name: "subtitles", desc: "Show or hide the words he says on the screen", params: { on: "true or false" }, run: async ({ on }) => { const x = String(on) !== "false"; setSetting("subtitles", x); return { say: `Subtitles are ${x ? "on" : "off"}.`, changed: true }; } },
  { name: "small_talk", hidden: true, desc: "Greetings, who Dhruv is, the user's name, a joke", params: { about: "me, you, maker, can, hello, how, thanks, night or joke" }, run: async ({ about }) => ({ say: (TALKS[about] || TALKS.hello)() }) },
  { name: "sum", hidden: true, desc: "Work out two numbers", params: { a: "number", op: "plus, minus, times, divided by, percent of", b: "number" }, run: async ({ a, op, b }) => {
    const x = +a, y = +b, o = { "+": "plus", "-": "minus", "/": "div", "÷": "div", "*": "times", "×": "times" }[op] || String(op); if (/div|bhag/.test(o) && !y) return { say: "Nothing can be divided by zero." };
    const r = /plus|jod/.test(o) ? x + y : /minus/.test(o) ? x - y : /div|bhag/.test(o) ? x / y : /percent/.test(o) ? (x * y) / 100 : x * y; return { say: Number.isFinite(r) ? `That's ${+r.toFixed(4)}.` : "I need two numbers for that." }; } },
  { name: "time", desc: "Time and date", params: {}, run: async () => ({ say: `It's ${clock(Date.now())}, ${new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}.` }) },
  { name: "my_name", desc: "Remember the user's own name", params: { name: "their name" }, run: async ({ name }) => { for (const f of all("SELECT id FROM fact WHERE text LIKE 'My name is %'")) run("DELETE FROM fact WHERE id=?", f.id); addFact(`My name is ${name}`); return { say: `Got it, ${name.split(" ")[0]}.` }; } },
  { name: "remember", desc: "Remember a fact about the user", params: { fact: "the fact" }, run: async ({ fact }) => { if (/\b(password|passcode|pin|otp|cvv)\b/i.test(fact) && /\d{3,}|\bis\b/i.test(fact)) return { say: "I don't keep passwords or PINs in my memory." }; addFact(fact); const c = fact.match(/^my city is ([\p{L} ]+)/iu); if (c) setSetting("city", c[1].trim()); return { say: "I'll remember that." }; } },
  { name: "forget", ask: true, desc: "Erase something from memory", params: { about: "what to forget" }, confirm: (a) => `Erase everything I remember about ${a.about}?`, run: async ({ about }) => { const c = forget(about); return { say: c ? "Forgotten." : "I had nothing about that." }; } },
  { name: "what_you_know", desc: "Tell what is remembered about the user", params: {}, run: async () => { const f = all("SELECT text FROM fact ORDER BY id DESC LIMIT 8"); return { say: f.length ? f.map((x) => x.text).join(". ") + "." : "Nothing yet. Say remember, and tell me something." }; } },
  { name: "past_talk", desc: "Find what was said in an earlier talk", params: { about: "topic, or yesterday" }, run: async ({ about = "" }) => {
    let l; if (/yesterday|kal|last/i.test(about) || !about) { const d = new Date(); d.setHours(0, 0, 0, 0); l = all("SELECT at,who,text FROM talk WHERE who='you' AND at<? ORDER BY id DESC LIMIT 6", +d).reverse(); if (!l.length) l = all("SELECT at,who,text FROM talk WHERE who='you' ORDER BY id DESC LIMIT 6 OFFSET 1").reverse(); } else l = recall(about, 6).old;
    return l.length ? { say: `You talked about: ${l.map((x) => x.text).join(". ").slice(0, 400)}`, data: l } : { say: "I don't remember a talk about that." }; } },
  { name: "save_contact", desc: "Save a person's phone or email", params: { name: "name", phone: "phone with country code or empty", email: "email or empty" }, run: async ({ name, phone = "", email = "" }) => {
    let p = String(phone).replace(/\D/g, ""); if (p.length === 10) p = "91" + p; if (p && (p.length < 8 || p.length > 15)) return { say: "That number doesn't look right." };
    const o = get("SELECT * FROM contact WHERE name=?", name.trim()); run("INSERT INTO contact(name,phone,email) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET phone=excluded.phone,email=excluded.email", name.trim(), p || o?.phone || "", email.trim() || o?.email || ""); return { say: `Saved ${name}.` }; } },
];
