/* One calendar: what the user told him, and their own Google or Outlook calendar if they gave its private address. Read only. */
import { all, settings } from "./store.js";
import { getSecret, hasSecret } from "./secrets.js";

const parts = new Map();
/** The moment that is y-m-d h:mi in a named time zone. An unknown zone is read as this laptop's. */
export function inZone(y, mo, d, h, mi, tz) {
  if (!tz) return +new Date(y, mo, d, h, mi);
  try { if (!parts.has(tz)) parts.set(tz, new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })); } catch { return +new Date(y, mo, d, h, mi); }
  const want = Date.UTC(y, mo, d, h, mi); let t = want;
  for (let i = 0; i < 2; i++) { const p = Object.fromEntries(parts.get(tz).formatToParts(t).map((x) => [x.type, +x.value])); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
  return t;
}
const stamp = (v, tz) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z)?)?$/.exec(v.trim()); if (!m) return null; const n = [+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)]; return { at: m[6] ? Date.UTC(...n) : inZone(...n, m[4] ? tz : ""), day: !m[4], n, tz: m[6] ? "UTC" : m[4] ? tz : "" }; };
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], clean = (t) => t.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** The events of a calendar file between two moments, with the repeating ones written out. */
export function events(ics, from, to) {
  const out = [], moved = new Set(), all = [];
  for (const b of ics.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const e = { skip: [] };
    for (const l of b.split("END:VEVENT")[0].replace(/BEGIN:VALARM[\s\S]*?END:VALARM/g, "").split(/\r?\n/)) {
      const i = l.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/); if (i < 0) continue; const [k, ...p] = l.slice(0, i).split(";"), v = l.slice(i + 1), tz = p.find((x) => x.startsWith("TZID="))?.slice(5).replace(/"/g, "");
      if (k === "SUMMARY") e.text = clean(v); else if (k === "LOCATION") e.where = clean(v); else if (k === "UID") e.id = v; else if (k === "STATUS") e.off = v === "CANCELLED"; else if (k === "DTSTART") e.a = stamp(v, tz); else if (k === "DTEND") e.b = stamp(v, tz);
      else if (k === "RRULE") e.rule = Object.fromEntries(v.split(";").map((x) => x.split("="))); else if (k === "EXDATE") e.skip.push(...v.split(",").map((x) => stamp(x, tz)?.at)); else if (k === "RECURRENCE-ID") { e.was = stamp(v, tz)?.at; }
    }
    if (e.a) { all.push(e); if (e.was) moved.add(`${e.id}@${e.was}`); }
  }
  for (const e of all) {
    if (e.off) continue; const long = e.b ? e.b.at - e.a.at : e.a.day ? 864e5 : 36e5, put = (at) => { if (at < to && at + long > from && !e.skip.includes(at) && (e.was || !moved.has(`${e.id}@${at}`))) out.push({ text: e.text || "Busy", where: e.where || "", at, end: at + long, day: e.a.day }); };
    if (!e.rule) { put(e.a.at); continue; }
    const r = e.rule, step = +(r.INTERVAL || 1), until = r.UNTIL ? stamp(r.UNTIL)?.at + (r.UNTIL.length < 9 ? 864e5 : 0) : Infinity, [y, m, d, h, mi] = e.a.n, by = (r.BYDAY || "").split(",").filter(Boolean); let left = +(r.COUNT || Infinity);
    const make = (yy, mm, dd) => { const at = inZone(yy, mm, dd, h, mi, e.a.tz); if (at < e.a.at || at > until || left-- <= 0) return; put(at); };
    for (let i = 0; i < 4000 && left > 0; i++) {
      let first; const len = (a, b) => new Date(a, b + 1, 0).getDate();
      if (r.FREQ === "DAILY") { const x = new Date(y, m, d + i * step); first = +x; if (!by.length || by.includes(DAYS[x.getDay()])) make(x.getFullYear(), x.getMonth(), x.getDate()); }
      else if (r.FREQ === "WEEKLY") { const own = new Date(y, m, d).getDay(), mon = (own + 6) % 7; first = +new Date(y, m, d - mon + i * step * 7); for (const k of (by.length ? by.map((x) => DAYS.indexOf(x)) : [own]).map((x) => (x + 6) % 7).sort()) { const x = new Date(y, m, d - mon + i * step * 7 + k); make(x.getFullYear(), x.getMonth(), x.getDate()); } }
      else if (r.FREQ === "MONTHLY") { const x = new Date(y, m + i * step, 1), Y = x.getFullYear(), M = x.getMonth(), n = len(Y, M); first = +x; const list = by.length ? by.flatMap((b) => { const w = /^(-?\d)?(\w\w)$/.exec(b), day = DAYS.indexOf(w?.[2]), l = []; for (let q = 1; q <= n; q++) if (new Date(Y, M, q).getDay() === day) l.push(q); return w?.[1] ? [w[1] > 0 ? l[w[1] - 1] : l.at(+w[1])] : l; }) : (r.BYMONTHDAY || `${d}`).split(",").map((q) => (+q < 0 ? n + 1 + +q : +q)); for (const q of list.filter((q) => q > 0 && q <= n).sort((a, b) => a - b)) make(Y, M, q); }
      else if (r.FREQ === "YEARLY") { const Y = y + i * step; first = +new Date(Y, m, 1); if (d <= len(Y, m)) make(Y, m, d); }
      else { make(y, m, d); break; }
      if (first > to || first > until) break;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
let kept = null;
export const forgetCalendar = () => { kept = null; };
export const goodAddress = (u) => /^https:\/\/(?:calendar\.google\.com|outlook\.(?:live|office365|office)\.com|p\d+-(?:caldav|calendars)\.icloud\.com|[\w-]+\.calendar\.zoho\.(?:in|com)|calendar\.zoho\.(?:in|com))\/.+/.test(u);
async function outside() {
  if (!hasSecret("calendarUrl") || settings().off.includes("calendar")) return "";
  if (kept && Date.now() - kept.at < 6e5) return kept.text;
  const u = (await getSecret("calendarUrl")).replace(/^webcal:/, "https:"); if (!goodAddress(u)) throw new Error("That calendar address doesn't look right. Paste the secret address in iCal format");
  const r = await fetch(u, { signal: AbortSignal.timeout(12000), redirect: "error" }).catch(() => null); if (!r?.ok) { if (kept) return kept.text; throw new Error("I can't reach your calendar right now"); }
  const text = (await r.text()).slice(0, 2e7); if (!text.startsWith("BEGIN:VCALENDAR")) throw new Error("That calendar address doesn't look right. Paste the secret address in iCal format");
  kept = { at: Date.now(), text }; return text;
}
/** Everything planned between two moments, from both calendars. */
export async function agenda(from, to) {
  const l = all("SELECT kind,text,due FROM item WHERE kind IN ('event','reminder') AND done=0 AND due>=? AND due<? ORDER BY due", from, to), mine = l.filter((i) => i.kind === "event" || !l.some((e) => e.kind === "event" && e.text === i.text)).map((i) => ({ text: i.text, at: i.due, end: i.due + (i.kind === "event" ? 36e5 : 6e4), day: false, where: "" }));
  return [...mine, ...events(await outside(), from, to)].sort((a, b) => a.at - b.at);
}
