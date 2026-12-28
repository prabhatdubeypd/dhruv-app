/* His memory in one locked file. Without the password nobody can read it, and keys and email passwords are never in it. */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { promises as fs } from "node:fs";
import { join } from "node:path";
import { all, run } from "./store.js";
import { myFolder } from "./skills/life.js";
const TABLES = { fact: ["at", "text"], talk: ["at", "who", "text"], item: ["at", "kind", "text", "due", "repeat", "done"], contact: ["name", "phone", "email"], thing: ["at", "kind", "name", "data"], setting: ["key", "value"] };
const key = (p, salt) => scryptSync(String(p), salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 1 << 26 });
export function lock(password) {
  if (String(password).length < 8) throw new Error("Use a password of 8 letters or more");
  const data = Object.fromEntries(Object.entries(TABLES).map(([t, c]) => [t, all(`SELECT ${c.join(",")} FROM ${t}`)])), salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(password, salt), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data)), c.final()]); return JSON.stringify({ dhruv: "backup", v: 1, salt: salt.toString("base64"), iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: body.toString("base64") });
}
export function unlock(text, password) {
  let j; try { j = JSON.parse(text); } catch { throw new Error("That isn't one of my backups"); } if (j.dhruv !== "backup") throw new Error("That isn't one of my backups");
  try { const b = (x) => Buffer.from(j[x], "base64"), d = createDecipheriv("aes-256-gcm", key(password, b("salt")), b("iv")); d.setAuthTag(b("tag")); return JSON.parse(Buffer.concat([d.update(b("data")), d.final()]).toString()); } catch { throw new Error("That password doesn't open this backup"); }
}
export async function save(password) { const f = join(await myFolder("Backups"), `Dhruv ${new Date().toISOString().slice(0, 10)} ${Date.now() % 10000}.dhruv-backup`); await fs.writeFile(f, lock(password)); return f; }
/** Puts a backup in place of what he knows now. All of it, or nothing. */
export function restore(text, password) {
  const d = unlock(text, password); run("BEGIN");
  try { for (const [t, c] of Object.entries(TABLES)) { if (!Array.isArray(d[t])) continue; run(`DELETE FROM ${t}`); for (const r of d[t]) run(`INSERT OR IGNORE INTO ${t}(${c.join(",")}) VALUES(${c.map(() => "?").join(",")})`, ...c.map((k) => r[k] ?? null)); } run("COMMIT"); } catch (e) { run("ROLLBACK"); throw e; }
  return d.fact?.length || 0;
}
