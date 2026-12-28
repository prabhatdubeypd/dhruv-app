import { promises as fs, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, extname, basename, dirname, sep } from "node:path";
import { ps } from "../ps.js";
import { score } from "../match.js";
import { DATA } from "../store.js";

const HOME = homedir();
const SKIP = /^(node_modules|AppData|\..*|dist|build|\$.*|Application Data|Local Settings|venv|__pycache__|Library|Temp)$/i;
const TEXT = /\.(txt|md|csv|json|js|jsx|ts|tsx|html|css|py|java|c|cpp|cs|php|sql|xml|yml|yaml|log|rtf)$/i;
const DANGER = /\.(exe|msi|bat|cmd|ps1|vbs|js|jse|wsf|scr|com|reg|lnk|hta|jar|cpl|msc|pif|url)$/i;
const SECRET = /(^|[\\/])(\.env[^\\/]*|id_[a-z0-9]+|[^\\/]*\.(pem|key|pfx|kdbx|locked))$/i;
export const roots = async () => [...new Set(await ps("'Desktop','MyDocuments','MyPictures','MyMusic','MyVideos' | ForEach-Object { [Environment]::GetFolderPath($_) }; Join-Path $env:USERPROFILE 'Downloads'"))].filter((p) => p && existsSync(p));
/** Only the user's own folders, and never Dhruv's data or files that hold keys. */
export function allowed(p) {
  const x = resolve(p), l = x.toLowerCase();
  if (!l.startsWith(HOME.toLowerCase() + sep) || l.startsWith(join(HOME, "AppData").toLowerCase()) || l.startsWith(resolve(DATA).toLowerCase()) || SECRET.test(x) || x.slice(HOME.length).split(sep).some((s) => /^\.(ssh|aws|gnupg|azure|claude)$/i.test(s))) throw new Error("I stay out of that file");
  return x;
}
export async function search(name, { folders = false, limit = 6, ms = 6000 } = {}) {
  const end = Date.now() + ms, hits = [];
  const walk = async (d, depth) => {
    if (depth > 6 || Date.now() > end) return;
    let l; try { l = await fs.readdir(d, { withFileTypes: true }); } catch { return; }
    const sub = [];
    for (const e of l) {
      if (SKIP.test(e.name) || e.isSymbolicLink()) continue;
      const p = join(d, e.name);
      if (e.isDirectory()) sub.push(p);
      if (e.isDirectory() !== folders) continue;
      const s = Math.max(score(name, e.name), score(name, basename(e.name, extname(e.name))));
      if (s >= 0.72) hits.push({ path: p, name: e.name, s });
    }
    for (const p of sub) await walk(p, depth + 1);
  };
  for (const r of await roots()) await walk(r, 0);
  const seen = new Set();
  const out = hits.filter((h) => !seen.has(h.path) && seen.add(h.path)).sort((a, b) => b.s - a.s).slice(0, limit);
  await Promise.all(out.map(async (h) => { h.at = (await fs.stat(h.path).catch(() => null))?.mtimeMs || 0; }));
  return out.sort((a, b) => b.s - a.s || b.at - a.at);
}
export async function find(nameOrPath, o) {
  if (/[\\/]/.test(nameOrPath) && existsSync(nameOrPath)) return allowed(nameOrPath);
  const f = (await search(nameOrPath, o))[0];
  return f && allowed(f.path);
}
const place = (p) => basename(dirname(p));
async function readText(p) {
  if (TEXT.test(p)) return (await fs.readFile(p, "utf8")).slice(0, 8000);
  if (/\.docx$/i.test(p)) { const [t] = await ps(`Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead($a.p); try { $e=$z.GetEntry('word/document.xml'); $r=New-Object IO.StreamReader($e.Open(),[Text.Encoding]::UTF8); $x=$r.ReadToEnd(); $r.Close(); ($x -replace '</w:p>',"\`n" -replace '<[^>]+>','') } finally { $z.Dispose() }`, { p }); return t.slice(0, 8000); }
  if (/\.pdf$/i.test(p)) { if ((await fs.stat(p)).size > 40e6) return null; const { extractText, getDocumentProxy } = await import("unpdf"), d = await getDocumentProxy(new Uint8Array(await fs.readFile(p))); const { text } = await extractText(d, { mergePages: true }); return text.trim().slice(0, 12000) || null; }
  return null;
}
/** The words inside one of the user's files, or null. */
export async function readFile(name) { const p = await find(name); return p ? readText(p) : null; }
export { readText, HOME };
const FOLDER = { downloads: "Downloads", download: "Downloads", documents: "MyDocuments", desktop: "Desktop", pictures: "MyPictures", photos: "MyPictures", music: "MyMusic", videos: "MyVideos" };
export async function folder(name) { const k = FOLDER[name.toLowerCase().replace(/ folder$/, "").trim()]; if (!k) return find(name.replace(/ folder$/i, ""), { folders: true }); return k === "Downloads" ? join(HOME, "Downloads") : (await ps("[Environment]::GetFolderPath($a.k)", { k }))[0]; }

