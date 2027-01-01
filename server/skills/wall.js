/* His own see-through screens. Facts and pictures come from Wikipedia, free and without a key. Only the name of the thing is sent, never anything private. */
import { all, settings } from "../store.js";
import { live, L } from "../live.js";
import { norm, sound } from "../match.js";
import { refused } from "../apps.js";
import { onlineReady } from "../brain.js";

const UA = { "user-agent": "Dhruv", accept: "application/json" }, HI = /[\u0900-\u097F]/;
/* A line that drops for a moment is common, so he tries once more by himself. */
const json = async (u, ms = 6000) => { const once = () => fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }), again = () => new Promise((ok) => setTimeout(ok, 400)).then(once); const r = await once().then((x) => (x.status >= 500 ? again() : x), again).catch(() => ({ ok: false })); if (!r.ok) throw new Error(r.status === 429 ? "Wikipedia is busy. Ask me again in a minute" : "I can't reach Wikipedia right now"); return r.json(); };
const api = (lang, q) => json(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", redirects: "1", ...q })}`);
/** Whole sentences, up to a length. Short forms such as "Dr." and "J. K." don't end one. */
export function sentences(text) { const out = []; let b = ""; for (const w of String(text).replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "").replace(/\[\d+\]/g, "").replace(/\s+/g, " ").replace(/ ([,.;:])/g, "$1").trim().split(" ")) { b += (b ? " " : "") + w; if (/[.!?।]["”’']?$/.test(w) && !/(?:^|[\s"“])(?:\p{Lu}|Dr|Mr|Mrs|Ms|St|Jr|Sr|vs|No|Inc|Ltd|Co|approx|c|e\.g|i\.e|U\.S|U\.K)\.$/u.test(b.slice(-9)) ) { out.push(b); b = ""; } } if (b) out.push(b); return out.filter((s) => s.length > 15 && s.length < 320); }
const some = (text, n, max) => { const out = []; let k = 0; for (const s of sentences(text)) { if (out.length >= n || (out.length && k + s.length > max)) break; out.push(s); k += s.length; } return out.join(" "); };
const DULL = /^(?:see also|references|notes|external links|further reading|bibliography|sources|citations|footnotes|gallery|filmography|discography|works cited|explanatory notes|in popular culture|इन्हें भी देखें|सन्दर्भ|संदर्भ|बाहरी कड़ियाँ|टिप्पणी|यह भी देखें)/i;
/** An article as a few windows: what it is, then its main parts. */
export function windowsOf(page, lang = "en") {
  const parts = String(page.extract || "").split(/\n(?===\s[^=])/), intro = parts.shift() || "", first = some(intro, 3, 420), out = [{ id: "main", title: page.title, sub: page.description || "", text: first, s: 0 }]; let n = 0;
  const rest = sentences(intro).slice(sentences(first).length); if (rest.length) out.push({ id: "more", title: lang === "hi" ? "और जानिए" : "More", text: some(rest.join(" "), 2, 300), s: 0 });
  for (const p of parts) { n++; const m = p.match(/^==\s*(.+?)\s*==\s*\n?([\s\S]*)$/); if (!m || DULL.test(m[1]) || out.length >= 6) continue; const t = some(m[2].replace(/^===.*===$/gm, " "), 2, 280); if (t.length > 40) out.push({ id: `p${n}`, title: m[1], text: t }); }
  return out;
}
/** Whether an article is really about what was asked, and not only the nearest thing with a similar word. */
export function fits(topic, page) { const near = (x) => norm(String(x).replace(/\b(\p{L})\.?\s?(?=\p{L}\b)/gu, "$1")), t = near(topic).split(" ").filter((w) => w.length > 2 && !/^(?:the|and|for|of)$/.test(w)); if (!t.length) return false; const hay = near(`${page.title} ${page.description || ""} ${String(page.extract || "").slice(0, 260)}`).split(" "), title = near(page.title).split(" "), is = (l, w) => l.some((x) => x === w || (w.length > 4 && x.length > 3 && (x.startsWith(w.slice(0, -1)) || sound(x) === sound(w)))); return t.every((w) => is(hay, w)) && t.some((w) => is(title, w) || title.map((x) => x[0]).join("") === w); }
/* Asked again, the same article comes from memory. */
const kept = new Map();
async function article(topic, lang) { const k = `${lang}:${norm(topic)}`; if (!kept.has(k)) { const p = await fetchArticle(topic, lang); if (kept.size > 30) kept.delete(kept.keys().next().value); kept.set(k, p); } return kept.get(k); }
async function fetchArticle(topic, lang) {
  const get = async (l, q) => (await api(l, { prop: "extracts|pageimages|description|langlinks", lllang: "hi", explaintext: "1", exlimit: "1", piprop: "thumbnail|name", pithumbsize: "640", ...q })).query?.pages?.sort((a, b) => (a.index || 0) - (b.index || 0))[0], search = (l) => get(l, { generator: "search", gsrsearch: topic, gsrlimit: "1" }), from = HI.test(topic) ? "hi" : "en", p = await search(from); if (!p?.extract || !fits(topic, p) || /may (?:also )?refer to:?\s*$/m.test(p.extract.slice(0, 200))) return null;
  if (lang === "hi" && from === "en") { const t = p.langlinks?.[0]?.title, h = t && (await get("hi", { titles: t }).catch(() => null)); if (h?.extract?.length > 120) return { ...h, thumbnail: h.thumbnail || p.thumbnail, lang: "hi", pics: ["en", p.title], pageimage: p.pageimage }; } return { ...p, lang: from, pics: [from, p.title] };
}
const PIC = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//;
/** A picture, made small enough to send to his window. Only from Wikimedia, and only real photos and drawings. */
async function picture(u) { const url = u.startsWith("//") ? `https:${u}` : u; if (!PIC.test(url)) return ""; const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) }), type = r.headers.get("content-type") || ""; if (!r.ok || !/^image\/(?:jpeg|png|webp)$/.test(type) || +r.headers.get("content-length") > 1.5e6) return ""; const b = Buffer.from(await r.arrayBuffer()); return b.length > 2000 && b.length < 1.5e6 ? `data:${type};base64,${b.toString("base64")}` : ""; }
async function pictures([lang, title], lead, add) {
  const l = (await json(`https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title.replace(/ /g, "_"))}`)).items || [], good = l.filter((x) => x.title.replace(/^File:/, "").replace(/ /g, "_") !== lead && x.type === "image" && x.srcset?.length && /\.(?:jpe?g|png|webp)$/i.test(x.title) && !/icon|logo|flag|map|signature|symbol|disambig|commons/i.test(x.title)).slice(0, 5);
  await Promise.all(good.map(async (x, i) => { const src = await picture(x.srcset[0].src).catch(() => ""); if (src) add({ id: `i${i}`, img: src, title: "", text: String(x.caption?.text || "").slice(0, 120) }); }));
}
let turn = 0;
/** Opens windows about something. Gives the article as soon as the words are there; pictures follow by themselves. Null when there is nothing that fits. */
export async function wallAbout(topic, lang = "en") {
  const mine = ++turn, p = await article(topic, lang); if (!p || mine !== turn) return null; const list = windowsOf(p, p.lang);
  live.page({ type: "wall", wall: { title: p.title, from: "Wikipedia", list } }); const add = (x) => mine === turn && live.page({ type: "wallAdd", item: x });
  if (p.thumbnail?.source) picture(p.thumbnail.source).then((img) => img && add({ id: "face", img, title: "", text: p.title, top: true }), () => {}); pictures(p.pics, p.pageimage, add).catch(() => {}); return { title: p.title, list, lang: p.lang };
}
export const closeWall = () => { turn++; live.page({ type: "wall", wall: null }); };
const ASK = [/^(?:who|what)(?:s| is| are| was| were) (?:the |a |an )?(.+?)$/, /^(?:tell me about|explain|describe|what do you know about) (?:the |a |an )?(.+?)$/, /^(.+?) (?:kaun|kon) (?:hai|tha|thi|the|hain)$/, /^(.+?) kya (?:hai|hota hai|hoti hai|hain)$/, /^(.+?) ke ?(?:bare|baare) (?:me|mein|main) (?:batao|bataiye|bata do)$/, /^(.+?) (?:कौन (?:है|हैं|था|थे|थी)|क्या (?:है|होता है|होती है))$/, /^(.+?) के बारे में (?:बताओ|बताइए|बता दो)$/];
const OWN = /\b(?:my|yourself|myself|himself|your|you|me|i|we|our|this|that|these|those|it|he|she|they|him|her|here|there|today|todays|now|time|date|day|tomorrow|yesterday|weather|temperature|price|cost|rate|score|news|latest|current|best|better|difference|wrong|answer|next|new|plan|plans|up|going on|happening|mera|meri|tum|tumhara|aap|apka|yeh|ye|woh|wo|aaj|kal|abhi|ye sab|plus|minus|times|divided|percent)\b|\d+ ?[x*+/-] ?\d+|मेर|तुम|आप|यह|ये|वह|आज|कल|अभी|समय/i;
/** The thing a question is about, when it is a public thing worth showing. Empty for anything personal or about right now. */
export function topicOf(text) {
  const t = String(text).replace(/[?!.।,]+/g, " ").replace(/['’]/g, "").replace(/\s+/g, " ").trim().toLowerCase().replace(/^(?:hey |ok |okay |please |can you |could you |acha |achha )+/, ""); for (const r of ASK) { const x = t.match(r)?.[1]?.trim(); if (x) return x.split(" ").length <= 5 && x.length > 2 && !OWN.test(x) ? x : ""; } return "";
}
/** Names from the user's own people stay on the laptop. */
export const mayShow = (topic) => { const s = settings(), t = norm(topic).split(" "); return !!topic && s.screens && s.brain !== "local" && !refused("look_up") && !all("SELECT name FROM contact").some((c) => norm(c.name).split(" ").some((w) => w.length > 2 && t.includes(w))) && !all("SELECT text FROM fact").some((f) => t.every((w) => norm(f.text).split(" ").includes(w))); };
/** What he says while the windows light up one after the other. */
export const tour = (list, n = 5) => list.slice(0, n).map((x, i) => some(x.text, i ? 1 : 2, i ? 200 : 320)).filter(Boolean).join(" ");
const get = async (name, args = {}) => { const { SKILLS } = await import("./index.js"); return refused(name) ? null : SKILLS.get(name).run(args).catch(() => null); };
export default [
  { name: "show_about", tags: "show screens windows virtual pc explain everything about picture details dikhao", desc: "Open his own see-through windows with facts and pictures about a public person, place, thing or event, and explain it", params: { topic: "only the name of the thing" }, run: async ({ topic }) => {
    if (!topic.trim()) return L("About what?", "किसके बारे में?"); if (settings().brain === "local") return L("That needs the web, and the cloud is switched off.", "इसके लिए इंटरनेट चाहिए, और क्लाउड बंद है।"); const hi = (live.lang === "hi" || HI.test(topic)) && !onlineReady(), r = await wallAbout(topic, hi ? "hi" : "en"); /* The Hindi pages are often years old, so with a smart brain he reads the English one and says it in Hindi. */ if (!r) return L(`I found no page that is really about ${topic}.`, `${topic} के बारे में कुछ पक्का नहीं मिला।`);
    const t = tour(r.list); return r.lang === "hi" ? { say: t, hi: t, outside: true } : { say: t, outside: true }; } },
  { name: "my_screens", tags: "virtual pc screens windows desktop open yours dikhao kholo", desc: "Open his own virtual PC: see-through windows with today, the weather, the news and the laptop", params: {}, run: async () => {
    turn++; const guest = settings().guest, mine = turn, now = new Date(); live.page({ type: "wall", wall: { title: "", from: "", list: [{ id: "clock", kind: "clock", title: now.toLocaleDateString("en-IN", { weekday: "long" }), text: now.toLocaleDateString("en-IN", { day: "numeric", month: "long" }) }] } });
    const add = (x) => mine === turn && live.page({ type: "wallAdd", item: x }), say = async (id, title, name, args, pick = (r) => r.say) => { const r = await get(name, args), t = r && pick(r); if (t) add({ id, title, text: t }); };
    say("sky", "Weather", "weather", { city: "" }); say("news", "News", "news", { topic: "" }, (r) => (r.data || []).slice(0, 5).map((x) => `• ${typeof x === "string" ? x : x.title}`).join("\n")); say("power", "Laptop", "battery");
    if (!guest) { say("day", "Coming up", "calendar", { day: "" }); say("todo", "Your list", "todos"); } return L("My screens are open. Pinch a window to move it, or say close the screens.", "मेरी स्क्रीन खुल गई। चुटकी से पकड़कर हिलाइए।"); } },
  { name: "close_screens", tags: "close clear hide screens windows virtual pc", desc: "Close his own see-through windows", params: {}, run: async () => { closeWall(); return L("Cleared.", "हटा दिया।"); } },
];
