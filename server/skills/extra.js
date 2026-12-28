import { ps } from "../ps.js";
import { settings, setSetting, run as sql, addFact } from "../store.js";
import { win, windows } from "./laptop.js";
import { rename, nameProblem, tidy } from "../name.js";
import { best, norm } from "../match.js";
import { rule, isYes, isNo, isStop } from "../intents.js";
import { when, callsYou } from "./daily.js";
import { splitTitles } from "../manner.js";

/** The last thing he said, for "say that again" and "copy that". */
export const last = { text: "", unsaid: "" };
const num = (n) => (Math.abs(n) >= 100 ? Math.round(n) : +n.toFixed(2)).toLocaleString("en-IN");

/* ---- numbers ---- */
const UNITS = { length: { mm: 0.001, cm: 0.01, metre: 1, km: 1000, inch: 0.0254, foot: 0.3048, yard: 0.9144, mile: 1609.344 }, weight: { gram: 1, kg: 1000, pound: 453.59237, ounce: 28.349523, tonne: 1e6 }, volume: { ml: 1, litre: 1000, gallon: 3785.411784, cup: 236.588 }, data: { kb: 1, mb: 1024, gb: 1048576, tb: 1073741824 } };
const SAME = [[/^(?:mm|millimet(?:er|re)s?)$/, "mm"], [/^(?:cm|centimet(?:er|re)s?)$/, "cm"], [/^(?:m|met(?:er|re)s?)$/, "metre"], [/^(?:km|kms|kilomet(?:er|re)s?)$/, "km"], [/^inch(?:es)?$/, "inch"], [/^(?:feet|foot|ft|fit)$/, "foot"], [/^yards?$/, "yard"], [/^miles?$/, "mile"], [/^(?:g|grams?)$/, "gram"], [/^(?:kg|kgs|kilo|kilos|kilograms?)$/, "kg"], [/^(?:pounds?|lbs?)$/, "pound"], [/^(?:ounces?|oz)$/, "ounce"], [/^ton(?:ne)?s?$/, "tonne"], [/^(?:ml|millilit(?:er|re)s?)$/, "ml"], [/^(?:l|lit(?:er|re)s?)$/, "litre"], [/^gallons?$/, "gallon"], [/^cups?$/, "cup"], [/^kbs?$|^kilobytes?$/, "kb"], [/^mbs?$|^megabytes?$/, "mb"], [/^gbs?$|^gigabytes?$/, "gb"], [/^tbs?$|^terabytes?$/, "tb"], [/^(?:c|celsius|centigrade)$/, "C"], [/^(?:f|fahrenheit)$/, "F"]];
const MONEY = [[/^(?:usd|dollars?|dolar)$/, "USD", "dollars"], [/^(?:inr|rupees?|rupay[ae]|rupiya|rs)$/, "INR", "rupees"], [/^euros?$|^eur$/, "EUR", "euros"], [/^(?:gbp|british pounds?|pounds? sterling)$/, "GBP", "British pounds"], [/^yen$|^jpy$/, "JPY", "yen"], [/^(?:aed|dirhams?)$/, "AED", "dirhams"], [/^(?:cad|canadian dollars?)$/, "CAD", "Canadian dollars"], [/^(?:aud|australian dollars?)$/, "AUD", "Australian dollars"], [/^(?:sgd|singapore dollars?)$/, "SGD", "Singapore dollars"], [/^yuan$|^cny$/, "CNY", "yuan"]];
const unit = (x) => SAME.find(([r]) => r.test(x))?.[1], money = (x) => MONEY.find(([r]) => r.test(x));
const NAMES = { metre: "metres", inch: "inches", foot: "feet", yard: "yards", mile: "miles", gram: "grams", pound: "pounds", ounce: "ounces", tonne: "tonnes", litre: "litres", gallon: "gallons", cup: "cups", kb: "KB", mb: "MB", gb: "GB", tb: "TB", C: "degrees Celsius", F: "degrees Fahrenheit" };
const rates = new Map();
async function rate(a, b) {
  const k = a + b, old = rates.get(k); if (old && Date.now() - old.at < 6 * 36e5) return old.v;
  const r = await fetch(`https://open.er-api.com/v6/latest/${a}`, { signal: AbortSignal.timeout(8000) }), v = (await r.json())?.rates?.[b];
  if (!v) throw new Error("I couldn't get today's rate"); rates.set(k, { v, at: Date.now() }); return v;
}
export async function convert({ amount, from, to }) {
  const n = Number(String(amount).replace(/[ ,]/g, "")), f = norm(from), t = norm(to); let ma = money(f), mb = money(t);
  if (!Number.isFinite(n)) return { say: "How much?" };
  if (/^pounds?$/.test(f) && mb) ma = MONEY[3]; if (/^pounds?$/.test(t) && ma) mb = MONEY[3];
  if (ma && mb) return { say: `${num(n)} ${ma[2]} is about ${num(n * (await rate(ma[1], mb[1])))} ${mb[2]}.` };
  const a = unit(f), b = unit(t), nm = (x) => NAMES[x] || x;
  if ((a === "C" || a === "F") && (b === "C" || b === "F")) return { say: `${num(n)} ${nm(a)} is ${num(a === b ? n : a === "C" ? n * 1.8 + 32 : (n - 32) / 1.8)} ${nm(b)}.` };
  const g = Object.values(UNITS).find((u) => a in u && b in u); if (!g) return { say: "I can't change one into the other." };
  return { say: `${num(n)} ${nm(a)} is ${num((n * g[a]) / g[b])} ${nm(b)}.` };
}