export default [
  { name: "find_file", desc: "Find files by name", params: { name: "file name" }, run: async ({ name }) => { const l = await search(name); return { say: l.length ? `I found ${l.length}. ${l.slice(0, 3).map((f) => `${f.name} in ${place(f.path)}`).join(", ")}.` : `I can't find ${name}.`, data: l.map((f) => f.path), private: true }; } },
  { name: "open_file", desc: "Open a file", params: { name: "file name or path" }, run: async ({ name }) => { const p = await find(name); if (!p) return { say: `I can't find ${name}.` }; if (DANGER.test(p)) return { say: "That file is a program, so I won't start it. I've shown you where it is.", ...(await ps("Start-Process explorer.exe ('/select,\"' + $a.p + '\"')", { p }), {}) }; await ps("Invoke-Item -LiteralPath $a.p", { p }); return { say: `Opening ${basename(p)}.` }; } },
  { name: "open_folder", desc: "Open a folder", params: { name: "folder name" }, run: async ({ name }) => { const p = await folder(name); if (!p) return { say: `I can't find a folder called ${name}.` }; await ps("Start-Process explorer.exe ('\"' + $a.p + '\"')", { p }); return { say: `Opening ${basename(p)}.` }; } },
  { name: "read_file", desc: "Read a text, Word or PDF file, to answer or summarise", params: { name: "file name" }, run: async ({ name }) => { const p = await find(name); if (!p) return { say: `I can't find ${name}.` }; const t = await readText(p); return t == null ? { say: `I can open ${basename(p)}, but I can't read inside that kind of file yet.` } : { data: `${basename(p)}:\n${t}`, private: true, outside: true, think: true }; } },
  { name: "make_file", desc: "Make a new text file on the Desktop", params: { name: "file name", text: "what to write" }, run: async ({ name, text = "" }) => {
    let b = basename(name).replace(/[<>:"/\\|?*]/g, "").trim() || "note"; if (!TEXT.test(b) || DANGER.test(b)) b = b.replace(/\.[^.]*$/, "") + ".txt";
    const p = join(await folder("desktop"), b); try { await fs.writeFile(p, text, { flag: "wx" }); } catch (e) { if (e.code === "EEXIST") return { say: `${b} is already on your Desktop. I didn't change it.` }; throw e; } return { say: `I made ${b} on your Desktop.` }; } },
  { name: "delete_file", ask: true, desc: "Move a file to the Recycle Bin", params: { name: "file name" }, prepare: async (a) => { const p = await find(a.name); if (!p) throw new Error(`I can't find ${a.name}`); return { ...a, path: p }; }, confirm: (a) => `Move ${basename(a.path)} from ${place(a.path)} to the Recycle Bin?`, run: async ({ path }) => { allowed(path); await ps("Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($a.p,'OnlyErrorDialogs','SendToRecycleBin')", { p: path }); return { say: "It's in the Recycle Bin." }; } },
  { name: "rename_file", ask: true, desc: "Rename a file", params: { name: "file name", to: "new name" }, prepare: async (a) => { const p = await find(a.name); if (!p) throw new Error(`I can't find ${a.name}`); let t = basename(a.to).replace(/[<>:"/\\|?*]/g, "").trim(); if (extname(t).toLowerCase() !== extname(p).toLowerCase()) t += extname(p); return { ...a, path: p, target: join(dirname(p), t) }; }, confirm: (a) => `Rename ${basename(a.path)} to ${basename(a.target)}?`, run: async ({ path, target }) => { allowed(path); allowed(target); if (existsSync(target)) return { say: "That name is already used." }; await fs.rename(path, target); return { say: "Renamed." }; } },
  { name: "move_file", ask: true, desc: "Move a file to another folder", params: { name: "file name", to: "folder" }, prepare: async (a) => { const p = await find(a.name), f = await folder(a.to); if (!p) throw new Error(`I can't find ${a.name}`); if (!f) throw new Error(`I can't find the folder ${a.to}`); return { ...a, path: p, target: join(f, basename(p)) }; }, confirm: (a) => `Move ${basename(a.path)} from ${place(a.path)} to ${place(a.target)}?`, run: async ({ path, target }) => { allowed(path); allowed(target); if (existsSync(target)) return { say: "A file with that name is already there." }; await fs.copyFile(path, target, fs.constants?.COPYFILE_EXCL ?? 1); await fs.unlink(path); return { say: "Moved." }; } },
];
