import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { all, settings } from "../store.js";
import { getSecret, hasSecret } from "../secrets.js";
import { best } from "../match.js";
import { basename } from "node:path";
import { find } from "./files.js";
import { ps } from "../ps.js";
import { openApp } from "./laptop.js";
import { openChat, sendIn, callIn } from "./whatsapp.js";
export const wa = { openChat, sendIn, callIn };
import { openUrl } from "./web.js";

const person = (n) => best(n, all("SELECT * FROM contact"), (c) => c.name, 0.75);
const digits = (s) => { let p = String(s).replace(/\D/g, ""); if (p.length === 10) p = "91" + p; return p.length >= 8 && p.length <= 15 ? p : ""; };
async function whom(to, key) {
  const direct = key === "phone" ? digits(to) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ? to : "";
  if (direct) return { name: to, [key]: direct };
  const c = person(to);
  if (!c) throw new Error(`I don't have ${to} yet. Add them in People first`);
  if (!c[key]) throw new Error(`I don't have ${c.name}'s ${key === "phone" ? "number" : "email"}. Add it in People`);
  return c;
}
/** A saved person is opened by number when WhatsApp doesn't know the name. Everyone else is found inside WhatsApp itself. */
async function chat(to) {
  if (!to?.trim()) throw new Error("Who should it be");
  const n = digits(to);
  if (n) { await ps("Start-Process $a.u", { u: `whatsapp://send?phone=${n}` }); return { title: to, number: n }; }
  return wa.openChat(to);
}
const WHY = { moved: "The chat changed, so I stopped", nobox: "I can't write in that chat", draft: "There is already something written in that chat. Send or clear it first", behind: "Another window came in front, so I stopped", different: "The words didn't go in correctly, so I didn't send them", unsure: "I pressed send, but I couldn't check it went", nobutton: "I can't see a call button in that chat" };
const speakable = (t) => t.replace(/[\p{Extended_Pictographic}\ufe0f\u200d]/gu, "").trim() || t;
async function mail() {
  const s = settings(), pass = await getSecret("emailPassword");
  if (!s.emailUser || !pass) throw new Error("Your email isn't connected. Add it in Settings");
  return { s, auth: { user: s.emailUser, pass } };
}
async function inbox(fn) {
  const { s, auth } = await mail();
  const c = new ImapFlow({ host: s.imapHost, port: 993, secure: true, auth, logger: false });
  await c.connect();
  const lock = await c.getMailboxLock("INBOX", { readOnly: true });
  try { return await fn(c); } finally { lock.release(); await c.logout().catch(() => {}); }
}
export default [
  { name: "whatsapp_send", ask: true, desc: "Send a WhatsApp message to anyone in the user's WhatsApp", params: { to: "person or group name as in WhatsApp, or number", text: "message" }, prepare: async (a) => { if (!a.text) throw new Error("What should I write"); return { ...a, who: await chat(a.to) }; }, confirm: (a) => `Send "${a.text}" to ${speakable(a.who.title)}?`, run: async ({ who, text }) => { if (who.number) return { say: "That chat is open. For a new number, press send yourself." }; const r = await wa.sendIn(who, text); if (r !== "sent") throw new Error(WHY[r] || "WhatsApp didn't answer"); return { say: `Sent to ${speakable(who.title)}.` }; } },
  { name: "whatsapp_open", desc: "Open WhatsApp, or a person's chat", params: { to: "person or empty" }, run: async ({ to }) => { if (!to) { await openApp("WhatsApp"); return { say: "Opening WhatsApp." }; } const w = await chat(to); return { say: `Here is ${speakable(w.title)}.` }; } },
  { name: "whatsapp_call", ask: true, desc: "Call someone on WhatsApp", params: { to: "person", video: "true for a video call" }, prepare: async (a) => ({ ...a, who: await chat(a.to) }), confirm: (a) => `${String(a.video) === "true" ? "Video call" : "Call"} ${speakable(a.who.title)} now?`, run: async ({ who, video }) => { if (who.number) return { say: "The chat is open. Press the call button." }; const r = await wa.callIn(who, String(video) === "true"); if (r !== "calling") throw new Error(WHY[r] || "WhatsApp didn't answer"); return { say: `Calling ${speakable(who.title)}.` }; } },
  { name: "email_send", ask: true, desc: "Send an email", params: { to: "person or address", subject: "subject", text: "full message", file: "name of a file to attach, or empty" }, prepare: async (a) => { if (!a.text) throw new Error("What should I write"); let path; if (a.file) { if (!hasSecret("emailPassword")) throw new Error("I can only attach files when your email is connected in Settings. Put the text in the message instead"); path = await find(a.file); if (!path) throw new Error(`I can't find ${a.file}`); } return { ...a, path, who: await whom(a.to, "email") }; }, confirm: (a) => `${hasSecret("emailPassword") ? "Send" : "Open"} this email to ${a.who.name}? Subject: ${a.subject || "Hello"}. ${a.text}${a.path ? ` Attached: ${basename(a.path)}.` : ""}`, run: async ({ who, subject = "Hello", text, path }) => {
    if (!hasSecret("emailPassword")) { await openUrl(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(who.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`); return { say: "It's written in Gmail. Check it and press Send." }; }
    const { s, auth } = await mail(); await nodemailer.createTransport({ host: s.smtpHost, port: 465, secure: true, auth }).sendMail({ from: s.emailUser, to: who.email, subject, text, ...(path ? { attachments: [{ filename: basename(path), path }] } : {}) }); return { say: `Sent to ${who.name}.` }; } },
  { name: "email_check", desc: "List the newest unread emails", params: {}, run: async () => {
    if (!hasSecret("emailPassword")) { await openUrl("https://mail.google.com"); return { say: "Here is Gmail. Connect your email in Settings and I can read it to you." }; }
    const l = await inbox(async (c) => { const ids = (await c.search({ seen: false }, { uid: true })) || [], r = []; if (ids.length) for await (const m of c.fetch(ids.slice(-6), { envelope: true, uid: true }, { uid: true })) r.push({ uid: m.uid, from: m.envelope.from?.[0]?.name || m.envelope.from?.[0]?.address || "someone", subject: m.envelope.subject || "no subject" }); return { n: ids.length, r: r.reverse() }; });
    return { say: l.n ? `${l.n} unread. ${l.r.slice(0, 4).map((m) => `${m.from}: ${m.subject}`).join(". ")}.` : "No unread email.", data: l.r, private: true, outside: true }; } },
  { name: "email_waiting", tags: "reply waiting unanswered email jawab", desc: "Who sent an email in the last week that has not been answered yet", params: {}, run: async () => {
    if (!hasSecret("emailPassword")) return { say: "Connect your email in Settings first, and I can tell you.", hi: "पहले सेटिंग्स में ईमेल जोड़िए।" };
    const l = await inbox(async (c) => { const since = new Date(Date.now() - 7 * 864e5), ids = (await c.search({ since, answered: false }, { uid: true })) || [], r = new Map(); if (ids.length) for await (const m of c.fetch(ids.slice(-150), { envelope: true, uid: true, headers: ["list-unsubscribe", "auto-submitted", "precedence"] }, { uid: true })) { const f = m.envelope.from?.[0], h = String(m.headers || ""); if (!f || /list-unsubscribe|auto-submitted: *auto|bulk/i.test(h) || /no-?reply|notif|mailer|support@|info@|newsletter|alert|update/i.test(f.address || "") || f.address === settings().emailUser) continue; r.set(f.address, { from: f.name || f.address, subject: m.envelope.subject || "no subject" }); } return [...r.values()].reverse(); });
    return { say: l.length ? `${l.length} may be waiting. ${l.slice(0, 5).map((m) => `${m.from}, about ${m.subject}`).join(". ")}.` : "Nobody is waiting for you.", data: l, private: true, outside: true }; } },
  { name: "shopping_send", ask: true, tags: "shopping list grocery send whatsapp", desc: "Send the shopping list to someone on WhatsApp", params: { to: "person" }, prepare: async ({ to }) => { const { things } = await import("../store.js"), l = things("shop"); if (!l.length) throw new Error("Your shopping list is empty"); return { text: `Shopping list: ${l.map((x) => x.name).join(", ")}`, who: await chat(to) }; }, confirm: (a) => `Send "${a.text}" to ${speakable(a.who.title)}?`, run: async ({ who, text }) => { if (who.number) return { say: "That chat is open. For a new number, press send yourself." }; const r = await wa.sendIn(who, text); if (r !== "sent") throw new Error(WHY[r] || "WhatsApp didn't answer"); return { say: `Sent to ${speakable(who.title)}.` }; } },
  { name: "email_read", desc: "Read an email from someone, to summarise or answer", params: { from: "sender or subject words" }, run: async ({ from }) => {
    const t = await inbox(async (c) => { let ids = (await c.search({ or: [{ from }, { subject: from }] }, { uid: true })) || []; if (!ids.length) return null; const m = await c.fetchOne(ids.at(-1), { envelope: true, bodyStructure: true }, { uid: true }); const walk = (n) => n.type === "text/plain" ? n.part || "1" : (n.childNodes || []).map(walk).find(Boolean); const part = walk(m.bodyStructure) || "1"; const d = await c.download(ids.at(-1), part, { uid: true, maxBytes: 60000 }); let b = ""; for await (const x of d.content) b += x; return `From ${m.envelope.from?.[0]?.name || from}. Subject: ${m.envelope.subject}\n${b.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 5000)}`; });
    return t ? { data: t, private: true, outside: true, think: true } : { say: `I found no email from ${from}.` }; } },
];
