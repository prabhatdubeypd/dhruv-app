import { spawn } from "node:child_process";
import { promises as fs, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename } from "node:path";
import { ps } from "../ps.js";
import { best } from "../match.js";
import { openApp, findApp } from "./laptop.js";
import { openUrl, siteFor } from "./web.js";

const HOME = homedir();
export async function projects() {
  const out = [];
  for (const r of [HOME, join(HOME, "Desktop"), join(HOME, "Documents"), join(HOME, "projects")]) for (const e of await fs.readdir(r, { withFileTypes: true }).catch(() => [])) {
    if (!e.isDirectory() || e.name.startsWith(".") || e.name === "AppData" || e.name === "node_modules") continue;
    const p = join(r, e.name);
    if (existsSync(join(p, "package.json")) || existsSync(join(p, ".git"))) out.push({ name: e.name.replace(/[-_]/g, " "), path: p });
  }
  return out;
}
export const project = async (n) => { const p = best(n, await projects(), (x) => x.name, 0.6); if (!p) throw new Error(`I can't find a project called ${n}`); return p; };
export const git = (cwd, args) => new Promise((res) => { const c = spawn("git", args, { cwd, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }); let o = ""; c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", (d) => (o += d)); const t = setTimeout(() => c.kill(), 60000); c.on("error", () => { clearTimeout(t); res({ code: 1, out: "Git is not installed" }); }); c.on("close", (code) => { clearTimeout(t); res({ code, out: o.trim() }); }); });
const AI = { claude: (q) => `https://claude.ai/new?q=${q}`, chatgpt: (q) => `https://chatgpt.com/?q=${q}`, perplexity: (q) => `https://www.perplexity.ai/search?q=${q}`, gemini: () => "https://gemini.google.com/app", grok: (q) => `https://grok.com/?q=${q}`, copilot: () => "https://copilot.microsoft.com" };

export default [
  { name: "ask_ai", desc: "Open Claude, ChatGPT, Gemini or another AI with a request already written", params: { ai: "claude, chatgpt, gemini, perplexity, grok or copilot", request: "what to ask, or empty" }, run: async ({ ai, request = "" }) => {
    const k = best(ai, Object.keys(AI), (x) => x, 0.6); if (!k) return { say: `I don't know the AI ${ai}.` };
    if (!request) { if (await findApp(k)) await openApp(k); else await openUrl(siteFor(k) || AI[k]("")); return { say: `Opening ${k}.` }; }
    const q = encodeURIComponent(request), u = AI[k](q);
    await openUrl(u); if (!u.includes(q)) { await ps("Set-Clipboard -Value $a.t", { t: request }); return { say: `${k} is open and your request is copied. Press Control V.` }; }
    return { say: `${k} is open with your request.` }; } },
  { name: "projects", desc: "List code projects", params: {}, run: async () => { const l = await projects(); return { say: `You have ${l.length} projects: ${l.slice(0, 8).map((p) => p.name).join(", ")}.` }; } },
  { name: "open_project", desc: "Open a project in the code editor", params: { name: "project" }, run: async ({ name }) => { const p = await project(name); const [ok] = await ps(`$c = @("$env:LOCALAPPDATA\\Programs\\Microsoft VS Code\\Code.exe","$env:ProgramFiles\\Microsoft VS Code\\Code.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1; if($c){ Start-Process $c ('"' + $a.p + '"'); $true } else { Start-Process explorer.exe ('"' + $a.p + '"'); $false }`, { p: p.path }); return { say: `Opening ${p.name}${ok ? "" : " in its folder"}.` }; } },
  { name: "run_project", ask: true, desc: "Start a project's dev server in its own window", params: { name: "project" }, prepare: async (a) => { const p = await project(a.name); const s = JSON.parse(await fs.readFile(join(p.path, "package.json"), "utf8").catch(() => "{}")).scripts || {}; const script = s.dev ? "dev" : s.start ? "start" : ""; if (!script) throw new Error(`${p.name} has no start command`); return { ...a, p, script }; }, confirm: (a) => `Run "npm run ${a.script}" in ${a.p.name}?`, run: async ({ p, script }) => { await ps("Start-Process cmd.exe -WorkingDirectory $a.p -ArgumentList '/k','npm','run',$a.s", { p: p.path, s: script }); return { say: `${p.name} is starting in its own window.` }; } },
  { name: "git_status", desc: "Tell what changed in a project", params: { name: "project" }, run: async ({ name }) => { const p = await project(name), r = await git(p.path, ["status", "--porcelain", "-b"]); if (r.code) return { say: `${p.name} isn't a Git project.` }; const [b, ...f] = r.out.split("\n"); return { say: `${p.name}: ${f.length ? `${f.length} changed file${f.length > 1 ? "s" : ""}` : "nothing changed"}${/ahead (\d+)/.test(b) ? `, ${b.match(/ahead (\d+)/)[1]} waiting to push` : ""}.` }; } },
  { name: "git_push", ask: true, desc: "Push saved commits of a project to GitHub", params: { name: "project" }, prepare: async (a) => { const p = await project(a.name), r = await git(p.path, ["log", "--oneline", "@{u}.."]); if (r.code) throw new Error(`${p.name} isn't linked to GitHub yet`); if (!r.out) throw new Error(`${p.name} has nothing to push`); return { ...a, p, n: r.out.split("\n").length }; }, confirm: (a) => `Push ${a.n} commit${a.n > 1 ? "s" : ""} of ${a.p.name} to GitHub?`, run: async ({ p }) => { const r = await git(p.path, ["push"]); return { say: r.code ? "The push failed. Open the project to see why." : "Pushed." }; } },
];
export { basename };
