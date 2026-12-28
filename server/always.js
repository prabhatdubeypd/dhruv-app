/* What he keeps an eye on in the background. Nothing here runs unless the user asked for it, apart from their own reminders. */
import { createHash } from "node:crypto";
import { all, run, settings, things, setThing, first, log } from "./store.js";
import { ps } from "./ps.js";
import { live } from "./live.js";
import { away, birthdaysOn, rs } from "./skills/life.js";
import { clients, get, expiry, publicUrl } from "./skills/studio.js";
import { windows } from "./skills/laptop.js";
import { check, version } from "./update.js";

/** The price and a fingerprint of a page. */
export async function look(url) {
  const r = await get(publicUrl(url).href); if (!r.ok) return null; const h = r.body;
  const p = h.match(/"price"\s*:\s*"?(\d[\d,.]*)/)?.[1] || h.match(/itemprop=["']price["'][^>]*content=["']([\d,.]+)/i)?.[1] || h.match(/product:price:amount["'][^>]*content=["']([\d,.]+)/i)?.[1] || h.match(/(?:₹|Rs\.?|INR|\$)\s*(?:<[^>]+>\s*)*(\d[\d,]*(?:\.\d+)?)/)?.[1];
  const words = h.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, " ").replace(/\d+/g, "").replace(/\s+/g, " ");
  return { price: p ? +p.replace(/,/g, "") : 0, sum: createHash("sha1").update(words).digest("hex") };
}
const down = new Map(), due = new Map(), fired = new Map();
const every = (k, ms) => { const now = Date.now(); if ((due.get(k) || 0) > now) return false; due.set(k, now + ms); return true; };
/** `doText` runs a command, `doTool` one that was already agreed. */
export async function happened(on, doText, n) {
  for (const w of things("when").filter((x) => x.on === on)) { if (Date.now() - (fired.get(w.id) || 0) < 6e4) continue; if (n && !n(w)) continue; fired.set(w.id, Date.now()); log("when", w.name, w.do); await doText(w.do); }
}
let power = null, low = false, apps = null, worked = 0, clip = -1;
export async function tick({ notify, doText, doLater }) {
  const now = new Date(), s = settings(), today = now.toDateString();
  for (const i of all("SELECT * FROM item WHERE kind='later' AND done=0 AND due<=?", +now)) {
    if (i.repeat) { const x = new Date(i.due); while (+x <= +now) { if (i.repeat === "monthly") x.setMonth(x.getMonth() + 1); else x.setDate(x.getDate() + (i.repeat === "weekly" ? 7 : 1)); } run("UPDATE item SET due=? WHERE id=?", +x, i.id); } else run("UPDATE item SET done=1 WHERE id=?", i.id);
    const t = JSON.parse(i.text).do; if (+now - i.due > 30 * 6e4) { notify(`The laptop was off when I should have done this: ${t}.`, `लैपटॉप बंद था, इसलिए ये नहीं हो पाया: ${t}।`); continue; } await doLater(t);
  }
  if (now.getHours() >= 8 && first("day", today)) {
    const l = birthdaysOn(now); if (l.length) notify(`It's ${l.map((b) => b.name).join(" and ")}'s birthday today. Want to send a wish? Say, message ${l[0].name}, happy birthday.`, `आज ${l.map((b) => b.name).join(" और ")} का जन्मदिन है।`);
    const c = clients().filter((x) => x.due && away(x.due) <= 1); if (c.length) notify(`${c.map((x) => `${x.name}'s ${x.work || "work"} is ${away(x.due) < 0 ? "late" : away(x.due) ? "due tomorrow" : "due today"}`).join(". ")}.`);
    const e = things("date").filter((x) => [0, 1, 7].includes(away(x.on))); if (e.length) notify(`${e.map((x) => `${x.name} is ${away(x.on) === 0 ? "today" : away(x.on) === 1 ? "tomorrow" : "in a week"}`).join(". ")}.`);
    for (const h of s.sites) expiry(h).then((x) => { if (x.domain != null && x.domain < 21) notify(`The domain of ${h} runs out in ${x.domain} days.`); if (x.cert != null && x.cert < 7) notify(`The security certificate of ${h} runs out in ${x.cert} days.`); }, () => {});
  }
  if (s.sites.length && every("sites", 36e5)) for (const h of s.sites) { let r = await get(`https://${h}/`); if (!r.ok) { await new Promise((k) => setTimeout(k, 4000)); r = await get(`https://${h}/`); } if (!r.ok && !down.get(h)) { const net = await get("https://www.gstatic.com/generate_204"); if (net.code !== 204) break; down.set(h, 1); notify(`${h} is down. ${r.code ? `It answers with error ${r.code}.` : "It doesn't answer."}`, `${h} बंद है।`); } else if (r.ok && down.get(h)) { down.delete(h); notify(`${h} is working again.`, `${h} फिर से चल रही है।`); } }
  const w = things("watch"); if (w.length && every("watch", 36e5)) for (const x of w) { const n = await look(x.url).catch(() => null); if (!n) continue; const d = JSON.parse(x.data); if (x.below) { if (n.price && n.price < x.below && x.price >= x.below) notify(`The price on ${x.name} is ${rs(n.price)} now, below ${rs(x.below)}.`, `${x.name} पर दाम ${rs(n.price)} हो गया।`); setThing(x.id, { ...d, price: n.price || x.price }); } else if (n.sum !== x.sum) { notify(`The page you asked me to watch on ${x.name} has changed.`, `${x.name} का पेज बदल गया है।`); setThing(x.id, { ...d, sum: n.sum }); } }
  if (s.updates && every("update", 12 * 36e5)) check().then((u) => { if (u && first("told-update", u.version)) notify(`A new version of me is ready, ${u.version}. You have ${version}. Open me, go to Health, and press Update.`, `मेरा नया वर्शन ${u.version} आ गया है।`); }, () => {});
  const when = new Set(things("when").map((x) => x.on));
  if (when.has("charger") || when.has("unplugged") || when.has("battery")) { const [b] = await ps("Add-Type -AssemblyName System.Windows.Forms; $p=[Windows.Forms.SystemInformation]::PowerStatus; [pscustomobject]@{ p=[int]($p.BatteryLifePercent*100); on=\"$($p.PowerLineStatus)\" -eq 'Online' }").catch(() => []); if (b) { if (power !== null && power !== b.on) await happened(b.on ? "charger" : "unplugged", doText); power = b.on; if (!b.on && !low) await happened("battery", doText, (x) => b.p <= x.n && (low = true)); if (b.on) low = false; } }
  if (when.has("app") || live.watching) { const l = await windows().catch(() => null); if (l) { const set = new Set(l.map((x) => x.id)); if (live.watching) for (const x of l) if (!live.watching.order.includes(x.id)) live.watching.order.push(x.id); if (apps) for (const x of l.filter((y) => !apps.has(y.id))) await happened("app", doText, (t) => `${x.title} ${x.app}`.toLowerCase().includes(t.app.toLowerCase())); apps = set; } }
  if (s.breaks) { const [idle] = await ps("if (-not ('GIdle' -as [type])) { Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class GIdle { public struct I { public uint s; public uint t; } [DllImport(\"user32.dll\")] public static extern bool GetLastInputInfo(ref I i); public static int Sec() { I i = new I(); i.s = 8; GetLastInputInfo(ref i); return (int)((uint)Environment.TickCount - i.t) / 1000; } }' }; [GIdle]::Sec()").catch(() => [999]); if (idle > 240) worked = 0; else worked += 15; if (worked >= s.breaks * 60) { worked = 0; notify("Time for a short break. Look far away, stand up and stretch.", "थोड़ा आराम कीजिए। दूर देखिए, उठिए और अंगड़ाई लीजिए।"); } }
}
/** Copied words, only when the user turned this on. Password apps mark theirs, and those are left alone. */
export async function clipTick() {
  if (!settings().clipHistory || settings().guest) return;
  const [r] = await ps("if (-not ('GClip' -as [type])) { Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class GClip { [DllImport(\"user32.dll\")] public static extern uint GetClipboardSequenceNumber(); }' }; Add-Type -AssemblyName System.Windows.Forms; $n=[GClip]::GetClipboardSequenceNumber(); if($n -eq $a.n){ [pscustomobject]@{ n=$n; t='' } } else { $d=[Windows.Forms.Clipboard]::GetDataObject(); $x=$d.GetFormats() -match 'ExcludeClipboardContentFromMonitorProcessing|Clipboard Viewer Ignore|CanIncludeInClipboardHistory'; [pscustomobject]@{ n=$n; t=$(if($x){''}else{ [string](Get-Clipboard -Raw) }) } }", { n: clip }).catch(() => []);
  if (!r) return; clip = r.n; const t = String(r.t || "").trim(); if (t && t.length < 20000 && live.clips[0] !== t) live.clips = [t, ...live.clips.filter((x) => x !== t)].slice(0, 10);
}
