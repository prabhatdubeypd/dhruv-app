import { ps } from "../ps.js";
import { settings } from "../store.js";
import { openApp } from "./laptop.js";

const POPULAR = ["Arijit Singh best songs", "latest Bollywood songs", "Bollywood party songs", "Pritam hit songs", "AR Rahman hits", "Shreya Ghoshal best songs"];
const SITES = { youtube: "https://www.youtube.com", gmail: "https://mail.google.com", github: "https://github.com", instagram: "https://www.instagram.com", facebook: "https://www.facebook.com", linkedin: "https://www.linkedin.com", x: "https://x.com", twitter: "https://x.com", netflix: "https://www.netflix.com", amazon: "https://www.amazon.in", flipkart: "https://www.flipkart.com", chatgpt: "https://chatgpt.com", claude: "https://claude.ai", gemini: "https://gemini.google.com", google: "https://www.google.com", maps: "https://maps.google.com", drive: "https://drive.google.com", calendar: "https://calendar.google.com", "whatsapp web": "https://web.whatsapp.com", figma: "https://www.figma.com", "pip lab": "https://lab.prabhatdubey.com" };
export const siteFor = (n) => SITES[n.toLowerCase().trim()];
export function safeUrl(u) {
  let x = String(u).trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(x)) x = "https://" + x;
  const p = new URL(x);
  if (!["http:", "https:"].includes(p.protocol) || p.username) throw new Error("I only open normal web addresses");
  return p.href;
}
export async function openUrl(u) {
  const url = safeUrl(u), b = { chrome: "chrome.exe", brave: "brave.exe", edge: "msedge.exe" }[settings().browser];
  await ps("if ($a.b) { try { Start-Process $a.b $a.u } catch { Start-Process $a.u } } else { Start-Process $a.u }", { u: url, b: b || "" });
}
const json = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("That service didn't answer"); return r.json(); };
const text = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("That service didn't answer"); return r.text(); };
const plain = (h) => h.replace(/<(script|style|noscript|svg|nav|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const SKY = (c) => (c === 0 ? "clear" : c < 4 ? "partly cloudy" : c < 50 ? "foggy" : c < 70 ? "rainy" : c < 80 ? "snowy" : c < 95 ? "showery" : "stormy");

export async function weather(city) {
  const c = city || settings().city;
  if (!c) return "Tell me your city first. Say, my city is, and its name.";
  const g = (await json(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(c)}`)).results?.[0];
  if (!g) return `I can't find ${c}.`;
  const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
  const rain = w.daily.precipitation_probability_max[0];
  return `${g.name} is ${Math.round(w.current.temperature_2m)} degrees and ${SKY(w.current.weather_code)}. High of ${Math.round(w.daily.temperature_2m_max[0])}, low of ${Math.round(w.daily.temperature_2m_min[0])}${rain > 30 ? `, with a ${rain} percent chance of rain` : ""}.`;
}
export async function news(topic) {
  const x = await text(topic ? `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=en-IN&gl=IN&ceid=IN:en` : "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en");
  return [...x.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].slice(0, 5).map((m) => plain(m[1].replace(/<!\[CDATA\[|\]\]>/g, "")).replace(/ - [^-]+$/, ""));
}
export default [
  { name: "open_site", desc: "Open a website", params: { site: "site name or address" }, run: async ({ site }) => { await openUrl(SITES[site.toLowerCase().trim()] || (/\./.test(site) ? site.replace(/\s+/g, "") : `https://www.google.com/search?q=${encodeURIComponent(site)}`)); return { say: `Opening ${site}.` }; } },
  { name: "web_search", desc: "Search Google in the browser", params: { query: "what to search" }, run: async ({ query }) => { await openUrl(`https://www.google.com/search?q=${encodeURIComponent(query)}`); return { say: `Searching for ${query}.` }; } },
  { name: "play", desc: "Play a song or video", params: { query: "song or video", where: "youtube or spotify" }, run: async ({ query, where = "youtube" }) => {
    const any = !query; if (any) query = POPULAR[Math.floor(Math.random() * POPULAR.length)];
    if (/spotify/i.test(where)) { if (!query) await openApp("Spotify"); else await ps("Start-Process ('spotify:search:' + $a.q)", { q: encodeURIComponent(query) }); return { say: query ? `Here is ${query} on Spotify. Press play.` : "Opening Spotify." }; }
    const h = await text(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`).catch(() => ""), id = h.match(/"videoId":"([\w-]{11})"/)?.[1];
    await openUrl(id ? `https://www.youtube.com/watch?v=${id}` : `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`); return { say: id ? (any ? "Playing something popular." : `Playing ${query}.`) : `Here are videos of ${query}.` }; } },
  { name: "weather", desc: "Weather today", params: { city: "city, or empty for home" }, run: async ({ city }) => ({ say: await weather(city) }) },
  { name: "news", desc: "Top news, or news on a topic", params: { topic: "topic or empty" }, run: async ({ topic }) => { const n = await news(topic); return { say: n.length ? `Top stories. ${n.slice(0, 3).join(". ")}.` : "I found no news.", data: n, outside: true }; } },
  { name: "read_page", desc: "Read a web page so you can explain it", params: { url: "address" }, run: async ({ url }) => {
    const u = safeUrl(url), h = new URL(u).hostname;
    if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[|0\.)/.test(h)) throw new Error("I don't read addresses inside your network");
    return { data: plain(await text(u)).slice(0, 6000), outside: true, think: true }; } },
];