/* ---- windows side by side ---- */
const SNAP = `
if (-not ('GSnap' -as [type])) { Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class GSnap { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n); [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f); }' }
Add-Type -AssemblyName System.Windows.Forms
$h=[IntPtr][long]$a.id
if ($a.where -eq 'full') { [void][GSnap]::ShowWindow($h,3) } elseif ($a.where -eq 'down') { [void][GSnap]::ShowWindow($h,6) } else {
  [void][GSnap]::ShowWindow($h,9); $s=[Windows.Forms.Screen]::FromHandle($h).WorkingArea; $w=[int]($s.Width/2); $x=$s.X; if ($a.where -eq 'right') { $x+=$w }
  [void][GSnap]::SetWindowPos($h,[IntPtr]::Zero,$x,$s.Y,$w,$s.Height,0x40) }
'ok'`;
async function place({ name, where }) {
  const side = /left|baye|bayi/i.test(where) ? "left" : /right|daye|dayi/i.test(where) ? "right" : /min/i.test(where) ? "down" : "full", l = await windows();
  const w = /^(?:this|it|this window|the window|window|isko|ise|)$/i.test(name) ? l[0] : best(name, l, (x) => x.app, 0.72) || best(name, l, (x) => x.title, 0.6) || l.find((x) => norm(x.title).includes(norm(name)));
  if (!w) return { say: `${name} isn't open.` };
  await win(SNAP, { id: w.id, where: side }); return { say: "Done." };
}

/* ---- routines ---- */
const plainKey = (t) => norm(t).replace(/^(?:start|begin|my|the) /, "").trim();
/** The saved routine that was asked for, if any. */
export const routine = (text) => Object.entries(settings().routines).find(([k]) => plainKey(k) === plainKey(text));
const stepsOf = (t) => String(t).split(/\s*[,;]\s*(?:and |then |aur |phir )*|\s+(?:and then|and|then|aur phir|aur|phir|और फिर|और|फिर)\s+/i).map((x) => x.trim().replace(/[.!]$/, "")).filter(Boolean);
async function teach({ name, steps }) {
  const k = plainKey(name), l = stepsOf(steps), bad = l.find((x) => !rule(x));
  if (k.length < 3 || isYes(k) || isNo(k) || isStop(k)) return { say: "Pick another name for that. I use that word already." };
  if (!l.length) return { say: "What should I do then?" };
  if (bad) return { say: `I don't know how to do this part: ${bad}.` };
  setSetting("routines", { ...settings().routines, [k]: l }); return { say: `Got it. When you say ${k}, I'll do ${l.length} ${l.length === 1 ? "thing" : "things"}.`, changed: true };
}

