import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOST = fileURLToPath(new URL("./host.ps1", import.meta.url));
let child, next = 1, buf = "";
const waiting = new Map();

function start() {
  child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", HOST], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  buf = "";
  child.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      let m;
      try { m = JSON.parse(Buffer.from(line, "base64").toString("utf8")); } catch { continue; }
      const w = waiting.get(m.id);
      if (!w) continue;
      waiting.delete(m.id);
      clearTimeout(w.timer);
      m.ok ? w.resolve([].concat(m.out ?? [])) : w.reject(new Error(m.error));
    }
  });
  const mine = child;
  child.on("exit", () => {
    if (child === mine) child = null;
    for (const w of waiting.values()) { clearTimeout(w.timer); w.reject(new Error("The laptop bridge stopped")); }
    waiting.clear();
  });
}

/** Runs one of Dhruv's own scripts. Values from outside go in args, never in the script text. */
export function ps(script, args = {}, timeout = 20000) {
  if (!child) start();
  const id = next++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error("That took too long")); child?.kill(); }, timeout);
    waiting.set(id, { resolve, reject, timer });
    child.stdin.write(Buffer.from(JSON.stringify({ id, script, args }), "utf8").toString("base64") + "\n");
  });
}
export const psStop = () => child?.kill();
