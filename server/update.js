/* Newer versions of himself, from his own public page. The background app downloads, checks and installs, after a yes. */
import { readFileSync } from "node:fs";
import { live } from "./live.js";
export const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
export const newer = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
let asked = 0;
export async function check(now = false) {
  if (!now && Date.now() - asked < 12 * 36e5) return live.update; asked = Date.now();
  const j = await fetch("https://api.github.com/repos/prabhatdubeypd/dhruv-app/releases/latest", { headers: { "user-agent": "Dhruv", accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : null), () => null);
  const v = j?.tag_name?.replace(/^v/, ""), a = j?.assets?.find((x) => x.name === "Dhruv-Setup.exe"); if (!v || !a) return live.update;
  live.update = newer(v, version) && /^sha256:[0-9a-f]{64}$/.test(a.digest || "") ? { version: v, size: a.size } : null; return live.update;
}