let clock = 0;
const span = (ms) => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m} minutes ${s % 60} seconds` : `${s} seconds`; };
const copied = async () => String((await ps("[string](Get-Clipboard -Raw)"))[0] || "").trim();

export default [
  { name: "call_me", desc: "Change how you address the user, like Sir or Boss. Several are fine", params: { names: "one or more, separated by commas, the main one first" }, run: async ({ names }) => { const l = splitTitles(names).map((x) => tidy(x).slice(0, 30)).filter(Boolean); if (!l.length) return { say: "What should I call you?" }; setSetting("callMe", l.join(", ")); if (!callsYou() && !/^(?:sir|madam|boss|bhai|master)$/i.test(l[0])) addFact(`My name is ${l[0]}`); return { say: `Of course, ${l[0]}.`, changed: true }; } },
  { name: "go_on", hidden: true, desc: "Carry on with what was interrupted", params: {}, run: async () => { const t = last.unsaid; last.unsaid = ""; return { say: t || "That was all.", private: true }; } },
  { name: "rename_me", ask: true, desc: "Change what the user calls you, your own name", params: { name: "your new name" }, prepare: async (a) => { const n = tidy(a.name), bad = nameProblem(n); if (bad) throw new Error(bad); return { name: n }; }, confirm: (a) => `Should I answer to ${a.name} from now on?`, run: async ({ name }) => { const n = rename(name); return { say: `Done. From now on, call me ${n}.`, changed: true }; } },
  { name: "routine_add", desc: "Teach yourself a routine: one phrase that does several commands", params: { name: "the phrase", steps: "the commands, joined with 'and'" }, run: teach },
  { name: "routines", desc: "List the saved routines", params: {}, run: async () => { const k = Object.keys(settings().routines); return { say: k.length ? `Your routines are ${k.join(", ")}.` : "You have no routines yet." }; } },
  { name: "routine_remove", desc: "Forget a routine", params: { name: "which one" }, run: async ({ name }) => { const r = { ...settings().routines }, k = best(name, Object.keys(r), (x) => x, 0.7); if (!k) return { say: "I can't find that routine." }; delete r[k]; setSetting("routines", r); return { say: "Routine removed.", changed: true }; } },
  { name: "say_again", hidden: true, desc: "Repeat the last thing you said", params: {}, run: async () => ({ say: last.text || "I haven't said anything yet.", private: true }) },
  { name: "copy_answer", desc: "Copy your last answer, so the user can paste it", params: {}, run: async () => { if (!last.text) return { say: "I haven't said anything yet." }; await ps("Set-Clipboard -Value $a.t", { t: last.text }); return { say: "Copied. You can paste it anywhere." }; } },
  { name: "read_copied", desc: "Read the text the user copied, to read out, explain, translate or summarise", params: { how: "aloud, or explain" }, run: async ({ how = "" }) => { const t = await copied(); if (!t) return { say: "You haven't copied any text." }; return /aloud/.test(how) ? { say: t.slice(0, 700), private: true } : { data: t.slice(0, 8000), private: true, outside: true, think: true }; } },
  { name: "place_window", desc: "Put a window on the left or right half, make it full screen, or minimise it", params: { name: "app or window", where: "left, right, full or minimise" }, run: place },
  { name: "convert", desc: "Convert money or units", params: { amount: "number", from: "unit or currency", to: "unit or currency" }, run: convert },
  { name: "focus", desc: "Start a focus session with a timer", params: { length: "like '25 minutes'" }, run: async ({ length }) => { const t = length || "25 minutes", d = when(`in ${t}`); if (!d) return { say: "For how long?" }; sql("INSERT INTO item(at,kind,text,due,repeat) VALUES(?,?,?,?,?)", Date.now(), "timer", "focus time", +d, null); return { say: `Focus time, ${t}. I'll tell you when it's over.` }; } },
  { name: "stopwatch", desc: "Start, stop or check a stopwatch", params: { action: "start, stop or check" }, run: async ({ action }) => { if (/start/.test(action)) { clock = Date.now(); return { say: "Stopwatch started." }; } if (!clock) return { say: "The stopwatch isn't running." }; const t = span(Date.now() - clock); if (/stop/.test(action)) clock = 0; return { say: `${t}.` }; } },
  { name: "chance", desc: "Flip a coin, roll a dice, pick a number or choose between things", params: { what: "coin, dice, '1 to 10' or 'tea or coffee'" }, run: async ({ what }) => {
    if (/coin|sikka|toss/i.test(what)) return { say: Math.random() < 0.5 ? "Heads." : "Tails." }; if (/dice|die|pasa/i.test(what)) return { say: `${1 + Math.floor(Math.random() * 6)}.` };
    const r = String(what).match(/^(\d+) (?:to|and|se) (\d+)$/); if (r) { const [a, b] = [+r[1], +r[2]].sort((x, y) => x - y); return { say: `${a + Math.floor(Math.random() * (b - a + 1))}.` }; }
    const l = String(what).split(/\s+(?:or|and|ya|या)\s+|,/i).map((x) => x.trim()).filter(Boolean); return { say: l.length > 1 ? `I'd go with ${l[Math.floor(Math.random() * l.length)]}.` : "Between what?" }; } },
  { name: "storage", desc: "How much disk space is free", params: {}, run: async () => { const [d] = await ps("$d=New-Object IO.DriveInfo 'C'; [pscustomobject]@{ f=[math]::Round($d.AvailableFreeSpace/1GB); t=[math]::Round($d.TotalSize/1GB) }"); return { say: `${d.f} GB free, out of ${d.t} GB.` }; } },
  { name: "whats_slow", desc: "Which apps use the most memory, when the laptop feels slow", params: {}, run: async () => { const [r] = await ps("$o=Get-CimInstance Win32_OperatingSystem; $l=Get-Process | Group-Object ProcessName | ForEach-Object { [pscustomobject]@{ n=$_.Name; m=[math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum)/1MB) } } | Sort-Object m -Descending | Select-Object -First 3; [pscustomobject]@{ u=[int](100-100*$o.FreePhysicalMemory/$o.TotalVisibleMemorySize); l=@($l | ForEach-Object { \"$($_.n) $($_.m)\" }) }"); return { say: `Memory is ${r.u} percent full. The biggest are ${[].concat(r.l).map((x) => { const [n, m] = x.split(/ (?=\d+$)/); return `${n}, ${m} MB`; }).join("; ")}.` }; } },
  { name: "internet_check", desc: "Check whether the internet works", params: {}, run: async () => { const t = Date.now(), ok = await fetch("https://www.gstatic.com/generate_204", { signal: AbortSignal.timeout(6000) }).then((r) => r.status === 204, () => false), ms = Date.now() - t; return { say: !ok ? "The internet isn't working right now." : ms < 700 ? "The internet is working well." : "The internet is working, but it's slow." }; } },
];
