/* The dashboard: everything he knows and can reach, as points on one map. It is made fresh each time and never saved. */
import { promises as fs } from "node:fs";
import { join, basename, dirname } from "node:path";
import { all, settings, spent, things } from "./store.js";
import { live } from "./live.js";
import { appStates } from "./apps.js";
import { agenda } from "./agenda.js";
import { appList } from "./skills/laptop.js";
import { roots, allowed } from "./skills/files.js";
import { projects, git } from "./skills/work.js";
import { SKILLS } from "./skills/index.js";
import { clients } from "./skills/studio.js";
import { brainName } from "./brain.js";
import { ps } from "./ps.js";

const cut = (t, n = 90) => { t = String(t).replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const SKIP = /^(?:node_modules|dist|build|\..*|AppData|\$.*|venv|__pycache__)$/i, DULL = /uninstall|read ?me|documentation|website|release notes|\bhelp\b|license|faq|manual|module docs|sample/i, NOISE = /\.(?:lnk|ini|tmp|log|db|part|crdownload|url)$/i;
let files = { at: 0, list: [] };
/** The files changed most recently, three folders deep at most. */
async function recent(n = 45, again = false) {
  if (Date.now() - files.at < 12e4) return files.list; if (files.at && !again) { recent(n, true).catch(() => {}); return files.list; } const out = [], end = Date.now() + 2500;
  const walk = async (d, depth) => { if (Date.now() > end) return; for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { if (SKIP.test(e.name) || e.isSymbolicLink()) continue; const p = join(d, e.name); if (e.isDirectory()) { if (depth < 2) await walk(p, depth + 1); } else if (!NOISE.test(e.name)) { const s = await fs.stat(p).catch(() => null); if (s) out.push({ p, at: s.mtimeMs }); } } };
  for (const r of await roots()) await walk(r, 0);
  const list = out.sort((a, b) => b.at - a.at).filter((x) => { try { return allowed(x.p); } catch { return false; } }).slice(0, n); files = { at: Date.now(), list }; return list;
}
const GROUPS = [["memory", "What you told him"], ["people", "People"], ["plans", "Plans"], ["work", "Clients and sites"], ["projects", "Projects"], ["files", "Recent files"], ["apps", "Apps"], ["talks", "Past talks"], ["skills", "Things he can do"]];
let open = new Map();
/** Lines between points that belong together: a client's name in a file, a person in a reminder. */
export function links(nodes) {
  const named = nodes.filter((n) => /^(?:people|work|projects)$/.test(n.g)).map((n) => ({ id: n.id, w: n.text.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").split(" ").filter((x) => x.length > 3 && !/^(?:website|site|logo|app|page|project|https?)$/.test(x))[0] })).filter((x) => x.w), out = [];
  for (const n of nodes) { if (n.g === "skills" || n.g === "apps") continue; const t = ` ${`${n.text} ${n.sub || ""}`.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, " ")} `; for (const x of named) if (x.id !== n.id && t.includes(` ${x.w} `) && out.length < 160) out.push([x.id, n.id]); }
  return out;
}
/** The dashboard. With `later`, whatever is slow is left out at first, and `later` is called when it has arrived. */
export async function board(later) {
  const slow = [], soon = async (p) => { if (!later) return p; const none = {}, v = await Promise.race([p, new Promise((r) => setTimeout(r, 400, none))]); if (v !== none) return v; slow.push(p); return []; };
  const s = settings(), nodes = [], put = (g, key, text, sub, at) => { const id = `${g}:${nodes.length}`; nodes.push({ id, g, text: cut(text), ...(sub ? { sub: cut(sub, 140) } : {}), ...(at ? { can: at } : {}) }); open.set(id, { g, key, text }); };
  open = new Map(); const on = (x) => !s.off.includes(x), none = () => [];
  if (s.guest) return { guest: true, groups: [], nodes: [], links: [], today: [], apps: [], work: [] };
  const [fl, ap, pr, apps, day] = await Promise.all([on("files") ? recent().catch(none) : [], appList().catch(none), on("projects") ? projects().catch(none) : [], appStates().catch(none), (() => { const a = new Date(); a.setHours(0, 0, 0, 0); return agenda(+a, +a + 2 * 864e5).catch((e) => Object.assign([], { error: e.message })); })()].map(soon)); if (slow.length) Promise.all(slow).then(later, () => {});
  for (const f of all("SELECT text FROM fact ORDER BY id DESC LIMIT 60")) put("memory", "", f.text);
  for (const c of all("SELECT name,phone,email FROM contact ORDER BY name LIMIT 60")) put("people", c.name, c.name, [c.phone && "WhatsApp", c.email].filter(Boolean).join(", "), "Write a message");
  for (const i of all("SELECT kind,text,due FROM item WHERE done=0 ORDER BY COALESCE(due,at) LIMIT 60")) { let t = i.text; if (i.kind === "later") try { t = JSON.parse(t).do; } catch { /* shown as it is */ } put("plans", "", t, [{ later: "Planned", event: "Calendar", todo: "To do", note: "Note", reminder: "Reminder", timer: "Timer" }[i.kind], i.due && new Date(i.due).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(", ")); }
  for (const t of ["birthday", "date", "bill", "shop", "class", "idea"].flatMap((k) => things(k).slice(0, 15))) if (t.name) put("plans", "", t.name, { birthday: "Birthday", date: "Date", bill: "Bill", shop: "To buy", class: "Class", idea: "Idea" }[t.kind]);
  for (const c of clients()) put("work", "", c.name, [c.work, c.price && `₹${c.price.toLocaleString("en-IN")}`, c.due && `due ${new Date(c.due).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`].filter(Boolean).join(", "));
  for (const h of s.sites) put("work", `https://${h}`, h, "He watches this site", "Open");
  for (const p of pr.slice(0, 30)) put("projects", p.path, p.name, "Code project", "Open");
  for (const f of fl) put("files", f.p, basename(f.p), `${basename(dirname(f.p))}, ${new Date(f.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`, "Open");
  for (const a of ap.filter((x) => !DULL.test(x.name)).slice(0, 70)) put("apps", a.id, a.name, "", "Open");
  for (const t of all("SELECT text,at FROM talk WHERE who='you' ORDER BY id DESC LIMIT 40")) put("talks", "", t.text, new Date(t.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }));
  for (const x of SKILLS.values()) if (!x.hidden) put("skills", x.name, x.name.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), x.desc);
  const left = Object.entries(live.limits).filter(([, x]) => Date.now() - x.at < 24 * 36e5 && x.all && x.left != null).map(([m, x]) => ({ name: m === "whisper-large-v3" ? "Exact hearing" : m === "whisper-large-v3-turbo" ? "Exact hearing, spare" : m.split("/").pop(), left: x.left, all: x.all }));
  return { groups: GROUPS.map(([id, name]) => ({ id, name, n: nodes.filter((x) => x.g === id).length })).filter((g) => g.n), nodes, links: links(nodes), apps, brain: brainName(), left, spent: spent(), calendarNote: day.error || "", today: day.map((e) => ({ text: e.text, at: e.at, end: e.end, day: e.day, where: e.where })), work: clients().filter((c) => c.due).sort((a, b) => a.due - b.due).slice(0, 5).map((c) => ({ name: c.name, work: c.work || "", due: c.due })) };
}
/** Which of the user's projects have work that isn't saved in Git yet. Asked for after the map is up, because it takes a while. */
export async function unsaved() { const out = []; if (settings().guest || settings().off.includes("projects")) return out; for (const p of (await projects().catch(() => [])).slice(0, 14)) { const r = await git(p.path, ["status", "--porcelain", "-b"]); if (r.code) continue; const [b, ...f] = r.out.split("\n"), ahead = +(b.match(/ahead (\d+)/)?.[1] || 0); if (f.length || ahead) out.push({ name: p.name, files: f.length, ahead }); } return out.sort((a, b) => b.files - a.files); }
/** Opens one point of the map. Only things he put there himself can be opened. */
export async function openPoint(id) {
  const n = open.get(id); if (!n?.key || settings().guest) throw new Error("There is nothing to open there");
  if (n.g === "files") return (await SKILLS.get("open_file").run({ name: allowed(n.key) })).say; // Programs are only shown, never started.
  else if (n.g === "apps") await ps(`Start-Process explorer.exe ("shell:AppsFolder\\" + $a.id)`, { id: n.key });
  else if (n.g === "projects") await SKILLS.get("open_project").run({ name: n.text });
  else if (n.g === "work") await SKILLS.get("open_site").run({ site: n.text });
  else throw new Error("There is nothing to open there");
  return `Opening ${n.text}.`;
}
