import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, renameSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

// A test never opens a real memory, even when it forgets to say where its own is.
if (process.env.NODE_TEST_CONTEXT) process.env.DHRUV_DATA ||= mkdtempSync(join(tmpdir(), "dhruv-t-"));
export const DATA = process.env.DHRUV_DATA || fileURLToPath(new URL("../data", import.meta.url));
mkdirSync(DATA, { recursive: true });
// His first name was Gautam. Memory from then moves over once.
if (!existsSync(join(DATA, "dhruv.db"))) for (const x of ["", "-wal", "-shm"]) if (existsSync(join(DATA, `gautam.db${x}`))) renameSync(join(DATA, `gautam.db${x}`), join(DATA, `dhruv.db${x}`));
const db = new DatabaseSync(join(DATA, "dhruv.db"));
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS talk(id INTEGER PRIMARY KEY, at INTEGER, who TEXT, text TEXT);
CREATE TABLE IF NOT EXISTS fact(id INTEGER PRIMARY KEY, at INTEGER, text TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS item(id INTEGER PRIMARY KEY, at INTEGER, kind TEXT, text TEXT, due INTEGER, repeat TEXT, done INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS contact(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, phone TEXT, email TEXT);
CREATE TABLE IF NOT EXISTS thing(id INTEGER PRIMARY KEY, at INTEGER, kind TEXT, name TEXT, data TEXT);
CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY, at INTEGER, action TEXT, detail TEXT, result TEXT);
CREATE TABLE IF NOT EXISTS spend(month TEXT PRIMARY KEY, usd REAL DEFAULT 0, asks INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS setting(key TEXT PRIMARY KEY, value TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS talk_fts USING fts5(text, content='talk', content_rowid='id');
CREATE TRIGGER IF NOT EXISTS talk_ai AFTER INSERT ON talk BEGIN INSERT INTO talk_fts(rowid,text) VALUES(new.id,new.text); END;
CREATE TRIGGER IF NOT EXISTS talk_ad AFTER DELETE ON talk BEGIN INSERT INTO talk_fts(talk_fts,rowid,text) VALUES('delete',old.id,old.text); END;
`);
db.exec("UPDATE talk SET who='dhruv' WHERE who='gautam'");
const cache = new Map();
const q = (sql) => { if (!cache.has(sql)) cache.set(sql, db.prepare(sql)); return cache.get(sql); };
export const all = (sql, ...a) => q(sql).all(...a);
export const get = (sql, ...a) => q(sql).get(...a);
export const run = (sql, ...a) => q(sql).run(...a);
export const close = () => { cache.clear(); db.close(); };

export const DEFAULTS = {
  saveTalk: true, brain: "auto", monthlyLimit: 2, ollamaModel: "", onlineReadsPrivate: false, city: "", hearing: "laptop", geminiEars: false, nameHeard: [], subtitles: false, voice: "natural", clap: true, whistle: true, botName: "Dhruv", callMe: "", speaker: 6,
  fixes: {}, pace: 1, talk: "normal", mood: "calm", musicApp: "", quietFrom: "", quietTo: "", quietHow: "soft", onlyMe: false, clipHistory: false, breaks: 0, guest: false, sites: [], setups: {}, mySkills: {}, templateFolder: "", off: [], business: "", homeUrl: "", look: "gold", shape: "rings", dance: false, motion: 0.55, handSigns: false, handWake: false, noAsk: [], subSize: "normal", subPlace: "bottom", updates: true, screens: true, mySigns: [],
  onlineUrl: "", onlineModel: "", thinker: "", thinkerModel: "", thinkFor: "all", emailUser: "", imapHost: "imap.gmail.com", smtpHost: "smtp.gmail.com",
  browser: "", routines: { "work mode": ["open visual studio code", "open brave", "open spotify"] },
};
export function settings() {
  const s = { ...DEFAULTS };
  for (const r of all("SELECT key,value FROM setting")) if (r.key in DEFAULTS) s[r.key] = JSON.parse(r.value);
  if (s.hearing === "google") s.hearing = "online"; // The name this choice had in the first version.
  return s;
}
export function setSetting(key, value) {
  if (!(key in DEFAULTS) || typeof value !== typeof DEFAULTS[key] || (key === "monthlyLimit" && !(value >= 0 && value <= 100))) throw new Error("Unknown setting");
  run("INSERT INTO setting VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", key, JSON.stringify(value));
}

const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const spent = () => get("SELECT usd,asks FROM spend WHERE month=?", month()) || { usd: 0, asks: 0 };
export const addSpend = (usd, asks = 1) => run("INSERT INTO spend VALUES(?,?,?) ON CONFLICT(month) DO UPDATE SET usd=usd+excluded.usd,asks=asks+excluded.asks", month(), usd, asks);

/* Everything else he keeps: spending, clients, birthdays. `data` is what belongs to it. */
export const things = (kind) => all("SELECT * FROM thing WHERE kind=? ORDER BY id", kind).map((t) => ({ ...t, ...JSON.parse(t.data || "{}") }));
export const addThing = (kind, name, data = {}) => +run("INSERT INTO thing(at,kind,name,data) VALUES(?,?,?,?)", Date.now(), kind, name, JSON.stringify(data)).lastInsertRowid;
export const setThing = (id, data) => run("UPDATE thing SET data=? WHERE id=?", JSON.stringify(data), id);
export const dropThing = (id) => run("DELETE FROM thing WHERE id=?", id);
/** True the first time it is asked with this value, such as today's date. */
export function first(name, value) { const o = things("stamp").find((t) => t.name === name); if (o?.v === value) return false; o ? setThing(o.id, { v: value }) : addThing("stamp", name, { v: value }); return true; }

export function addTalk(who, text) { if (settings().saveTalk && !settings().guest && text) run("INSERT INTO talk(at,who,text) VALUES(?,?,?)", Date.now(), who, text); }
export const recentTalk = (n = 8) => all("SELECT id,at,who,text FROM talk ORDER BY id DESC LIMIT ?", n).reverse();
export const addFact = (text) => run("INSERT OR IGNORE INTO fact(at,text) VALUES(?,?)", Date.now(), text.trim());
export const log = (action, detail, result) => run("INSERT INTO log(at,action,detail,result) VALUES(?,?,?,?)", Date.now(), action, String(detail).slice(0, 400), String(result).slice(0, 400));

const STOP = new Set("the a an is are was were i me my you your he it we to of in on for and or do did does what who when where how about please can could tell kya hai ka ki ke ko se mein main aur".split(" "));
export const words = (t) => (t.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter((w) => w.length > 1 && !STOP.has(w));

/** The few old notes that match what was just said. */
export function recall(text, n = 5) {
  const w = [...new Set(words(text))].slice(0, 12);
  const facts = all("SELECT text FROM fact ORDER BY id DESC LIMIT 300").map((f) => ({ t: f.text, s: words(f.text).filter((x) => w.includes(x)).length }))
    .sort((a, b) => b.s - a.s).slice(0, 8).filter((f, i) => f.s || i < 4).map((f) => f.t);
  const old = w.length ? all("SELECT t.id,t.at,t.who,t.text FROM talk_fts f JOIN talk t ON t.id=f.rowid WHERE talk_fts MATCH ? ORDER BY rank LIMIT ?", w.map((x) => `"${x}"`).join(" OR "), n) : [];
  return { facts, old };
}
export function forget(text) {
  const w = words(text);
  if (!w.length) return 0;
  let n = 0;
  for (const [t, c] of [["fact", "text"], ["talk", "text"]]) for (const r of all(`SELECT id,${c} AS x FROM ${t}`)) {
    const have = words(r.x);
    if (w.every((x) => have.includes(x))) { run(`DELETE FROM ${t} WHERE id=?`, r.id); n++; }
  }
  return n;
}
