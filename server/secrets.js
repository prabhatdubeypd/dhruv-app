import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DATA } from "./store.js";
import { ps } from "./ps.js";

/* Keys and passwords, locked with this Windows account (DPAPI). They can be replaced or removed, never shown again. */
const NAMES = ["onlineKey", "emailPassword", "backupKey", "homeKey", "calendarUrl", "claudeKey", "openaiKey", "geminiKey", "openrouterKey"];
const file = (n) => { if (!NAMES.includes(n)) throw new Error("Unknown secret"); return join(DATA, `${n}.locked`); };
export const secretFile = file;
export const hasSecret = (n) => existsSync(file(n));
export const secretList = () => Object.fromEntries(NAMES.map((n) => [n, hasSecret(n)]));
const open = new Map(); // Unlocking takes a moment, so it happens once per run.
export async function setSecret(n, value) {
  open.delete(n);
  if (!value) return rmSync(file(n), { force: true });
  const [x] = await ps(`Add-Type -AssemblyName System.Security
[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($a.v), $null, 'CurrentUser'))`, { v: String(value) });
  writeFileSync(file(n), x);
}
export async function getSecret(n) {
  if (!hasSecret(n)) return null;
  if (open.has(n)) return open.get(n);
  const [x] = await ps(`Add-Type -AssemblyName System.Security
[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($a.v), $null, 'CurrentUser'))`, { v: readFileSync(file(n), "utf8") });
  open.set(n, x);
  return x;
}
